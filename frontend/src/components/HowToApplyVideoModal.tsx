import { Link } from "react-router-dom";
import { PlayCircle, ArrowRight } from "lucide-react";
import { Modal, Button } from "./ui";

interface HowToApplyVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CHAPTERS = [
  "1. Sign in & Start",
  "2. Trade, Personal & Address Docs",
  "3. Education, Govt ID & Bank Details",
  "4. Review, Submit & Track Status",
];

/**
 * Modal video player for the beginner-friendly "How to Apply" portal walkthrough.
 */
export default function HowToApplyVideoModal({ isOpen, onClose }: HowToApplyVideoModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="4xl"
      eyebrow="STEP-BY-STEP VIDEO GUIDE"
      title="How to Apply — Candidate Walkthrough"
      subtitle="Watch the complete step-by-step walkthrough from signing in to submitting your application and tracking status."
      headerIcon={<PlayCircle className="w-5 h-5 text-[#D9C5A3]" aria-hidden="true" />}
      bodyClassName="p-4 sm:p-6 space-y-4"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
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
      {isOpen && (
        <div className="rounded-xl overflow-hidden border border-[#D9C5A3] bg-[#3B3028] aspect-video">
          <video
            src="/tutorials/how-to-apply.mp4"
            controls
            autoPlay
            playsInline
            preload="metadata"
            className="w-full h-full object-contain"
          >
            Your browser does not support embedded video playback. You can{" "}
            <a href="/tutorials/how-to-apply.mp4" className="underline text-[#D9C5A3]">
              download the tutorial video
            </a>{" "}
            directly.
          </video>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {CHAPTERS.map((label) => (
          <div
            key={label}
            className="px-3 py-2 rounded-lg bg-[#FAF6EE] border border-[#D9C5A3] text-xs font-medium text-[#3B3028]"
          >
            {label}
          </div>
        ))}
      </div>
    </Modal>
  );
}
