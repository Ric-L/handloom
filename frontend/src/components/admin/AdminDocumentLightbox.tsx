import { useState } from "react";
import { FileText, Download } from "lucide-react";
import { Modal, Button, Alert, LoadingState } from "../ui";
import { downloadAuthenticatedDocument } from "../../api";
import type { Application } from "../../types";

export interface DocumentSuiteItem {
  key: string;
  label: string;
  icon: string;
  type: string;
}

export function buildAdminDocumentsList(app?: Application | null): DocumentSuiteItem[] {
  const base: DocumentSuiteItem[] = [
    { key: "photograph", label: "Passport Photograph", icon: "📷", type: "Photo ID" },
    {
      key: "id_proof",
      label: app?.gov_id_type ? `${app.gov_id_type} ID Proof` : "Government ID Proof",
      icon: "🪪",
      type: "Identity",
    },
    { key: "address_proof", label: "Address Proof", icon: "🏡", type: "Residential" },
    { key: "edu_cert", label: "Education Certificate", icon: "🎓", type: "Academic" },
    { key: "category_disability_cert", label: "Social / Disability Certificate", icon: "📜", type: "Category Proof" },
  ];

  if (app?.documents?.other_doc) {
    const customLabel = app.documents.other_doc_label?.trim();
    base.push({
      key: "other_doc",
      label: customLabel || "Other Supporting Document",
      icon: "📎",
      type: "Optional Supplement",
    });
  }
  if (app?.documents?.bank_passbook) {
    base.push({ key: "bank_passbook", label: "Bank Passbook (Legacy)", icon: "🏦", type: "Legacy Record" });
  }
  if (app?.documents?.signature_thumb) {
    base.push({ key: "signature_thumb", label: "Signature / Thumb Impression (Legacy)", icon: "✍️", type: "Legacy Record" });
  }

  return base;
}

interface AdminDocumentLightboxProps {
  previewDoc: { title: string; url: string; mimeType?: string; rawUrl?: string } | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
}

export default function AdminDocumentLightbox({
  previewDoc,
  loading,
  error,
  onClose,
}: AdminDocumentLightboxProps) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const handleDownload = async () => {
    if (!previewDoc?.rawUrl) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      await downloadAuthenticatedDocument(previewDoc.rawUrl);
    } catch {
      setDownloadError("Failed to download document. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(previewDoc)}
      onClose={() => {
        setDownloadError(null);
        onClose();
      }}
      size="3xl"
      zIndexClass="z-[70]"
      eyebrow="Secure Document Inspection"
      title={previewDoc?.title || "Document Preview"}
      headerIcon={<FileText className="w-5 h-5 text-[#D9C5A3]" aria-hidden="true" />}
      bodyClassName="p-4 sm:p-6 space-y-3"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div>
            {previewDoc?.rawUrl && (
              <Button
                variant="primary"
                size="sm"
                loading={downloading}
                disabled={loading || Boolean(error)}
                onClick={handleDownload}
              >
                {!downloading && <Download className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{downloading ? "Downloading..." : "Download Document"}</span>
              </Button>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setDownloadError(null);
              onClose();
            }}
          >
            Close Lightbox
          </Button>
        </div>
      }
    >
      {downloadError && (
        <Alert variant="error">{downloadError}</Alert>
      )}
      <div className="h-[55vh] sm:h-[65vh] max-h-[520px] min-h-[260px] bg-[#FAF6EE] rounded-xl overflow-hidden flex items-center justify-center border border-[#D9C5A3]">
        {loading ? (
          <LoadingState message="Decrypting & loading document securely..." />
        ) : error ? (
          <div className="px-6 max-w-md w-full">
            <Alert variant="error" title="Document Unavailable">
              {error}
            </Alert>
          </div>
        ) : previewDoc?.mimeType === "application/pdf" ? (
          <iframe src={previewDoc.url} title={previewDoc.title} className="w-full h-full border-0" />
        ) : previewDoc ? (
          <img
            src={previewDoc.url}
            alt={previewDoc.title}
            className="max-h-full max-w-full object-contain"
          />
        ) : null}
      </div>
    </Modal>
  );
}
