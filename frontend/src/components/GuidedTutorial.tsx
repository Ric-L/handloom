import React, { useEffect, useRef, useState } from "react";
import type { TutorialStep } from "../data/tutorials";
import {
  HelpCircle,
  X,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Minimize2,
  Maximize2,
  Lightbulb,
} from "lucide-react";

interface GuidedTutorialProps {
  title: string;
  storageKey: string;
  steps: TutorialStep[];
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  activeFormStep?: number;
  minimized?: boolean;
  onMinimizedChange?: (minimized: boolean) => void;
}

export default function GuidedTutorial({
  title,
  storageKey,
  steps,
  isOpen,
  onOpenChange,
  activeFormStep,
  minimized: controlledMinimized,
  onMinimizedChange,
}: GuidedTutorialProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [internalMinimized, setInternalMinimized] = useState(false);
  const [usingFallbackTarget, setUsingFallbackTarget] = useState(false);
  const prevFormStepRef = useRef<number | undefined>(activeFormStep);
  const prevIsOpenRef = useRef<boolean>(isOpen);
  const cardRef = useRef<HTMLDivElement>(null);

  const minimized = controlledMinimized !== undefined ? controlledMinimized : internalMinimized;
  const setMinimized = (next: boolean) => {
    setInternalMinimized(next);
    onMinimizedChange?.(next);
  };

  const safeIdx = Math.min(Math.max(currentIdx, 0), Math.max(steps.length - 1, 0));
  const step = steps[safeIdx];

  const markSeen = () => {
    try {
      localStorage.setItem(storageKey, "1");
    } catch {
      // Ignore storage failures in restricted browser modes
    }
  };

  const handleClose = () => {
    markSeen();
    setMinimized(false);
    onOpenChange(false);
  };

  const handleFinish = () => {
    markSeen();
    setCurrentIdx(0);
    setMinimized(false);
    onOpenChange(false);
  };

  // Sync tutorial step automatically when opening or moving across steps in the multi-step wizard
  useEffect(() => {
    const justOpened = !prevIsOpenRef.current && isOpen;
    const formStepChanged = prevFormStepRef.current !== activeFormStep;
    prevIsOpenRef.current = isOpen;
    prevFormStepRef.current = activeFormStep;

    if (!isOpen || !activeFormStep || (!justOpened && !formStepChanged)) return;
    const matchIdx = steps.findIndex((s) => s.associatedFormStep === activeFormStep);
    if (matchIdx !== -1) {
      setCurrentIdx(matchIdx);
    }
  }, [activeFormStep, isOpen, steps]);

  // Highlight active DOM target & scroll gently into view without blocking form interaction
  useEffect(() => {
    const clearHighlights = () => {
      document
        .querySelectorAll(".tutorial-target-highlight")
        .forEach((el) => el.classList.remove("tutorial-target-highlight"));
    };

    if (!isOpen || !step) {
      clearHighlights();
      setUsingFallbackTarget(false);
      return;
    }

    clearHighlights();

    let targetEl = document.querySelector(`[data-tutorial-target="${step.targetId}"]`) as HTMLElement | null;
    let fellBack = false;
    if (!targetEl && step.fallbackTargetId) {
      targetEl = document.querySelector(
        `[data-tutorial-target="${step.fallbackTargetId}"]`
      ) as HTMLElement | null;
      fellBack = Boolean(targetEl);
    }

    setUsingFallbackTarget(fellBack);

    if (targetEl) {
      targetEl.classList.add("tutorial-target-highlight");
      targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    return clearHighlights;
  }, [isOpen, step, activeFormStep]);

  // Escape minimizes/closes guide without hijacking arrow keys inside form inputs
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  if (!isOpen || !step) return null;

  const isFirst = safeIdx === 0;
  const isLast = safeIdx === steps.length - 1;
  const formStepMismatch =
    Boolean(step.associatedFormStep) &&
    Boolean(activeFormStep) &&
    step.associatedFormStep !== activeFormStep;

  if (minimized) {
    return (
      <div
        role="region"
        aria-label={`${title} minimized`}
        className="fixed bottom-4 right-4 z-40 max-w-[calc(100vw-2rem)]"
      >
        <div className="bg-[#3B3028] text-[#F5EFE3] border border-[#D9C5A3]/40 rounded-full shadow-xl px-4 py-2.5 flex items-center gap-3">
          <HelpCircle className="w-4 h-4 text-[#D9C5A3] shrink-0" />
          <span className="text-xs font-semibold truncate">
            {title}: Step {safeIdx + 1}/{steps.length}
          </span>
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#8B5E3C] hover:bg-[#734C30] text-[#F5EFE3] text-xs font-semibold cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
            <span>Expand</span>
          </button>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Skip tutorial"
            className="p-1 rounded-full hover:bg-[#2A211B] text-[#D9C5A3] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <aside
      ref={cardRef}
      role="region"
      aria-label={`${title} interactive walkthrough`}
      aria-live="polite"
      className="fixed inset-x-2 bottom-2 xl:sticky xl:top-24 xl:inset-x-auto xl:bottom-auto xl:w-full z-40 max-w-full"
    >
      <div className="bg-[#FAF6EE] border-2 border-[#8B5E3C] rounded-2xl shadow-xl xl:shadow-md overflow-hidden flex flex-col max-h-[52vh] xl:max-h-[calc(100vh-7.5rem)]">
        {/* Top Header */}
        <div className="bg-[#3B3028] text-[#F5EFE3] px-4 py-3 flex items-center justify-between gap-2 border-b border-[#D9C5A3]/30 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-full bg-[#8B5E3C] text-[#F5EFE3] flex items-center justify-center shrink-0">
              <HelpCircle className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#D9C5A3] truncate">
                {title} • {step.badge}
              </div>
              <h3 className="font-serif text-base text-[#F5EFE3] leading-tight truncate">
                {step.title}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setMinimized(true)}
              aria-label="Minimize guide"
              title="Minimize guide while typing"
              className="p-1.5 rounded-lg text-[#D9C5A3] hover:text-white hover:bg-[#2A211B] transition cursor-pointer"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Skip guide"
              title="Skip tutorial"
              className="px-2.5 py-1 rounded-lg text-xs font-semibold text-[#D9C5A3] hover:text-white hover:bg-[#2A211B] transition cursor-pointer"
            >
              Skip
            </button>
          </div>
        </div>

        {/* Clickable Progress Dots */}
        <div className="px-4 py-2 bg-[#EFE7D6] border-b border-[#D9C5A3] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Tutorial steps">
            {steps.map((s, idx) => {
              const active = idx === safeIdx;
              const visited = idx < safeIdx;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Go to guide step ${idx + 1}: ${s.title}`}
                  onClick={() => setCurrentIdx(idx)}
                  className={`h-6 min-w-[24px] px-2 rounded-full text-[11px] font-bold transition cursor-pointer ${
                    active
                      ? "bg-[#8B5E3C] text-[#F5EFE3] shadow-2xs"
                      : visited
                      ? "bg-[#5C6B45] text-[#F5EFE3]"
                      : "bg-white text-[#6E5D50] border border-[#D9C5A3] hover:border-[#8B5E3C]"
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
          <span className="text-[11px] font-semibold text-[#6E5D50] shrink-0">
            {safeIdx + 1} / {steps.length}
          </span>
        </div>

        {/* Scrollable Plain-Language Guide Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-sm text-[#3B3028]">
          {formStepMismatch && usingFallbackTarget && (
            <div className="px-3 py-2 rounded-lg bg-[#EDE3D2] border border-[#8B5E3C]/40 text-xs text-[#3B3028] font-medium">
              Previewing <strong>Form Step {step.associatedFormStep}</strong> (you are currently on Step{" "}
              {activeFormStep}). Finish Step {activeFormStep} and tap <strong>Continue</strong> when ready to fill these boxes.
            </div>
          )}

          <p className="leading-relaxed text-[#3B3028] text-[14px]">{step.summary}</p>

          {/* Fields & Validation Rules */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#5C6B45]">
              What to Fill &amp; Rules
            </div>
            <ul className="space-y-2">
              {step.fields.map((field) => (
                <li
                  key={field.name}
                  className="bg-white rounded-xl border border-[#D9C5A3] p-3 space-y-1 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-semibold text-xs sm:text-[13px] text-[#3B3028] flex items-center gap-1.5">
                      <CheckCircle2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          field.required ? "text-[#8B5E3C]" : "text-[#5C6B45]"
                        }`}
                      />
                      {field.name}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                        field.required
                          ? "bg-[#FDF2EE] text-[#8B5E3C] border border-[#8B5E3C]/30"
                          : "bg-[#EEF2E7] text-[#3E492D] border border-[#5C6B45]/25"
                      }`}
                    >
                      {field.required ? "Required *" : "Optional"}
                    </span>
                  </div>
                  <p className="text-xs text-[#6E5D50] leading-relaxed">{field.rule}</p>
                  {field.example && (
                    <div className="text-[11px] text-[#3B3028] bg-[#FAF6EE] border border-[#E9DEC8] rounded-md px-2 py-1 inline-block font-mono">
                      Example: {field.example}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Common Mistakes */}
          {step.commonMistakes.length > 0 && (
            <div className="rounded-xl bg-[#FDF2EE] border border-[#A9442A]/35 p-3.5 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#7A2D1B] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Common Mistakes to Avoid
              </div>
              <ul className="list-disc pl-4 space-y-1 text-xs text-[#632919] leading-relaxed">
                {step.commonMistakes.map((mistake, i) => (
                  <li key={i}>{mistake}</li>
                ))}
              </ul>
            </div>
          )}

          {step.tip && (
            <div className="rounded-xl bg-[#EEF2E7] border border-[#5C6B45]/30 p-3 flex items-start gap-2 text-xs text-[#3E492D]">
              <Lightbulb className="w-4 h-4 text-[#5C6B45] shrink-0 mt-0.5" />
              <span>{step.tip}</span>
            </div>
          )}
        </div>

        {/* Accessible Touch-Friendly Footer Navigation */}
        <div className="px-4 py-3 bg-white border-t border-[#D9C5A3] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCurrentIdx((i) => Math.max(i - 1, 0))}
            disabled={isFirst}
            aria-label="Previous guide step"
            className="min-h-[42px] px-4 py-2 rounded-lg border border-[#D9C5A3] bg-[#FAF6EE] hover:bg-[#EDE3D2] text-[#3B3028] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={handleClose}
            className="text-xs font-semibold text-[#6E5D50] hover:text-[#3B3028] underline px-2 py-2 cursor-pointer"
          >
            Skip guide
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={handleFinish}
              className="min-h-[42px] px-5 py-2 rounded-lg bg-[#5C6B45] hover:bg-[#4A5737] text-[#F5EFE3] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer transition shadow-2xs"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Got It, Done</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCurrentIdx((i) => Math.min(i + 1, steps.length - 1))}
              aria-label="Next guide step"
              className="min-h-[42px] px-5 py-2 rounded-lg bg-[#8B5E3C] hover:bg-[#734C30] text-[#F5EFE3] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer transition shadow-2xs"
            >
              <span>Next</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
