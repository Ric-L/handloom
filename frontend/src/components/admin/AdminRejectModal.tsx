import { useId } from "react";
import { XCircle } from "lucide-react";
import { Modal, Button } from "../ui";

export const REJECTION_PRESETS = [
  "Incomplete identity proof uploaded",
  "Government ID details do not match applicant name or photo",
  "Bank account details unverified or passbook copy illegible",
  "Educational qualification certificate invalid or unreadable",
  "Candidate residential address outside permissible training district",
  "Duplicate registration detected under alternate mobile number",
];

interface AdminRejectModalProps {
  isOpen: boolean;
  onClose: () => void;
  candidateName: string;
  rejectReason: string;
  onReasonChange: (val: string) => void;
  rejectError: string;
  isPending: boolean;
  onConfirm: () => void;
}

export default function AdminRejectModal({
  isOpen,
  onClose,
  candidateName,
  rejectReason,
  onReasonChange,
  rejectError,
  isPending,
  onConfirm,
}: AdminRejectModalProps) {
  const textareaId = useId();
  const minReached = rejectReason.trim().length >= 10;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      zIndexClass="z-[60]"
      eyebrow="Audit-Logged Rejection"
      title="Reject Application with Reason"
      headerIcon={<XCircle className="w-5 h-5 text-[#C97B65]" aria-hidden="true" />}
      bodyClassName="p-4 sm:p-6 space-y-5"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            size="md"
            loading={isPending}
            disabled={!minReached}
            onClick={onConfirm}
          >
            {isPending ? "Logging Rejection..." : "Submit Rejection"}
          </Button>
        </div>
      }
    >
      <p className="text-xs sm:text-sm text-[#6E5D50] leading-relaxed min-w-0 break-words">
        Admission policy requires a documented reason for rejecting candidate{" "}
        <strong className="text-[#3B3028] break-words">{candidateName}</strong> (minimum 10 characters). This reason is recorded in audit logs and visible to the applicant.
      </p>

      <div className="space-y-2">
        <span className="block text-[11px] font-bold text-[#6E5D50] uppercase tracking-[0.14em]">
          Fast Administrative Presets
        </span>
        <div className="flex flex-wrap gap-1.5">
          {REJECTION_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onReasonChange(preset)}
              className="max-w-full text-xs bg-[#FAF6EE] hover:bg-[#FDF2EE] hover:text-[#7A3526] hover:border-[#C97B65] border border-[#D9C5A3] text-[#3B3028] px-3 py-1.5 rounded-lg transition text-left cursor-pointer font-medium whitespace-normal break-words"
            >
              + {preset}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label
          htmlFor={textareaId}
          className="block text-xs font-bold text-[#3B3028] uppercase tracking-wider mb-1.5"
        >
          Mandatory Rejection Reason <span className="text-[#A9442A]">*</span>
        </label>
        <textarea
          id={textareaId}
          value={rejectReason}
          onChange={(e) => onReasonChange(e.target.value)}
          rows={3}
          aria-invalid={Boolean(rejectError)}
          aria-describedby={rejectError ? `${textareaId}-error` : undefined}
          placeholder="Enter specific audit remarks for rejection..."
          className={`w-full p-3.5 border rounded-xl text-xs sm:text-sm bg-[#FAF6EE] focus:bg-white text-[#3B3028] placeholder-[#8D7B6D] focus:outline-none focus:ring-2 transition font-medium ${
            rejectError
              ? "border-[#A9442A] focus:ring-[#A9442A]/30"
              : "border-[#D9C5A3] focus:border-[#8B5E3C] focus:ring-[#8B5E3C]/25"
          }`}
        />
        <div className="flex flex-wrap justify-between items-center mt-1.5 text-[11px] gap-2">
          <span className={minReached ? "text-[#5C6B45] font-bold" : "text-[#8B5E3C] font-bold"}>
            {rejectReason.trim().length} / 10 characters minimum
          </span>
          {rejectError && (
            <span id={`${textareaId}-error`} role="alert" className="text-[#A9442A] font-bold min-w-0 break-words">
              {rejectError}
            </span>
          )}
        </div>
      </div>
    </Modal>
  );
}
