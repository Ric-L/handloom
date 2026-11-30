import React from "react";
import { AlertCircle, Inbox, RotateCcw } from "lucide-react";
import { Button } from "./Button";
import { cn } from "../../lib/utils";

export function LoadingState({
  message = "Loading records...",
  className,
}: {
  message?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("text-center py-14 text-[#6E5D50] space-y-3", className)}
    >
      <div
        className="animate-spin w-8 h-8 border-4 border-[#8B5E3C] border-t-transparent rounded-full mx-auto"
        aria-hidden="true"
      />
      <p className="text-sm font-medium">{message}</p>
    </div>
  );
}

export function SkeletonTableRows({ rows = 5, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} className="animate-pulse">
          {Array.from({ length: cols }).map((__, cIdx) => (
            <td key={cIdx} className="px-5 py-4">
              <div className="h-4 bg-[#EDE3D2] rounded-md w-full max-w-[140px]" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "p-10 text-center bg-[#FAF6EE] rounded-2xl border border-[#D9C5A3] space-y-3",
        className
      )}
    >
      <div
        className="w-11 h-11 rounded-full bg-[#EDE3D2] text-[#8B5E3C] flex items-center justify-center mx-auto border border-[#D9C5A3]"
        aria-hidden="true"
      >
        {icon ?? <Inbox className="w-5 h-5" />}
      </div>
      <div className="space-y-1 max-w-md mx-auto">
        <h3 className="font-serif text-lg sm:text-xl text-[#3B3028]">{title}</h3>
        {description && <p className="text-xs sm:text-sm text-[#6E5D50]">{description}</p>}
      </div>
      {actionLabel && onAction && (
        <div className="pt-1">
          <Button variant="outline" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

export function ErrorState({
  title = "Unable to load data",
  description = "We could not complete this request right now. Please try again in a few moments.",
  onRetry,
  className,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "p-8 text-center bg-[#FDF2EE] border border-[#C97B65]/60 rounded-2xl text-[#632919] space-y-3",
        className
      )}
    >
      <div
        className="w-11 h-11 rounded-full bg-[#F7E5DF] text-[#A9442A] flex items-center justify-center mx-auto border border-[#C97B65]/50"
        aria-hidden="true"
      >
        <AlertCircle className="w-5 h-5" />
      </div>
      <div className="space-y-1 max-w-md mx-auto">
        <h3 className="font-serif text-lg sm:text-xl text-[#3B3028]">{title}</h3>
        <p className="text-xs sm:text-sm">{description}</p>
      </div>
      {onRetry && (
        <div className="pt-1">
          <Button variant="primary" size="sm" onClick={onRetry}>
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Try Again</span>
          </Button>
        </div>
      )}
    </div>
  );
}
