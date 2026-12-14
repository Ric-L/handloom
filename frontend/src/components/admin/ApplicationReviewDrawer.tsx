import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getAdminApplication,
  approveApplication,
  rejectApplication,
  fetchAuthenticatedDocument,
  downloadAuthenticatedDocument,
  downloadApplicationDocumentsZip,
} from "../../api";
import { formatDate, statusBadgeColor } from "../../lib/utils";
import AdminApproveModal from "./AdminApproveModal";
import AdminRejectModal from "./AdminRejectModal";
import AdminDocumentLightbox, { buildAdminDocumentsList } from "./AdminDocumentLightbox";
import { Alert, Badge, Button, LoadingState, ErrorState } from "../ui";
import {
  X,
  CheckCircle,
  XCircle,
  FileText,
  User,
  Shield,
  CreditCard,
  Lock,
  Copy,
  Check,
  GraduationCap,
  Clock,
  ExternalLink,
  Download,
} from "lucide-react";
import { z } from "zod";

interface ApplicationReviewDrawerProps {
  applicationId: string | null;
  onClose: () => void;
  onActionComplete?: () => void;
}

const rejectSchema = z.object({
  reason: z.string().trim().min(10, "Rejection reason must be at least 10 characters long for audit compliance"),
});

export default function ApplicationReviewDrawer({
  applicationId,
  onClose,
  onActionComplete,
}: ApplicationReviewDrawerProps) {
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState<"profile" | "banking" | "documents">("profile");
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
    setActionError(null);
    try {
      await downloadAuthenticatedDocument(docUrl);
    } catch {
      setActionError("Failed to download document. Please verify your session.");
    } finally {
      setDownloadingDocKey(null);
    }
  };

  const handleDownloadAllZip = async () => {
    if (!app) return;
    setDownloadingZip(true);
    setActionError(null);
    try {
      await downloadApplicationDocumentsZip(app.id, app.registration_no);
    } catch {
      setActionError("Failed to download documents ZIP archive. Please try again.");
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

  useEffect(() => {
    if (!applicationId || confirmApproveOpen || rejectModalOpen || previewDoc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [applicationId, confirmApproveOpen, rejectModalOpen, previewDoc, onClose]);

  const { data: app, isLoading, error } = useQuery({
    queryKey: ["adminAppDetail", applicationId],
    queryFn: () => (applicationId ? getAdminApplication(applicationId) : null),
    enabled: !!applicationId,
  });

  const approveMutation = useMutation({
    mutationFn: approveApplication,
    onSuccess: () => {
      setActionError(null);
      setConfirmApproveOpen(false);
      qc.invalidateQueries({ queryKey: ["adminApps"] });
      qc.invalidateQueries({ queryKey: ["adminMetrics"] });
      qc.invalidateQueries({ queryKey: ["adminAppDetail", applicationId] });
      onActionComplete?.();
    },
    onError: (err: any) => {
      setConfirmApproveOpen(false);
      if (err.response?.status === 409) {
        setActionError(
          err.response?.data?.error ||
            "Conflict: The category quota was just filled by another administrator. Approvals are now locked."
        );
      } else {
        setActionError(err.response?.data?.error || "Failed to approve application.");
      }
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => rejectApplication(id, reason),
    onSuccess: () => {
      setActionError(null);
      setRejectModalOpen(false);
      setRejectReason("");
      qc.invalidateQueries({ queryKey: ["adminApps"] });
      qc.invalidateQueries({ queryKey: ["adminMetrics"] });
      qc.invalidateQueries({ queryKey: ["adminAppDetail", applicationId] });
      onActionComplete?.();
    },
    onError: (err: any) => {
      setRejectError(err.response?.data?.error || "Failed to reject application.");
    },
  });

  if (!applicationId) return null;

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedRegNo(true);
    setTimeout(() => setCopiedRegNo(false), 2000);
  };

  const handleConfirmReject = () => {
    setRejectError("");
    const validation = rejectSchema.safeParse({ reason: rejectReason });
    if (!validation.success) {
      setRejectError(validation.error.issues?.[0]?.message || "Rejection reason must be at least 10 characters long");
      return;
    }
    rejectMutation.mutate({ id: applicationId, reason: rejectReason.trim() });
  };

  const isCategoryLocked = app ? !app.is_approval_open || app.approved_count >= app.approval_limit : false;
  const documentsList = buildAdminDocumentsList(app);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Candidate Admission Review Drawer"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 overflow-hidden bg-[#2A211B]/75 backdrop-blur-sm flex justify-end"
    >
      <div className="w-full max-w-3xl bg-white h-full shadow-2xl border-l border-[#D9C5A3] flex flex-col animate-modal-in">
        {/* Top Header */}
        <div className="px-4 sm:px-6 py-4 bg-[#2A211B] text-[#F5EFE3] flex items-center justify-between gap-3 border-b border-[#3B3028] shrink-0">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-xs font-bold bg-[#3B3028] border border-[#D9C5A3]/30 px-2.5 py-1 rounded-lg text-[#D9C5A3] flex items-center gap-1.5 min-w-0 max-w-full break-all">
                {app?.registration_no || "LOADING..."}
                {app?.registration_no && (
                  <button
                    type="button"
                    onClick={() => handleCopy(app.registration_no)}
                    aria-label="Copy registration number"
                    title="Copy Registration Number"
                    className="hover:text-[#F5EFE3] transition cursor-pointer shrink-0"
                  >
                    {copiedRegNo ? (
                      <Check className="w-3.5 h-3.5 text-[#5C6B45]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                )}
              </span>

              {app && (
                <span className={`px-3 py-0.5 rounded-full text-xs shrink-0 ${statusBadgeColor(app.status)}`}>
                  {app.status}
                </span>
              )}
            </div>

            <div className="text-xs text-[#D9C5A3]/80 flex flex-wrap items-center gap-2 min-w-0">
              <span>Candidate Admission Dossier</span>
              <span aria-hidden="true">•</span>
              <span className="text-[#F5EFE3] font-semibold min-w-0 break-words">
                {app?.category_title}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dossier drawer"
            className="p-2 rounded-lg text-[#D9C5A3] hover:text-[#F5EFE3] hover:bg-[#3B3028] transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Action Error Banner */}
        {actionError && (
          <div className="px-4 sm:px-6 pt-4 shrink-0">
            <Alert variant="error">{actionError}</Alert>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 min-w-0">
          {isLoading && <LoadingState message="Retrieving candidate verification dossier..." />}

          {error && (
            <ErrorState
              title="Dossier Unavailable"
              description="Failed to load applicant dossier. Please close and try again."
              onRetry={onClose}
            />
          )}

          {app && (
            <>
              {/* Category Quota Status Bar */}
              <div
                className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isCategoryLocked
                    ? "bg-[#FDF2EE] border-[#C97B65]/60 text-[#632919]"
                    : "bg-[#FAF6EE] border-[#D9C5A3] text-[#3B3028]"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#6E5D50]">
                    Target Trade Approval Quota
                  </div>
                  <div className="font-serif font-bold text-base text-[#3B3028] mt-0.5 min-w-0 break-words">
                    {app.category_title}
                  </div>
                </div>

                <div className="text-left sm:text-right shrink-0 space-y-1">
                  <div className="text-xs font-bold">
                    Quota Allocation: <strong className="font-mono">{app.approved_count}</strong> / {app.approval_limit}
                  </div>
                  {isCategoryLocked ? (
                    <Badge variant="danger">
                      <Lock className="w-3 h-3" aria-hidden="true" /> QUOTA FULL (LOCKED)
                    </Badge>
                  ) : (
                    <Badge variant="success">
                      {app.approval_limit - app.approved_count} seats remaining
                    </Badge>
                  )}
                </div>
              </div>

              {/* Status Note if Rejected */}
              {app.status === "REJECTED" && (
                <Alert variant="error" title="Administrative Rejection Reason (Audit Logged)">
                  <p className="font-mono text-xs bg-white p-2.5 rounded-lg border border-[#C97B65]/40 text-[#632919] mt-1 break-words">
                    {app.rejection_reason}
                  </p>
                </Alert>
              )}

              {/* Navigation Tabs inside Drawer */}
              <div role="tablist" aria-label="Dossier sections" className="flex border-b border-[#D9C5A3] gap-4 sm:gap-6 text-xs font-bold overflow-x-auto">
                {[
                  { id: "profile", label: "Candidate Profile & Identity" },
                  { id: "banking", label: "DBT Bank Stipend Account" },
                  { id: "documents", label: "Document Verification Suite" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id as "profile" | "banking" | "documents")}
                    className={`pb-2.5 transition relative cursor-pointer whitespace-nowrap shrink-0 ${
                      activeTab === tab.id
                        ? "text-[#8B5E3C] border-b-2 border-[#8B5E3C]"
                        : "text-[#6E5D50] hover:text-[#3B3028]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Tab 1: Profile & Identity */}
              {activeTab === "profile" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-[#FAF6EE] rounded-xl p-4 border border-[#D9C5A3] space-y-3 text-xs min-w-0">
                      <div className="flex items-center gap-2 font-bold text-[#3B3028] text-xs uppercase tracking-wider pb-2 border-b border-[#D9C5A3]">
                        <User className="w-4 h-4 text-[#8B5E3C] shrink-0" aria-hidden="true" />
                        <span>Personal Dossier</span>
                      </div>
                      <div className="flex justify-between gap-2 min-w-0">
                        <span className="text-[#6E5D50] shrink-0">Full Name</span>
                        <span className="font-bold text-[#3B3028] text-right min-w-0 break-words">{app.full_name}</span>
                      </div>
                      <div className="flex justify-between gap-2 min-w-0">
                        <span className="text-[#6E5D50] shrink-0">Father&apos;s Name</span>
                        <span className="font-bold text-[#3B3028] text-right min-w-0 break-words">{app.guardian_name}</span>
                      </div>
                      <div className="flex justify-between gap-2 min-w-0">
                        <span className="text-[#6E5D50] shrink-0">Date of Birth</span>
                        <span className="font-bold text-[#3B3028] font-mono min-w-0 break-words">{app.dob}</span>
                      </div>
                      <div className="flex justify-between gap-2 min-w-0">
                        <span className="text-[#6E5D50] shrink-0">Gender</span>
                        <span className="font-bold text-[#3B3028] min-w-0 break-words">{app.gender}</span>
                      </div>
                      <div className="flex justify-between items-center gap-2 min-w-0">
                        <span className="text-[#6E5D50] shrink-0">Social Category</span>
                        <Badge variant="primary">{app.social_category}</Badge>
                      </div>
                    </div>

                    <div className="bg-[#FAF6EE] rounded-xl p-4 border border-[#D9C5A3] space-y-3 text-xs min-w-0">
                      <div className="flex items-center gap-2 font-bold text-[#3B3028] text-xs uppercase tracking-wider pb-2 border-b border-[#D9C5A3]">
                        <Shield className="w-4 h-4 text-[#8B5E3C] shrink-0" aria-hidden="true" />
                        <span>Government ID Verification</span>
                      </div>
                      <div className="flex justify-between gap-2 min-w-0">
                        <span className="text-[#6E5D50] shrink-0">Government ID Type</span>
                        <span className="font-bold text-[#3B3028] text-right min-w-0 break-words">{app.gov_id_type}</span>
                      </div>
                      <div className="flex justify-between items-center gap-2 min-w-0">
                        <span className="text-[#6E5D50] shrink-0">ID Verification Last 4</span>
                        <span className="font-mono font-bold text-[#3B3028] bg-white border border-[#D9C5A3] px-2.5 py-0.5 rounded-md shrink-0">
                          •••• {app.gov_id_last4}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2 min-w-0">
                        <span className="text-[#6E5D50] shrink-0">District &amp; State</span>
                        <span className="font-bold text-[#3B3028] text-right min-w-0 break-words">{app.district_state_pin}</span>
                      </div>
                      <div className="flex justify-between gap-2 min-w-0">
                        <span className="text-[#6E5D50] shrink-0">Sub-Division</span>
                        <span className="font-bold text-[#3B3028] text-right min-w-0 break-words">{app.sub_division || "—"}</span>
                      </div>
                      <div className="flex justify-between gap-2 min-w-0">
                        <span className="text-[#6E5D50] shrink-0">Village</span>
                        <span className="font-bold text-[#3B3028] text-right min-w-0 break-words">{app.village || "—"}</span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[#6E5D50] block mb-1">Permanent Residential Address:</span>
                        <p className="bg-white p-2.5 rounded-lg border border-[#D9C5A3] text-[#3B3028] leading-relaxed text-xs min-w-0 break-words">
                          {app.address_full}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#FAF6EE] rounded-xl p-4 border border-[#D9C5A3] text-xs space-y-3">
                    <div className="flex items-center gap-2 font-bold text-[#3B3028] text-xs uppercase tracking-wider pb-2 border-b border-[#D9C5A3]">
                      <GraduationCap className="w-4 h-4 text-[#8B5E3C] shrink-0" aria-hidden="true" />
                      <span>Academic &amp; Trade Profile</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                      <div className="min-w-0">
                        <span className="text-[#6E5D50] block text-[11px]">Highest Qualification</span>
                        <span className="font-bold text-[#3B3028] block min-w-0 break-words">{app.highest_qual}</span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[#6E5D50] block text-[11px]">Current Occupation</span>
                        <span className="font-bold text-[#3B3028] block min-w-0 break-words">{app.occupation}</span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[#6E5D50] block text-[11px]">Training Mode</span>
                        <span className="font-bold text-[#3B3028] block min-w-0 break-words">{app.training_mode}</span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[#6E5D50] block text-[11px]">Preferred Training District</span>
                        <span className="font-bold text-[#3B3028] block min-w-0 break-words">{app.preferred_training_district || "—"}</span>
                      </div>
                      <div className="min-w-0 sm:col-span-2">
                        <span className="text-[#6E5D50] block text-[11px]">Preferred Centre</span>
                        <span className="font-bold text-[#3B3028] block min-w-0 break-words">{app.preferred_centre || "District Training Center"}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: DBT Stipend Banking */}
              {activeTab === "banking" && (
                <div className="bg-[#FAF6EE] rounded-xl p-4 sm:p-6 border border-[#D9C5A3] space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#D9C5A3]">
                    <div className="flex items-center gap-2 font-bold text-[#3B3028] text-sm">
                      <CreditCard className="w-5 h-5 text-[#8B5E3C] shrink-0" aria-hidden="true" />
                      <span>DBT Stipend Disbursement Account</span>
                    </div>
                    <Badge variant="success">Direct Benefit Transfer Eligible</Badge>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="bg-white p-3.5 rounded-xl border border-[#D9C5A3] space-y-1 min-w-0">
                      <span className="text-[#6E5D50] text-[11px] block">Bank Account Holder</span>
                      <span className="font-bold text-[#3B3028] text-sm block min-w-0 break-words">{app.bank_holder_name || app.full_name}</span>
                    </div>

                    <div className="bg-white p-3.5 rounded-xl border border-[#D9C5A3] space-y-1 min-w-0">
                      <span className="text-[#6E5D50] text-[11px] block">Bank Name &amp; Branch</span>
                      <span className="font-bold text-[#3B3028] text-sm block min-w-0 break-words">{app.bank_name_branch || "Not specified"}</span>
                    </div>

                    <div className="bg-white p-3.5 rounded-xl border border-[#D9C5A3] space-y-1 min-w-0">
                      <span className="text-[#6E5D50] text-[11px] block">Bank Account Number</span>
                      <span className="font-mono font-bold text-[#3B3028] text-sm block min-w-0 break-words">
                        {app.account_number ? `•••• •••• ${app.account_number.slice(-4)}` : "Verified On File"}
                      </span>
                    </div>

                    <div className="bg-white p-3.5 rounded-xl border border-[#D9C5A3] space-y-1 min-w-0">
                      <span className="text-[#6E5D50] text-[11px] block">Bank IFSC Code</span>
                      <span className="font-mono font-bold text-[#8B5E3C] text-sm block min-w-0 break-words">{app.ifsc_code || "—"}</span>
                    </div>
                  </div>

                  <p className="text-[11px] text-[#6E5D50] leading-relaxed">
                    Stipend payments are routed via PFMS (Public Financial Management System) following admission approval.
                  </p>
                </div>
              )}

              {/* Tab 3: Document Verification Suite */}
              {activeTab === "documents" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#D9C5A3] text-xs">
                    <div className="font-bold text-[#3B3028] flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#8B5E3C]" aria-hidden="true" />
                      <span>{documentsList.length} Verification Documents</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[#6E5D50] font-mono text-[11px]">Formats: JPG, PNG, WEBP, PDF &lt; 5MB</span>
                      <Button
                        variant="outline"
                        size="sm"
                        loading={downloadingZip}
                        disabled={!documentsList.some((doc) => Boolean(app.documents?.[doc.key]))}
                        onClick={handleDownloadAllZip}
                      >
                        {!downloadingZip && <Download className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />}
                        <span>{downloadingZip ? "Preparing ZIP..." : "Download All (ZIP)"}</span>
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {documentsList.map((doc) => {
                      const docUrl = app.documents?.[doc.key];
                      return (
                        <div
                          key={doc.key}
                          className="bg-[#FAF6EE] border border-[#D9C5A3] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 min-w-0"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-2xl shrink-0" aria-hidden="true">
                              {doc.icon}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#3B3028] truncate">{doc.label}</div>
                              <span className={`text-[11px] font-semibold ${docUrl ? "text-[#5C6B45]" : "text-[#8D7B6D]"}`}>
                                {docUrl ? "Uploaded & Ready" : "Not Uploaded"}
                              </span>
                            </div>
                          </div>

                          {docUrl ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Button
                                variant="outline"
                                size="sm"
                                className="shrink-0"
                                onClick={() => openDocumentPreview(doc.label, docUrl)}
                              >
                                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>View</span>
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                className="shrink-0"
                                loading={downloadingDocKey === doc.key}
                                onClick={() => handleDownloadSingleDoc(doc.key, docUrl)}
                                aria-label={`Download ${doc.label}`}
                              >
                                {downloadingDocKey !== doc.key && <Download className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />}
                                <span>Download</span>
                              </Button>
                            </div>
                          ) : (
                            <Badge variant="neutral" className="shrink-0">Missing</Badge>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Audit Meta */}
              <div className="text-[11px] text-[#6E5D50] flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E9DEC8]">
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#8D7B6D]" aria-hidden="true" />
                  Submitted: {formatDate(app.submitted_at)}
                </span>
                {app.reviewed_at && (
                  <span>
                    Reviewed by Admin: <strong className="text-[#3B3028]">{formatDate(app.reviewed_at)}</strong>
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer Moderation Actions */}
        {app && (
          <div className="px-4 sm:px-6 py-4 bg-[#FAF6EE] border-t border-[#D9C5A3] flex flex-wrap items-center justify-between gap-3 shrink-0">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close Dossier
            </Button>

            {app.status === "PENDING" ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  variant="danger-outline"
                  size="sm"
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
                  <Button variant="outline" size="sm" disabled title="Category quota reached. No approvals permitted.">
                    <Lock className="w-4 h-4" aria-hidden="true" />
                    <span>Quota Full (Locked)</span>
                  </Button>
                ) : (
                  <Button variant="accent" size="sm" onClick={() => setConfirmApproveOpen(true)}>
                    <CheckCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Approve Candidate</span>
                  </Button>
                )}
              </div>
            ) : (
              <Badge variant="neutral">Action Completed: {app.status}</Badge>
            )}
          </div>
        )}
      </div>

      {/* Shared Modals */}
      {app && (
        <>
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
        </>
      )}

      <AdminDocumentLightbox
        previewDoc={previewDoc}
        loading={previewLoading}
        error={previewError}
        onClose={closePreview}
      />
    </div>
  );
}
