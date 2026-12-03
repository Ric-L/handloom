import React from "react";
import { cn } from "../../lib/utils";

export interface PageHeaderProps {
  eyebrow: string;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  badge,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col xl:flex-row xl:items-end justify-between gap-4 pb-5 border-b border-[#D9C5A3]",
        className
      )}
    >
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#5C6B45]">
            {eyebrow}
          </span>
          {badge}
        </div>
        <h1 className="font-serif text-2xl sm:text-3xl text-[#3B3028] tracking-tight leading-tight break-words">
          {title}
        </h1>
        {subtitle && <p className="text-xs sm:text-sm text-[#6E5D50] max-w-3xl break-words">{subtitle}</p>}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 min-w-0 max-w-full xl:justify-end">
          {actions}
        </div>
      )}
    </div>
  );
}
