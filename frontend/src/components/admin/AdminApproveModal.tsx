import { CheckCircle } from "lucide-react";
import { Modal, Button, Alert } from "../ui";

interface AdminApproveModalProps {
  isOpen: boolean;
  onClose: () => void;
  candidateName: string;
  categoryCode: string;
  categoryTitle: string;
  approvedCount: number;
  approvalLimit: number;
  isPending: boolean;
  onConfirm: () => void;
}

export default function AdminApproveModal({
  isOpen,
  onClose,
  candidateName,
  categoryCode,
  categoryTitle,
  approvedCount,
  approvalLimit,
  isPending,
  onConfirm,
}: AdminApproveModalProps) {
  const isFinalSeat = approvedCount + 1 === approvalLimit;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      zIndexClass="z-[60]"
      eyebrow="Quota & Approval Decision"
      title="Confirm Candidate Approval"
      headerIcon={<CheckCircle className="w-5 h-5 text-[#D9C5A3]" aria-hidden="true" />}
      bodyClassName="p-4 sm:p-6 space-y-4"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="accent" size="md" loading={isPending} onClick={onConfirm} className="max-w-full">
            {isPending ? "Executing Atomic Quota Guard..." : "Confirm & Approve"}
          </Button>
        </div>
      }
    >
      <p className="text-xs sm:text-sm text-[#6E5D50] leading-relaxed min-w-0 break-words">
        Are you sure you want to approve candidate <strong className="text-[#3B3028] break-words">{candidateName}</strong> for trade{" "}
        <strong className="text-[#3B3028] break-words">
          {categoryTitle}
        </strong>
        ?
      </p>

      <div className="bg-[#FAF6EE] border border-[#D9C5A3] p-4 rounded-xl text-xs text-[#3B3028] space-y-1.5 font-medium">
        <div>
          Current Approvals: <strong>{approvedCount}</strong> / {approvalLimit}
        </div>
        <div>
          Will increment to <strong>{approvedCount + 1}</strong>
        </div>
      </div>

      {isFinalSeat && (
        <Alert variant="warning" title="Final Available Seat">
          This approval will allocate the final available seat and automatically lock further approvals for this trade.
        </Alert>
      )}
    </Modal>
  );
}
