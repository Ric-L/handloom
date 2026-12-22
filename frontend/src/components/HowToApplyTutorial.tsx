import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Info,
  PlayCircle,
  Sparkles,
} from "lucide-react";
import { HOW_TO_APPLY_STEPS, type HowToApplyStep } from "../data/howToApplySteps";

interface HowToApplyTutorialProps {
  /** Optional callback invoked when user clicks a step CTA (e.g. to close a modal). */
  onAction?: () => void;
  /** Compact mode for rendering inside a scrollable modal body. */
  compact?: boolean;
}

function StepVideoPlayer({
  step,
  onCompleted,
}: {
  step: HowToApplyStep;
  onCompleted: () => void;
}) {
  const [src, setSrc] = useState(step.videoSrc);
  const [usingFallback, setUsingFallback] = useState(false);

  const handleError = () => {
    if (!usingFallback && src !== step.fallbackVideoSrc) {
      setUsingFallback(true);
      setSrc(step.fallbackVideoSrc);
    }
  };

  return (
    <div className="space-y-2">
      <div className="relative rounded-2xl overflow-hidden border border-[#D9C5A3] bg-[#2C231D] shadow-sm aspect-video group">
        <video
          key={src}
          src={src}
          controls
          playsInline
          preload="metadata"
          onError={handleError}
          onEnded={onCompleted}
          className="w-full h-full object-contain bg-[#2C231D]"
          aria-label={`${step.title} — ${step.posterLabel}`}
        >
          {step.subtitlesSrc && !usingFallback && (
            <track
              kind="subtitles"
              src={step.subtitlesSrc}
              srcLang="en"
              label="English Captions"
              default
            />
          )}
          Your browser does not support embedded video playback. You can{" "}
          <a href={src} className="underline text-[#D9C5A3]">
            download this tutorial video
          </a>{" "}
          directly.
        </video>

        {/* Step badge overlay */}
        <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-[#3B3028]/85 backdrop-blur-sm border border-[#D9C5A3]/40 px-3 py-1 text-[11px] font-semibold tracking-wide text-[#F5EFE3]">
          <PlayCircle className="w-3.5 h-3.5 text-[#D9C5A3]" aria-hidden="true" />
          <span>Step {step.number} of 3</span>
        </div>

        <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-1 rounded-full bg-[#3B3028]/85 backdrop-blur-sm border border-[#D9C5A3]/30 px-2.5 py-1 text-[11px] font-medium text-[#E8DCC8]">
          <Clock className="w-3 h-3" aria-hidden="true" />
          <span>{step.estimatedTime}</span>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-[#6E5D50] px-1">
        <span className="font-medium">{step.posterLabel}</span>
        {usingFallback && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF6EE] border border-[#D9C5A3] px-2 py-0.5 text-[10px] font-medium text-[#8B5E3C]">
            <Info className="w-3 h-3" aria-hidden="true" />
            Showing full walkthrough video
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Sequential 3-step "How to Apply" onboarding tutorial with dedicated video players,
 * natural vertical scrolling, live IntersectionObserver step tracking, and progress indicators.
 */
export default function HowToApplyTutorial({
  onAction,
  compact = false,
}: HowToApplyTutorialProps) {
  const [activeStep, setActiveStep] = useState<number>(1);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
  const sectionRefs = useRef<Record<number, HTMLElement | null>>({});

  useEffect(() => {
    const observers: IntersectionObserver[] = [];

    HOW_TO_APPLY_STEPS.forEach((step) => {
      const el = sectionRefs.current[step.number];
      if (!el) return;

      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              setActiveStep(step.number);
            }
          });
        },
        {
          rootMargin: "-20% 0px -50% 0px",
          threshold: [0.1, 0.35, 0.6],
        }
      );

      observer.observe(el);
      observers.push(observer);
    });

    return () => {
      observers.forEach((o) => o.disconnect());
    };
  }, []);

  const scrollToStep = (stepNumber: number) => {
    const el = sectionRefs.current[stepNumber];
    if (!el) return;
    setActiveStep(stepNumber);
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const toggleCompleted = (stepNumber: number) => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(stepNumber)) next.delete(stepNumber);
      else next.add(stepNumber);
      return next;
    });
  };

  const markCompleted = (stepNumber: number) => {
    setCompletedSteps((prev) => {
      if (prev.has(stepNumber)) return prev;
      const next = new Set(prev);
      next.add(stepNumber);
      return next;
    });
  };

  const progressPercent = Math.round(
    Math.max(activeStep / HOW_TO_APPLY_STEPS.length, completedSteps.size / HOW_TO_APPLY_STEPS.length) * 100
  );

  return (
    <div className={compact ? "space-y-6" : "space-y-8"}>
      {/* Mobile / Tablet Sticky Progress Bar */}
      <div className="lg:hidden sticky top-0 z-20 -mx-1 px-2 py-2.5 bg-[#FFFDF9]/95 backdrop-blur-md border-b border-[#D9C5A3] rounded-t-xl">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#8B5E3C]">
            Step {activeStep} of 3 • {HOW_TO_APPLY_STEPS[activeStep - 1]?.shortTitle}
          </span>
          <span className="text-[11px] font-semibold text-[#6E5D50]">
            {completedSteps.size}/3 done
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {HOW_TO_APPLY_STEPS.map((step) => {
            const isActive = activeStep === step.number;
            const isDone = completedSteps.has(step.number);
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => scrollToStep(step.number)}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition border ${
                  isActive
                    ? "bg-[#8B5E3C] text-[#F5EFE3] border-[#8B5E3C] shadow-xs"
                    : isDone
                    ? "bg-[#F1E8D8] text-[#3B3028] border-[#C9AF89]"
                    : "bg-[#FAF6EE] text-[#6E5D50] border-[#D9C5A3]"
                }`}
              >
                {isDone ? (
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <span className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] border border-current shrink-0">
                    {step.number}
                  </span>
                )}
                <span className="truncate">{step.shortTitle}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Layout: Sticky Left Progress Rail (Desktop) + Sequential Vertical Steps */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Desktop Sticky Vertical Progress Rail */}
        <aside
          aria-label="Tutorial progress"
          className="hidden lg:block lg:col-span-3 sticky top-6 rounded-2xl border border-[#D9C5A3] bg-[#FAF6EE] p-5 shadow-xs"
        >
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#8B5E3C] mb-1">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Your Progress</span>
          </div>
          <p className="text-sm font-bold text-[#3B3028] mb-3">
            {completedSteps.size === 3
              ? "All steps completed!"
              : `Step ${activeStep} of 3`}
          </p>

          {/* Progress Bar */}
          <div className="w-full h-2 rounded-full bg-[#E8DCC8] overflow-hidden mb-5">
            <div
              className="h-full bg-[#8B5E3C] rounded-full transition-all duration-300 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Vertical Step Timeline */}
          <ol className="relative space-y-1">
            {HOW_TO_APPLY_STEPS.map((step, index) => {
              const isActive = activeStep === step.number;
              const isDone = completedSteps.has(step.number);
              const isLast = index === HOW_TO_APPLY_STEPS.length - 1;
              return (
                <li key={step.id} className="relative">
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-[18px] top-9 bottom-0 w-0.5 transition-colors ${
                        isDone || activeStep > step.number ? "bg-[#8B5E3C]" : "bg-[#D9C5A3]"
                      }`}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => scrollToStep(step.number)}
                    className={`w-full text-left flex items-start gap-3 rounded-xl px-2.5 py-2.5 transition ${
                      isActive
                        ? "bg-[#FFFDF9] border border-[#C9AF89] shadow-xs"
                        : "border border-transparent hover:bg-[#F5EFE3]"
                    }`}
                  >
                    <span
                      className={`relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                        isDone
                          ? "bg-[#3F6B4D] text-white"
                          : isActive
                          ? "bg-[#8B5E3C] text-[#F5EFE3] ring-4 ring-[#8B5E3C]/15"
                          : "bg-[#E8DCC8] text-[#6E5D50]"
                      }`}
                    >
                      {isDone ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : step.number}
                    </span>
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-bold leading-tight ${
                          isActive ? "text-[#3B3028]" : "text-[#6E5D50]"
                        }`}
                      >
                        {step.shortTitle}
                      </div>
                      <div className="text-[11px] text-[#6E5D50] mt-0.5">
                        {isDone ? "Completed" : step.estimatedTime}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="mt-5 pt-4 border-t border-[#E3D4BC] text-[11px] leading-relaxed text-[#6E5D50]">
            Scroll naturally through each step or click any step above to jump straight to its video.
          </div>
        </aside>

        {/* Sequential Vertical Step Cards */}
        <div className="lg:col-span-9 space-y-8 sm:space-y-10">
          {HOW_TO_APPLY_STEPS.map((step, index) => {
            const isActive = activeStep === step.number;
            const isDone = completedSteps.has(step.number);
            const nextStep = HOW_TO_APPLY_STEPS[index + 1];

            return (
              <section
                key={step.id}
                id={step.id}
                ref={(el) => {
                  sectionRefs.current[step.number] = el;
                }}
                aria-labelledby={`${step.id}-heading`}
                className={`scroll-mt-24 rounded-2xl border transition-all duration-300 bg-[#FFFDF9] p-5 sm:p-7 shadow-sm ${
                  isActive
                    ? "border-[#8B5E3C] ring-2 ring-[#8B5E3C]/10"
                    : "border-[#D9C5A3]"
                }`}
              >
                {/* Step Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl text-base font-extrabold shadow-xs ${
                        isDone
                          ? "bg-[#3F6B4D] text-white"
                          : isActive
                          ? "bg-[#8B5E3C] text-[#F5EFE3]"
                          : "bg-[#F1E8D8] text-[#3B3028] border border-[#D9C5A3]"
                      }`}
                    >
                      {isDone ? <Check className="w-5 h-5" aria-hidden="true" /> : step.number}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#8B5E3C]">
                          Step {step.number} of 3
                        </span>
                        {isActive && (
                          <span className="rounded-full bg-[#8B5E3C]/10 px-2 py-0.5 text-[10px] font-bold text-[#8B5E3C]">
                            Current Step
                          </span>
                        )}
                        {isDone && (
                          <span className="rounded-full bg-[#3F6B4D]/10 px-2 py-0.5 text-[10px] font-bold text-[#3F6B4D]">
                            Done
                          </span>
                        )}
                      </div>
                      <h2
                        id={`${step.id}-heading`}
                        className="text-xl sm:text-2xl font-extrabold text-[#3B3028] tracking-tight"
                      >
                        {step.title}
                      </h2>
                      <p className="text-sm font-medium text-[#6E5D50] mt-0.5">
                        {step.subtitle}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleCompleted(step.number)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      isDone
                        ? "bg-[#3F6B4D]/10 border-[#3F6B4D]/30 text-[#3F6B4D]"
                        : "bg-[#FAF6EE] border-[#D9C5A3] text-[#6E5D50] hover:border-[#8B5E3C] hover:text-[#3B3028]"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isDone ? "Marked Done" : "Mark as Done"}</span>
                  </button>
                </div>

                {/* Video Player */}
                <div className="mb-6">
                  <StepVideoPlayer step={step} onCompleted={() => markCompleted(step.number)} />
                </div>

                {/* Description */}
                <p className="text-sm sm:text-[15px] leading-relaxed text-[#4A3D34] mb-5">
                  {step.description}
                </p>

                {/* Beginner-Friendly Checklist */}
                <div className="rounded-xl bg-[#FAF6EE] border border-[#E3D4BC] p-4 sm:p-5 mb-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#3B3028] mb-3">
                    What you need to do in Step {step.number}
                  </h3>
                  <ul className="space-y-2.5">
                    {step.checklist.map((item) => (
                      <li key={item.label} className="flex items-start gap-2.5 text-sm">
                        <span
                          aria-hidden="true"
                          className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#8B5E3C]/15 text-[#8B5E3C]"
                        >
                          <Check className="w-2.5 h-2.5" strokeWidth={3} />
                        </span>
                        <div className="min-w-0">
                          <span className="font-semibold text-[#3B3028]">{item.label}</span>
                          {item.required === false && (
                            <span className="ml-1.5 text-[11px] font-medium text-[#6E5D50]">
                              (Optional)
                            </span>
                          )}
                          <span className="text-[#6E5D50]"> — {item.detail}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Helpful Tip */}
                <div className="flex items-start gap-2.5 rounded-xl bg-[#F5EFE3]/70 border border-[#D9C5A3] px-4 py-3 text-xs sm:text-sm text-[#4A3D34] mb-6">
                  <Info className="w-4 h-4 shrink-0 text-[#8B5E3C] mt-0.5" aria-hidden="true" />
                  <p>
                    <strong className="font-bold text-[#3B3028]">Tip: </strong>
                    {step.tip}
                  </p>
                </div>

                {/* Action Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E8DCC8]">
                  {nextStep ? (
                    <button
                      type="button"
                      onClick={() => scrollToStep(nextStep.number)}
                      className="inline-flex items-center gap-2 text-sm font-semibold text-[#8B5E3C] hover:text-[#734C30] transition"
                    >
                      <span>Continue to Step {nextStep.number}: {nextStep.shortTitle}</span>
                      <ArrowDown className="w-4 h-4" aria-hidden="true" />
                    </button>
                  ) : (
                    <span className="text-xs font-semibold text-[#3F6B4D] inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      Final step — ready to submit!
                    </span>
                  )}

                  <Link
                    to={step.ctaTo}
                    onClick={onAction}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#8B5E3C] hover:bg-[#734C30] text-[#F5EFE3] px-5 py-2.5 text-sm font-semibold shadow-sm transition"
                  >
                    <span>{step.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
