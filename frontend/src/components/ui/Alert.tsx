import React from "react";
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from "lucide-react";
import { cn } from "../../lib/utils";

export type AlertVariant = "info" | "success" | "warning" | "error";

export interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: React.ReactNode;
  className?: string;
  onDismiss?: () => void;
}

const ALERT_STYLES: Record<AlertVariant, string> = {
  info: "bg-[#FAF6EE] border-[#D9C5A3] text-[#3B3028]",
  success: "bg-[#EEF2E7] border-[#5C6B45]/40 text-[#3E492D]",
  warning: "bg-[#EFE6D5] border-[#BFA67B] text-[#5E3D26]",
  error: "bg-[#FDF2EE] border-[#C97B65]/60 text-[#632919]",
};

const ALERT_ICON_CLASSES: Record<AlertVariant, string> = {
  info: "text-[#8B5E3C]",
  success: "text-[#5C6B45]",
  warning: "text-[#8B5E3C]",
  error: "text-[#A9442A]",
};

const ALERT_ICONS: Record<AlertVariant, React.ComponentType<{ className?: string }>> = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertCircle,
};

export function Alert({ variant = "info", title, children, className, onDismiss }: AlertProps) {
  const Icon = ALERT_ICONS[variant];
  const role = variant === "error" || variant === "warning" ? "alert" : "status";

  return (
    <div
      role={role}
      aria-live={variant === "error" ? "assertive" : "polite"}
      className={cn(
        "p-3.5 sm:p-4 rounded-xl border text-xs sm:text-sm flex items-start gap-3",
        ALERT_STYLES[variant],
        className
      )}
    >
      <Icon className={cn("w-4 h-4 sm:w-5 sm:h-5 shrink-0 mt-0.5", ALERT_ICON_CLASSES[variant])} aria-hidden="true" />
      <div className="flex-1 min-w-0 leading-relaxed">
        {title && <div className="font-bold mb-0.5">{title}</div>}
        <div>{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className="text-xs font-semibold opacity-75 hover:opacity-100 underline shrink-0 cursor-pointer"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}
