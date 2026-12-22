import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, PhoneCall } from "lucide-react";
import HowToApplyTutorial from "../components/HowToApplyTutorial";

/**
 * Full-page beginner-friendly "How to Apply" 3-step tutorial (Sign Up -> Login -> Apply).
 */
export default function HowToApplyPage() {
  return (
    <div className="min-h-screen bg-[#FAF6EE]">
      {/* Hero Header */}
      <section className="border-b border-[#D9C5A3] bg-gradient-to-b from-[#F5EFE3] to-[#FAF6EE]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#C9AF89] bg-[#FFFDF9] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#8B5E3C] mb-4">
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Candidate Onboarding Guide</span>
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#3B3028] tracking-tight leading-tight">
              How to Apply
            </h1>
            <p className="mt-3 text-base sm:text-lg text-[#5C4D42] leading-relaxed">
              Follow these three simple video-guided steps to create your account, sign in, and submit your PM VIKAS handloom &amp; handicrafts training application smoothly.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href="#tutorial-step-1-signup"
                className="inline-flex items-center gap-2 rounded-xl bg-[#8B5E3C] hover:bg-[#734C30] text-[#F5EFE3] px-5 py-2.5 text-sm font-semibold shadow-sm transition"
              >
                <span>Start Step 1: Sign Up</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
              <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#6E5D50]">
                <PhoneCall className="w-4 h-4 text-[#8B5E3C]" aria-hidden="true" />
                Need help? Helpline: <strong className="text-[#3B3028]">0385-245 1495</strong>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Sequential 3-Step Tutorial */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <HowToApplyTutorial />
      </main>
    </div>
  );
}
