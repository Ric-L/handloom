import React from "react";
import { cn } from "../../lib/utils";

export type BadgeVariant =
  | "neutral"
  | "primary"
  | "success"
  | "danger"
  | "warning"
  | "dark";

export interface BadgeProps {
  variant?: BadgeVariant;
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  neutral: "bg-[#FAF6EE] text-[#3B3028] border border-[#D9C5A3]",
  primary: "bg-[#F3EAE2] text-[#8B5E3C] border border-[#D9C5A3]",
  success: "bg-[#EEF2E7] text-[#3E492D] border border-[#5C6B45]/35",
  danger: "bg-[#FDF2EE] text-[#7A3526] border border-[#C97B65]/55",
  warning: "bg-[#EFE6D5] text-[#734C30] border border-[#BFA67B]",
  dark: "bg-[#3B3028] text-[#F5EFE3] border border-[#2A211B]",
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  neutral: "bg-[#6E5D50]",
  primary: "bg-[#8B5E3C]",
  success: "bg-[#5C6B45]",
  danger: "bg-[#A9442A]",
  warning: "bg-[#8B5E3C]",
  dark: "bg-[#D9C5A3]",
};

export function Badge({ variant = "neutral", dot = false, children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide whitespace-nowrap",
        BADGE_CLASSES[variant],
        className
      )}
    >
      {dot && <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", DOT_CLASSES[variant])} aria-hidden="true" />}
      {children}
    </span>
  );
}
