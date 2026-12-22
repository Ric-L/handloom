import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getAdminApplication,
  approveApplication,
  rejectApplication,
  clearApplicationDuplicateFlag,
  fetchAuthenticatedDocument,
  downloadAuthenticatedDocument,
  downloadApplicationDocumentsZip,
} from "../../api";
import { generateApprovedApplicationPDF } from "../../lib/generateApprovedApplicationPDF";
import { formatDate, statusBadgeColor } from "../../lib/utils";
import AdminApproveModal from "../../components/admin/AdminApproveModal";
import AdminRejectModal from "../../components/admin/AdminRejectModal";
import AdminDocumentLightbox, {
  buildAdminDocumentsList,
} from "../../components/admin/AdminDocumentLightbox";
import { Alert, Button, Badge, LoadingState, ErrorState } from "../../components/ui";
import {
  ArrowLeft,
  CheckCircle,
  XCircle,
  FileText,
  User,
  Shield,
  CreditCard,
  Lock,
  Copy,
  Check,
  MapPin,
  GraduationCap,
  Sparkles,
  Phone,
  Clock,
  ChevronRight,
  ZoomIn,
  Download,
} from "lucide-react";
import { z } from "zod";

const rejectSchema = z.object({
  reason: z.string().trim().min(10, "Rejection reason must be at least 10 characters long for audit compliance"),
});

export default function AdminApplicationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [confirmApproveOpen, setConfirmApproveOpen] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{ title: string; url: string; mimeType?: string; rawUrl?: string } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [copiedRegNo, setCopiedRegNo] = useState(false);
  const [downloadingDocKey, setDownloadingDocKey] = useState<string | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [docDownloadError, setDocDownloadError] = useState<string | null>(null);

  const closePreview = () => {
    if (previewDoc?.url.startsWith("blob:")) {
      URL.revokeObjectURL(previewDoc.url);
    }
    setPreviewDoc(null);
    setPreviewError(null);
  };

  const openDocumentPreview = async (title: string, docUrl?: string) => {
    if (!docUrl) {
      setPreviewError("This document was not uploaded by the applicant.");
      setPreviewDoc({ title, url: "" });
      return;
    }
    setPreviewError(null);
    setPreviewLoading(true);
    setPreviewDoc({ title, url: "", rawUrl: docUrl });
    try {
      const { objectUrl, mimeType } = await fetchAuthenticatedDocument(docUrl);
      setPreviewDoc({ title, url: objectUrl, mimeType, rawUrl: docUrl });
    } catch {
      setPreviewError("Failed to load document securely. Please verify your session.");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownloadSingleDoc = async (docKey: string, docUrl: string) => {
    setDownloadingDocKey(docKey);
    setDocDownloadError(null);
    try {
      await downloadAuthenticatedDocument(docUrl);
    } catch {
      setDocDownloadError("Failed to download document. Please verify your session.");
    } finally {
      setDownloadingDocKey(null);
    }
  };

  const handleDownloadAllZip = async () => {
    if (!app) return;
    setDownloadingZip(true);
    setDocDownloadError(null);
    try {
      await downloadApplicationDocumentsZip(app.id, app.registration_no);
    } catch {
      setDocDownloadError("Failed to download documents ZIP archive. Please try again.");
    } finally {
      setDownloadingZip(false);
    }
  };

  useEffect(() => {
    return () => {
      if (previewDoc?.url.startsWith("blob:")) {
        URL.revokeObjectURL(previewDoc.url);
      }
    };
  }, [previewDoc]);

  const { data: app, isLoading, error } = useQuery({
    queryKey: ["adminAppDetail", id],
    queryFn: () => (id ? getAdminApplication(id) : null),
    enabled: !!id,
  });

  const approveMutation = useMutation({
    mutationFn: approveApplication,
    onSuccess: () => {
      setActionError(null);
      setConfirmApproveOpen(false);
      qc.invalidateQueries({ queryKey: ["adminApps"] });
      qc.invalidateQueries({ queryKey: ["adminMetrics"] });
      qc.invalidateQueries({ queryKey: ["adminAppDetail", id] });
    },
    onError: (err: any) => {
      setConfirmApproveOpen(false);
      if (err.response?.status === 409) {
        setActionError(
          err.response?.data?.error ||
            "Conflict: The category quota was filled concurrently by another administrator. Approvals are now locked."
        );
      } else {
        setActionError(err.response?.data?.error || "Failed to approve application.");
      }
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ appId, reason }: { appId: string; reason: string }) => rejectApplication(appId, reason),
    onSuccess: () => {
      setActionError(null);
      setRejectModalOpen(false);
      setRejectReason("");
      qc.invalidateQueries({ queryKey: ["adminApps"] });
      qc.invalidateQueries({ queryKey: ["adminMetrics"] });
      qc.invalidateQueries({ queryKey: ["adminAppDetail", id] });
    },
    onError: (err: any) => {
      setRejectError(err.response?.data?.error || "Failed to reject application.");
    },
  });

  const clearDupFlagMutation = useMutation({
    mutationFn: (appId: string) => clearApplicationDuplicateFlag(appId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["adminApps"] });
      qc.invalidateQueries({ queryKey: ["adminAppDetail", id] });
    },
    onError: (err: any) => {
      setActionError(err.response?.data?.error || "Failed to clear duplicate flag.");
    },
  });

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedRegNo(true);
    setTimeout(() => setCopiedRegNo(false), 2000);
  };

  const handleConfirmReject = () => {
    if (!id) return;
    setRejectError("");
    const validation = rejectSchema.safeParse({ reason: rejectReason });
    if (!validation.success) {
      setRejectError(validation.error.issues?.[0]?.message || "Rejection reason must be at least 10 characters long");
      return;
    }
    rejectMutation.mutate({ appId: id, reason: rejectReason.trim() });
  };

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto py-12">
        <LoadingState message="Retrieving candidate verification dossier..." />
      </div>
    );
  }

  if (error || !app) {
    return (
      <div className="max-w-xl mx-auto my-12">
        <ErrorState
          title="Application Record Not Found"
          description="The requested application could not be found or has been archived."
          onRetry={() => navigate("/admin")}
        />
      </div>
    );
  }

  const isCategoryLocked = !app.is_approval_open || app.approved_count >= app.approval_limit;
  const documentsList = buildAdminDocumentsList(app);

  return (
    <div className="space-y-6">
      {/* 1. Breadcrumbs & Back Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#D9C5A3]">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#6E5D50] min-w-0">
          <Link to="/admin" className="hover:text-[#8B5E3C] flex items-center gap-1 transition shrink-0">
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Moderation Console</span>
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-[#8D7B6D] shrink-0" aria-hidden="true" />
          <Link to="/admin/applications" className="hover:text-[#8B5E3C] transition shrink-0">
            Applications Queue
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-[#8D7B6D] shrink-0" aria-hidden="true" />
          <span className="text-[#3B3028] font-bold truncate max-w-[180px] sm:max-w-full">{app.full_name}</span>
        </nav>

        <Button variant="outline" size="sm" onClick={() => navigate("/admin/applications")} className="self-start sm:self-auto shrink-0">
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Queue</span>
        </Button>
      </div>

      {/* 2. Top Executive Command Card */}
      <div className="bg-white rounded-2xl border border-[#D9C5A3] p-4 sm:p-6 shadow-sm space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-[#E9DEC8]">
          {/* Candidate Primary Identity */}
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div
              className="w-14 h-14 rounded-2xl bg-[#3B3028] text-[#F5EFE3] font-serif font-bold text-xl flex items-center justify-center shadow-sm shrink-0 border border-[#D9C5A3]/40"
              aria-hidden="true"
            >
              {app.full_name.slice(0, 2).toUpperCase()}
            </div>
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <h1 className="font-serif text-2xl sm:text-3xl text-[#3B3028] tracking-tight leading-tight min-w-0 max-w-full break-words">
                  {app.full_name}
                </h1>
                <span className={`inline-block px-3 py-0.5 rounded-full text-xs shrink-0 ${statusBadgeColor(app.status)}`}>
                  {app.status === "PENDING"
                    ? "Pending Verification"
                    : app.status === "APPROVED"
                    ? "Approved for Induction"
                    : "Rejected"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-[#6E5D50] font-medium min-w-0">
                <div className="inline-flex items-center gap-1.5 font-mono text-xs font-bold bg-[#FAF6EE] text-[#3B3028] px-2.5 py-1 rounded-lg border border-[#D9C5A3] min-w-0 max-w-full break-all">
                  <span>Reg No: {app.registration_no}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(app.registration_no)}
                    aria-label="Copy registration number"
                    title="Copy Registration Number"
                    className="text-[#8D7B6D] hover:text-[#3B3028] p-0.5 rounded transition cursor-pointer shrink-0"
                  >
                    {copiedRegNo ? (
                      <Check className="w-3.5 h-3.5 text-[#5C6B45]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>

                <span aria-hidden="true" className="hidden sm:inline">•</span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#8D7B6D] shrink-0" aria-hidden="true" />
                  Submitted: {formatDate(app.submitted_at)}
                </span>
              </div>
            </div>
          </div>

          {/* Header Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 min-w-0 max-w-full lg:shrink-0">
            {app.potential_duplicate && (
              <Button
                variant="outline"
                size="md"
                loading={clearDupFlagMutation.isPending}
                onClick={() => id && clearDupFlagMutation.mutate(id)}
                title={app.duplicate_flag_reason || "Mark this flagged application as distinct"}
                className="border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100"
              >
                <CheckCircle className="w-4 h-4 text-amber-700" aria-hidden="true" />
                <span>Mark as Distinct</span>
              </Button>
            )}
            {app.status === "PENDING" ? (
              <>
                <Button
                  variant="danger-outline"
                  size="md"
                  onClick={() => {
                    setRejectError("");
                    setRejectReason("");
                    setRejectModalOpen(true);
                  }}
                >
                  <XCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Reject with Reason</span>
                </Button>

                {isCategoryLocked ? (
                  <Button
                    variant="outline"
                    size="md"
                    disabled
                    title="Category quota reached. No approvals permitted."
                  >
                    <Lock className="w-4 h-4" aria-hidden="true" />
                    <span>Quota Full (Locked)</span>
                  </Button>
                ) : (
                  <Button
                    variant="accent"
                    size="md"
                    onClick={() => setConfirmApproveOpen(true)}
                  >
                    <CheckCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Approve Candidate</span>
                  </Button>
                )}
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5">
                <Badge variant="neutral">Decision: {app.status}</Badge>
                {app.status === "APPROVED" && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => generateApprovedApplicationPDF(app as any)}
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download Enrolment Slip (PDF)</span>
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Trade Allocation & Quota Guard Banner */}
        <div
          className={`p-4 sm:p-5 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
            isCategoryLocked
              ? "bg-[#FDF2EE] border-[#C97B65]/60 text-[#632919]"
              : "bg-[#FAF6EE] border-[#D9C5A3] text-[#3B3028]"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#6E5D50]">
                Applied Craft Trade Category
              </div>
              <div className="font-serif font-bold text-[#3B3028] text-base leading-snug min-w-0 break-words">
                {app.category_title}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-bold min-w-0">
            <div>
              <span className="text-[#6E5D50] font-medium block text-[11px]">Category Approval Intake:</span>
              <span className="text-[#3B3028] font-mono text-sm">
                <strong>{app.approved_count}</strong> / {app.approval_limit} Seats
              </span>
            </div>
            <div className="h-7 w-px bg-[#D9C5A3] hidden md:block" aria-hidden="true" />
            <div>
              {isCategoryLocked ? (
                <Badge variant="danger">
                  <Lock className="w-3 h-3" aria-hidden="true" /> QUOTA FULL (LOCKED)
                </Badge>
              ) : (
                <Badge variant="success">
                  <Sparkles className="w-3 h-3" aria-hidden="true" /> {app.approval_limit - app.approved_count} Seats Available
                </Badge>
              )}
            </div>
          </div>
        </div>

        {/* Action Error Banner */}
        {actionError && <Alert variant="error">{actionError}</Alert>}

        {/* Rejection Remarks Note */}
        {app.status === "REJECTED" && (
          <Alert variant="error" title="Official Administrative Rejection Reason (Audit Logged)">
            <p className="font-mono text-xs bg-white p-3 rounded-lg border border-[#C97B65]/40 text-[#632919] mt-1 font-semibold break-words">
              {app.rejection_reason}
            </p>
          </Alert>
        )}
      </div>

      {/* 3. Main 2-Column Verification Dossier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Candidate Dossier & Banking (7 cols) */}
        <div className="lg:col-span-7 min-w-0 space-y-6">
          {/* Section 1: Personal Dossier */}
          <div className="bg-white rounded-2xl border border-[#D9C5A3] p-4 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2 font-bold text-[#3B3028] text-sm pb-3 border-b border-[#E9DEC8]">
              <User className="w-4 h-4 text-[#8B5E3C] shrink-0" aria-hidden="true" />
              <span>1. Candidate Personal Profile</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div className="bg-[#FAF6EE] p-3.5 rounded-xl border border-[#D9C5A3] space-y-0.5 min-w-0">
                <span className="text-[#6E5D50] font-medium block text-[11px]">Full Name</span>
                <span className="font-bold text-[#3B3028] text-sm block min-w-0 break-words">{app.full_name}</span>
              </div>

              <div className="bg-[#FAF6EE] p-3.5 rounded-xl border border-[#D9C5A3] space-y-0.5 min-w-0">
                <span className="text-[#6E5D50] font-medium block text-[11px]">Father&apos;s Name</span>
                <span className="font-bold text-[#3B3028] text-sm block min-w-0 break-words">{app.guardian_name}</span>
              </div>

              <div className="bg-[#FAF6EE] p-3.5 rounded-xl border border-[#D9C5A3] space-y-0.5 min-w-0">
                <span className="text-[#6E5D50] font-medium block text-[11px]">Date of Birth</span>
                <span className="font-bold text-[#3B3028] font-mono text-xs block min-w-0 break-words">{app.dob}</span>
              </div>

              <div className="bg-[#FAF6EE] p-3.5 rounded-xl border border-[#D9C5A3] space-y-0.5 min-w-0">
                <span className="text-[#6E5D50] font-medium block text-[11px]">Gender &amp; Social Category</span>
                <div className="font-bold text-[#3B3028] flex flex-wrap items-center gap-1.5 mt-0.5 min-w-0">
                  <span className="break-words">{app.gender}</span>
                  <Badge variant="primary">{app.social_category}</Badge>
                </div>
              </div>
            </div>

            {app.alt_mobile && (
              <div className="flex items-center gap-2 text-xs text-[#6E5D50] bg-[#FAF6EE] p-3 rounded-xl border border-[#D9C5A3] min-w-0">
                <Phone className="w-3.5 h-3.5 text-[#8B5E3C] shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">
                  Alternate Contact Mobile: <strong className="font-mono text-[#3B3028]">{app.alt_mobile}</strong>
                </span>
              </div>
            )}
          </div>

          {/* Section 2: Government ID & Address */}
          <div className="bg-white rounded-2xl border border-[#D9C5A3] p-4 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2 font-bold text-[#3B3028] text-sm pb-3 border-b border-[#E9DEC8]">
              <Shield className="w-4 h-4 text-[#8B5E3C] shrink-0" aria-hidden="true" />
              <span>2. Government Identity &amp; Residential Verification</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div className="bg-[#FAF6EE] p-3.5 rounded-xl border border-[#D9C5A3] space-y-1 min-w-0">
                <span className="text-[#6E5D50] font-medium block text-[11px]">Document Type</span>
                <span className="font-bold text-[#3B3028] block min-w-0 break-words">{app.gov_id_type}</span>
              </div>

              <div className="bg-[#FAF6EE] p-3.5 rounded-xl border border-[#D9C5A3] space-y-1 min-w-0">
                <span className="text-[#6E5D50] font-medium block text-[11px]">Verified Digits</span>
                <span className="font-mono font-bold text-[#3B3028] bg-white border border-[#D9C5A3] px-2 py-0.5 rounded-md inline-block">
                  •••• {app.gov_id_last4}
                </span>
              </div>
            </div>

            <div className="bg-[#FAF6EE] p-4 rounded-xl border border-[#D9C5A3] text-xs space-y-3 min-w-0">
              <div className="flex items-center gap-1.5 font-bold text-[#3B3028]">
                <MapPin className="w-4 h-4 text-[#8B5E3C] shrink-0" aria-hidden="true" />
                <span>District &amp; Residential Address</span>
              </div>
              <p className="text-[#3B3028] leading-relaxed font-sans bg-white p-3 rounded-lg border border-[#D9C5A3] text-xs min-w-0 break-words">
                {app.address_full}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="bg-white p-2.5 rounded-lg border border-[#D9C5A3] min-w-0">
                  <span className="text-[#6E5D50] block text-[10px] uppercase tracking-wider font-semibold">District</span>
                  <span className="font-bold text-[#3B3028] block min-w-0 break-words">{app.district || "—"}</span>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-[#D9C5A3] min-w-0">
                  <span className="text-[#6E5D50] block text-[10px] uppercase tracking-wider font-semibold">Sub-Division</span>
                  <span className="font-bold text-[#3B3028] block min-w-0 break-words">{app.sub_division || "—"}</span>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-[#D9C5A3] min-w-0">
                  <span className="text-[#6E5D50] block text-[10px] uppercase tracking-wider font-semibold">Village</span>
                  <span className="font-bold text-[#3B3028] block min-w-0 break-words">{app.village || "—"}</span>
                </div>
              </div>
              <div className="text-[11px] font-bold text-[#6E5D50] font-mono min-w-0 break-words">
                Location: {app.district_state_pin}
              </div>
            </div>
          </div>

          {/* Section 3: Academic & Training Details */}
          <div className="bg-white rounded-2xl border border-[#D9C5A3] p-4 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2 font-bold text-[#3B3028] text-sm pb-3 border-b border-[#E9DEC8]">
              <GraduationCap className="w-4 h-4 text-[#8B5E3C] shrink-0" aria-hidden="true" />
              <span>3. Academic &amp; Craft Profile</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 text-xs">
              <div className="bg-[#FAF6EE] p-3 rounded-xl border border-[#D9C5A3] min-w-0">
                <span className="text-[#6E5D50] block text-[11px]">Qualification</span>
                <span className="font-bold text-[#3B3028] block min-w-0 break-words">{app.highest_qual}</span>
              </div>
              <div className="bg-[#FAF6EE] p-3 rounded-xl border border-[#D9C5A3] min-w-0">
                <span className="text-[#6E5D50] block text-[11px]">Occupation</span>
                <span className="font-bold text-[#3B3028] block min-w-0 break-words">{app.occupation}</span>
              </div>
              <div className="bg-[#FAF6EE] p-3 rounded-xl border border-[#D9C5A3] min-w-0">
                <span className="text-[#6E5D50] block text-[11px]">Training Mode</span>
                <span className="font-bold text-[#3B3028] block min-w-0 break-words">{app.training_mode}</span>
              </div>
              <div className="bg-[#FAF6EE] p-3 rounded-xl border border-[#D9C5A3] min-w-0">
                <span className="text-[#6E5D50] block text-[11px]">Preferred Training District</span>
                <span className="font-bold text-[#3B3028] block min-w-0 break-words">{app.preferred_training_district || "—"}</span>
              </div>
              <div className="bg-[#FAF6EE] p-3 rounded-xl border border-[#D9C5A3] min-w-0 sm:col-span-2">
                <span className="text-[#6E5D50] block text-[11px]">Center Preference</span>
                <span className="font-bold text-[#3B3028] block min-w-0 break-words">{app.preferred_centre || "District HQ"}</span>
              </div>
            </div>
          </div>

          {/* Section 4: DBT Stipend Banking */}
          <div className="bg-white rounded-2xl border border-[#D9C5A3] p-4 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E9DEC8]">
              <div className="flex items-center gap-2 font-bold text-[#3B3028] text-sm">
                <CreditCard className="w-4 h-4 text-[#8B5E3C] shrink-0" aria-hidden="true" />
                <span>4. DBT Monthly Stipend Bank Account</span>
              </div>
              <Badge variant="success">PFMS / DBT Direct Transfer Ready</Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div className="bg-[#FAF6EE] p-3.5 rounded-xl border border-[#D9C5A3] space-y-1 min-w-0">
                <span className="text-[#6E5D50] text-[11px] block">Account Holder Name</span>
                <span className="font-bold text-[#3B3028] text-sm block min-w-0 break-words">{app.bank_holder_name || app.full_name}</span>
              </div>

              <div className="bg-[#FAF6EE] p-3.5 rounded-xl border border-[#D9C5A3] space-y-1 min-w-0">
                <span className="text-[#6E5D50] text-[11px] block">Bank Name &amp; Branch</span>
                <span className="font-bold text-[#3B3028] text-sm block min-w-0 break-words">{app.bank_name_branch || "Not specified"}</span>
              </div>

              <div className="bg-[#FAF6EE] p-3.5 rounded-xl border border-[#D9C5A3] space-y-1 min-w-0">
                <span className="text-[#6E5D50] text-[11px] block">Account Number</span>
                <span className="font-mono font-bold text-[#3B3028] text-sm block min-w-0 break-words">
                  {app.account_number ? `•••• •••• ${app.account_number.slice(-4)}` : "Verified on File"}
                </span>
              </div>

              <div className="bg-[#FAF6EE] p-3.5 rounded-xl border border-[#D9C5A3] space-y-1 min-w-0">
                <span className="text-[#6E5D50] text-[11px] block">Bank IFSC Code</span>
                <span className="font-mono font-bold text-[#8B5E3C] text-sm block min-w-0 break-words">{app.ifsc_code || "—"}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Uploaded Documents Verification Suite (5 cols) */}
        <div className="lg:col-span-5 min-w-0 space-y-6">
          <div className="bg-white rounded-2xl border border-[#D9C5A3] p-4 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E9DEC8]">
              <div className="flex items-center gap-2 font-bold text-[#3B3028] text-sm">
                <FileText className="w-4 h-4 text-[#8B5E3C] shrink-0" aria-hidden="true" />
                <span>Verification Document Suite</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="neutral">{documentsList.length} Checks</Badge>
                <Button
                  variant="outline"
                  size="sm"
                  loading={downloadingZip}
                  disabled={!documentsList.some((doc) => Boolean(app.documents?.[doc.key]))}
                  onClick={handleDownloadAllZip}
                >
                  {!downloadingZip && <Download className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />}
                  <span>{downloadingZip ? "Preparing ZIP..." : "Download All Documents (ZIP)"}</span>
                </Button>
              </div>
            </div>

            {docDownloadError && <Alert variant="error">{docDownloadError}</Alert>}

            <p className="text-xs text-[#6E5D50] leading-relaxed">
              Examine the applicant&apos;s uploaded documents. Select any uploaded card to open full-resolution inspection or download files directly.
            </p>

            <div className="space-y-3">
              {documentsList.map((doc) => {
                const docUrl = app.documents?.[doc.key];
                return docUrl ? (
                  <div
                    key={doc.key}
                    className="w-full p-3.5 rounded-xl border border-[#D9C5A3] hover:border-[#8B5E3C] hover:bg-[#FAF6EE] transition-all flex flex-wrap items-center justify-between gap-3 group"
                  >
                    <button
                      type="button"
                      onClick={() => openDocumentPreview(doc.label, docUrl)}
                      className="flex-1 min-w-0 text-left flex items-center gap-3 cursor-pointer"
                    >
                      <div
                        className="w-10 h-10 rounded-xl bg-[#FAF6EE] text-xl flex items-center justify-center border border-[#D9C5A3] group-hover:scale-105 transition-transform shrink-0"
                        aria-hidden="true"
                      >
                        {doc.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#3B3028] group-hover:text-[#8B5E3C] transition-colors truncate">
                          {doc.label}
                        </div>
                        <div className="text-[11px] text-[#6E5D50] font-medium flex items-center gap-1.5">
                          <span>{doc.type}</span>
                          <ZoomIn className="w-3.5 h-3.5 text-[#8D7B6D] group-hover:text-[#8B5E3C] transition shrink-0" aria-hidden="true" />
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="success">Uploaded</Badge>
                      <Button
                        variant="outline"
                        size="sm"
                        loading={downloadingDocKey === doc.key}
                        onClick={() => handleDownloadSingleDoc(doc.key, docUrl)}
                        aria-label={`Download ${doc.label}`}
                      >
                        {downloadingDocKey !== doc.key && <Download className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />}
                        <span>Download</span>
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div
                    key={doc.key}
                    className="p-3.5 rounded-xl border border-[#D9C5A3] bg-[#FAF6EE]/50 opacity-75 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl bg-[#FAF6EE] text-xl flex items-center justify-center border border-[#D9C5A3] shrink-0"
                        aria-hidden="true"
                      >
                        {doc.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#3B3028] truncate">{doc.label}</div>
                        <div className="text-[11px] text-[#6E5D50] font-medium">{doc.type}</div>
                      </div>
                    </div>

                    <Badge variant="neutral" className="shrink-0">Not Uploaded</Badge>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Shared Confirmation, Rejection & Document Preview Modals */}
      <AdminApproveModal
        isOpen={confirmApproveOpen}
        onClose={() => setConfirmApproveOpen(false)}
        candidateName={app.full_name}
        categoryCode={app.category_code ?? ""}
        categoryTitle={app.category_title ?? ""}
        approvedCount={app.approved_count}
        approvalLimit={app.approval_limit}
        isPending={approveMutation.isPending}
        onConfirm={() => approveMutation.mutate(app.id)}
      />

      <AdminRejectModal
        isOpen={rejectModalOpen}
        onClose={() => setRejectModalOpen(false)}
        candidateName={app.full_name}
        rejectReason={rejectReason}
        onReasonChange={(val) => {
          setRejectReason(val);
          setRejectError("");
        }}
        rejectError={rejectError}
        isPending={rejectMutation.isPending}
        onConfirm={handleConfirmReject}
      />

      <AdminDocumentLightbox
        previewDoc={previewDoc}
        loading={previewLoading}
        error={previewError}
        onClose={closePreview}
      />
    </div>
  );
}
