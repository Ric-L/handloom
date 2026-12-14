import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  User,
  Phone,
  Mail,
  MapPin,
  FileText,
  Calendar,
  Eye,
  ExternalLink,
  Download,
} from "lucide-react";
import client from "../../api/client";
import { fetchAuthenticatedDocument, downloadAuthenticatedDocument } from "../../api";
import { formatDate, statusBadgeColor } from "../../lib/utils";
import { Alert, Modal, Badge, Button, LoadingState, ErrorState } from "../ui";
import AdminDocumentLightbox from "./AdminDocumentLightbox";

interface CandidateDetailModalProps {
  candidateId: string | null;
  onClose: () => void;
}

interface CandidateProfile {
  id: string;
  mobile_number: string;
  email: string;
  full_name: string;
  father_name: string;
  mother_name: string;
  dob: string;
  country: string;
  state: string;
  district: string;
  sub_division?: string;
  village?: string;
  address_line1: string;
  address_line2: string;
  address_line3: string;
  created_at: string;
  is_disabled: boolean;
}

interface CandidateApplicationSummary {
  id: string;
  registration_no: string;
  category_id: number;
  category_code: string;
  category_title: string;
  status: string;
  rejection_reason: string;
  submitted_at: string;
  reviewed_at?: string | null;
  full_name: string;
  guardian_name: string;
  dob: string;
  gender: string;
  alt_mobile: string;
  social_category: string;
  district: string;
  sub_division?: string;
  village?: string;
  preferred_training_district?: string;
  address_full: string;
  highest_qual: string;
  gov_id_type: string;
  gov_id_last4: string;
  documents: Record<string, string>;
}

interface CandidateDetailResponse {
  candidate: CandidateProfile;
  applications: CandidateApplicationSummary[];
}

const DOC_LABELS: Record<string, string> = {
  photograph: "Passport-Size Photograph",
  category_disability_cert: "Social / Category Certificate",
  address_proof: "Address Proof",
  edu_cert: "Education Certificate",
  id_proof: "Government-Issued ID",
  other_doc: "Other Supporting Document",
};

/**
 * Read-only modal displaying a candidate's complete registered profile,
 * submitted applications, and authenticated document previews.
 */
export default function CandidateDetailModal({
  candidateId,
  onClose,
}: CandidateDetailModalProps) {
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    url: string;
    mimeType?: string;
    rawUrl?: string;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [downloadingDocKey, setDownloadingDocKey] = useState<string | null>(null);
  const [docDownloadError, setDocDownloadError] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery<CandidateDetailResponse>({
    queryKey: ["adminCandidateDetail", candidateId],
    queryFn: async () => {
      const r = await client.get(`/admin/candidates/${candidateId}`);
      return r.data;
    },
    enabled: Boolean(candidateId),
  });

  const closePreview = () => {
    if (previewDoc?.url.startsWith("blob:")) {
      URL.revokeObjectURL(previewDoc.url);
    }
    setPreviewDoc(null);
    setPreviewError(null);
  };

  const openDocumentPreview = async (title: string, docUrl?: string) => {
    if (!docUrl) {
      setPreviewError("This document was not uploaded.");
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
      setPreviewError("Failed to load document securely.");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownloadDoc = async (docUniqueKey: string, docUrl: string) => {
    setDownloadingDocKey(docUniqueKey);
    setDocDownloadError(null);
    try {
      await downloadAuthenticatedDocument(docUrl);
    } catch {
      setDocDownloadError("Failed to download document. Please try again.");
    } finally {
      setDownloadingDocKey(null);
    }
  };

  const cand = data?.candidate;
  const apps = data?.applications || [];
  const addressParts = [
    cand?.address_line1,
    cand?.address_line2,
    cand?.address_line3,
    cand?.village,
    cand?.sub_division,
    cand?.district,
    cand?.state,
    cand?.country,
  ].filter(Boolean);

  return (
    <>
      <Modal
        isOpen={Boolean(candidateId)}
        onClose={onClose}
        size="4xl"
        eyebrow="CANDIDATE RECORD (READ-ONLY)"
        title={cand?.full_name || "Candidate Details"}
        subtitle={cand ? `Mobile: ${cand.mobile_number} • Registered ${formatDate(cand.created_at)}` : undefined}
        headerIcon={<User className="w-5 h-5 text-[#D9C5A3]" aria-hidden="true" />}
        bodyClassName="p-4 sm:p-6 space-y-6 bg-[#FAF6EE]/40"
        footer={
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        }
      >
        {isLoading ? (
          <LoadingState message="Loading candidate details..." />
        ) : error ? (
          <ErrorState
            title="Could not load candidate details"
            description={(error as any)?.response?.data?.error || "Please verify your permissions and try again."}
            onRetry={() => refetch()}
          />
        ) : cand ? (
          <div className="space-y-6">
            {/* Personal & Contact Details */}
            <div className="bg-white border border-[#D9C5A3] rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E9DEC8] pb-2.5">
                <h3 className="font-serif text-lg text-[#3B3028] flex items-center gap-2 min-w-0">
                  <User className="w-4 h-4 text-[#8B5E3C] shrink-0" aria-hidden="true" />
                  <span className="break-words">Personal &amp; Contact Information</span>
                </h3>
                {cand.is_disabled && <Badge variant="danger">Account Disabled</Badge>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                <div className="min-w-0 break-words">
                  <span className="text-xs text-[#6E5D50] block">Full Name</span>
                  <strong className="text-[#3B3028] break-words block">{cand.full_name || "—"}</strong>
                </div>
                <div className="min-w-0 break-words">
                  <span className="text-xs text-[#6E5D50] flex items-center gap-1">
                    <Phone className="w-3 h-3 shrink-0" aria-hidden="true" /> Mobile Number
                  </span>
                  <strong className="font-mono text-[#3B3028] break-words block">{cand.mobile_number}</strong>
                </div>
                <div className="min-w-0 break-words">
                  <span className="text-xs text-[#6E5D50] flex items-center gap-1">
                    <Mail className="w-3 h-3 shrink-0" aria-hidden="true" /> Email
                  </span>
                  <strong className="text-[#3B3028] break-all block">{cand.email || "—"}</strong>
                </div>
                <div className="min-w-0 break-words">
                  <span className="text-xs text-[#6E5D50] flex items-center gap-1">
                    <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" /> Date of Birth
                  </span>
                  <strong className="text-[#3B3028] break-words block">{cand.dob ? formatDate(cand.dob) : "—"}</strong>
                </div>
                <div className="min-w-0 break-words">
                  <span className="text-xs text-[#6E5D50] block">Father&apos;s Name</span>
                  <strong className="text-[#3B3028] break-words block">{cand.father_name || "—"}</strong>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E9DEC8] min-w-0">
                <span className="text-xs text-[#6E5D50] flex items-center gap-1 mb-1">
                  <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" /> Registered Address
                </span>
                <p className="text-sm font-medium text-[#3B3028] break-words">
                  {addressParts.length > 0 ? addressParts.join(", ") : "—"}
                </p>
              </div>
            </div>

            {/* Submitted Applications & Documents */}
            <div className="space-y-3">
              <h3 className="font-serif text-lg text-[#3B3028] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#5C6B45]" aria-hidden="true" />
                <span>Submitted Applications ({apps.length})</span>
              </h3>

              {apps.length === 0 ? (
                <div className="bg-white border border-[#D9C5A3] rounded-xl p-6 text-center text-sm text-[#6E5D50]">
                  This candidate has not submitted any training applications yet.
                </div>
              ) : (
                <div className="space-y-4">
                  {docDownloadError && <Alert variant="error">{docDownloadError}</Alert>}
                  {apps.map((app) => {
                    const docEntries = Object.entries(app.documents || {}).filter(
                      ([key, url]) => key !== "other_doc_label" && Boolean(url)
                    );
                    return (
                      <div
                        key={app.id}
                        className="bg-white border border-[#D9C5A3] rounded-xl p-4 sm:p-5 space-y-4 min-w-0"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E9DEC8] pb-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusBadgeColor(app.status)}`}>
                                {app.status}
                              </span>
                              {app.registration_no && (
                                <span className="font-mono text-xs font-semibold text-[#8B5E3C] bg-[#FAF6EE] px-2.5 py-0.5 rounded border border-[#D9C5A3] break-all">
                                  {app.registration_no}
                                </span>
                              )}
                            </div>
                            <h4 className="font-serif text-lg text-[#3B3028] break-words">
                              {app.category_title || "Training Trade"}
                            </h4>
                          </div>
                          <span className="text-xs text-[#6E5D50] shrink-0">
                            Submitted {formatDate(app.submitted_at)}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                          <div className="min-w-0 break-words">
                            <span className="text-[#6E5D50] block">Social Category</span>
                            <strong className="text-[#3B3028] break-words block">{app.social_category || "—"}</strong>
                          </div>
                          <div className="min-w-0 break-words">
                            <span className="text-[#6E5D50] block">District</span>
                            <strong className="text-[#3B3028] break-words block">{app.district || "—"}</strong>
                          </div>
                          {(app.sub_division || app.village) && (
                            <>
                              <div className="min-w-0 break-words">
                                <span className="text-[#6E5D50] block">Sub-Division</span>
                                <strong className="text-[#3B3028] break-words block">{app.sub_division || "—"}</strong>
                              </div>
                              <div className="min-w-0 break-words">
                                <span className="text-[#6E5D50] block">Village</span>
                                <strong className="text-[#3B3028] break-words block">{app.village || "—"}</strong>
                              </div>
                            </>
                          )}
                          {app.preferred_training_district && (
                            <div className="min-w-0 break-words">
                              <span className="text-[#6E5D50] block">Preferred Training District</span>
                              <strong className="text-[#3B3028] break-words block">{app.preferred_training_district}</strong>
                            </div>
                          )}
                          <div className="min-w-0 break-words">
                            <span className="text-[#6E5D50] block">Education</span>
                            <strong className="text-[#3B3028] break-words block">{app.highest_qual || "—"}</strong>
                          </div>
                          <div className="min-w-0 break-words">
                            <span className="text-[#6E5D50] block">Government ID</span>
                            <strong className="text-[#3B3028] break-words block">
                              {app.gov_id_type ? `${app.gov_id_type} (****${app.gov_id_last4})` : "—"}
                            </strong>
                          </div>
                          <div className="sm:col-span-2 min-w-0 break-words">
                            <span className="text-[#6E5D50] block">Application Address</span>
                            <strong className="text-[#3B3028] break-words block">{app.address_full || "—"}</strong>
                          </div>
                        </div>

                        {app.rejection_reason && (
                          <div className="p-3 rounded-lg bg-[#FDF2EE] border border-[#C97B65]/40 text-xs text-[#7A3526] break-words">
                            <strong>Rejection Reason:</strong> {app.rejection_reason}
                          </div>
                        )}

                        {docEntries.length > 0 && (
                          <div className="pt-2 border-t border-[#E9DEC8] space-y-2">
                            <span className="text-xs font-semibold text-[#3B3028] block">
                              Submitted Documents
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {docEntries.map(([key, url]) => {
                                const label =
                                  key === "other_doc"
                                    ? app.documents?.other_doc_label?.trim() || DOC_LABELS.other_doc
                                    : DOC_LABELS[key] || key;
                                const downloadId = `${app.id}:${key}`;
                                const isDownloading = downloadingDocKey === downloadId;
                                return (
                                  <div
                                    key={key}
                                    className="inline-flex items-center rounded-lg bg-[#FAF6EE] border border-[#D9C5A3] text-xs font-medium text-[#3B3028] max-w-full min-w-0 overflow-hidden"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => openDocumentPreview(label, String(url))}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 hover:bg-[#EDE3D2] transition cursor-pointer min-w-0"
                                    >
                                      <Eye className="w-3.5 h-3.5 text-[#8B5E3C] shrink-0" aria-hidden="true" />
                                      <span className="break-words text-left">{label}</span>
                                      <ExternalLink className="w-3 h-3 text-[#6E5D50] shrink-0" aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDownloadDoc(downloadId, String(url))}
                                      disabled={isDownloading}
                                      aria-label={`Download ${label}`}
                                      title={`Download ${label}`}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border-l border-[#D9C5A3] bg-white hover:bg-[#EDE3D2] text-[#8B5E3C] font-semibold transition cursor-pointer disabled:opacity-50 shrink-0"
                                    >
                                      <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                      <span>{isDownloading ? "..." : "Download"}</span>
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <AdminDocumentLightbox
        previewDoc={previewDoc}
        loading={previewLoading}
        error={previewError}
        onClose={closePreview}
      />
    </>
  );
}
