import React, { useEffect, useId } from "react";
import { X } from "lucide-react";
import { cn } from "../../lib/utils";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  eyebrow?: React.ReactNode;
  headerIcon?: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl" | "2xl" | "3xl" | "4xl";
  ariaLabel?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  zIndexClass?: string;
  bodyClassName?: string;
}

const SIZE_MAP: Record<NonNullable<ModalProps["size"]>, string> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
  "3xl": "max-w-3xl",
  "4xl": "max-w-4xl",
};

export function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  eyebrow,
  headerIcon,
  size = "lg",
  ariaLabel,
  children,
  footer,
  zIndexClass = "z-50",
  bodyClassName,
}: ModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      aria-label={!title ? ariaLabel : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={cn(
        "fixed inset-0 flex items-center justify-center p-3 sm:p-4 bg-[#2A211B]/75 backdrop-blur-sm overflow-y-auto",
        zIndexClass
      )}
    >
      <div
        className={cn(
          "bg-white rounded-2xl border border-[#D9C5A3] shadow-2xl w-full overflow-hidden flex flex-col max-h-[92vh] my-auto animate-modal-in",
          SIZE_MAP[size]
        )}
      >
        {title && (
          <div className="px-4 sm:px-6 py-4 bg-[#2A211B] text-[#F5EFE3] flex items-start justify-between gap-3 sm:gap-4 border-b border-[#3B3028] shrink-0">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              {headerIcon && (
                <div className="w-10 h-10 rounded-xl bg-[#3B3028] border border-[#D9C5A3]/30 text-[#D9C5A3] flex items-center justify-center shrink-0">
                  {headerIcon}
                </div>
              )}
              <div className="min-w-0 flex-1">
                {eyebrow && (
                  <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#D9C5A3] mb-0.5 break-words">
                    {eyebrow}
                  </div>
                )}
                <h2
                  id={titleId}
                  className="font-serif text-lg sm:text-xl font-bold text-[#F5EFE3] leading-snug break-words"
                >
                  {title}
                </h2>
                {subtitle && <p className="text-xs text-[#D9C5A3]/85 mt-0.5 break-words">{subtitle}</p>}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="p-2 rounded-lg text-[#D9C5A3] hover:text-[#F5EFE3] hover:bg-[#3B3028] transition shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className={cn("overflow-y-auto flex-1 min-w-0", bodyClassName)}>{children}</div>

        {footer && (
          <div className="px-4 sm:px-6 py-4 bg-[#FAF6EE] border-t border-[#D9C5A3] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
