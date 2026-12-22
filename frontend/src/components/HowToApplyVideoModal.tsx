import { Link } from "react-router-dom";
import { PlayCircle, ArrowRight, ExternalLink } from "lucide-react";
import { Modal, Button } from "./ui";
import HowToApplyTutorial from "./HowToApplyTutorial";

interface HowToApplyVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Modal hosting the sequential 3-step "How to Apply" video tutorial
 * (1. Sign Up, 2. Login, 3. Apply) with natural scrolling and live step tracking.
 */
export default function HowToApplyVideoModal({ isOpen, onClose }: HowToApplyVideoModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="4xl"
      eyebrow="STEP-BY-STEP VIDEO GUIDE"
      title="How to Apply — 3-Step Tutorial"
      subtitle="Scroll through Step 1 (Sign Up), Step 2 (Login), and Step 3 (Apply) — each with its own video and checklist."
      headerIcon={<PlayCircle className="w-5 h-5 text-[#D9C5A3]" aria-hidden="true" />}
      bodyClassName="p-4 sm:p-6 max-h-[75vh] overflow-y-auto"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close
            </Button>
            <Link
              to="/how-to-apply"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B5E3C] hover:text-[#734C30] transition"
            >
              <span>Open Full Page</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
          <Link
            to="/apply"
            onClick={onClose}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#8B5E3C] hover:bg-[#734C30] text-[#F5EFE3] font-semibold text-sm rounded-lg shadow-sm transition"
          >
            <span>Start Application Now</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      }
    >
      {isOpen && <HowToApplyTutorial compact onAction={onClose} />}
    </Modal>
  );
}
