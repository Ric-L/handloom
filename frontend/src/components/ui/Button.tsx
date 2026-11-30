import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../../lib/utils";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "accent"
  | "outline"
  | "ghost"
  | "danger"
  | "danger-outline";

export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[#8B5E3C] hover:bg-[#734C30] text-[#F5EFE3] border border-[#734C30] shadow-sm",
  secondary:
    "bg-[#3B3028] hover:bg-[#2A211B] text-[#F5EFE3] border border-[#2A211B] shadow-sm",
  accent:
    "bg-[#5C6B45] hover:bg-[#4A5737] text-[#F5EFE3] border border-[#4A5737] shadow-sm",
  outline:
    "bg-white hover:bg-[#EDE3D2] text-[#3B3028] border border-[#D9C5A3] shadow-sm",
  ghost:
    "bg-[#FAF6EE] hover:bg-[#EDE3D2] text-[#3B3028] border border-[#D9C5A3]",
  danger:
    "bg-[#A9442A] hover:bg-[#8B341E] text-[#F5EFE3] border border-[#8B341E] shadow-sm",
  "danger-outline":
    "bg-[#FDF2EE] hover:bg-[#F7E5DF] text-[#7A3526] border border-[#C97B65]/60",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "px-3 py-1.5 text-xs rounded-lg gap-1.5 min-h-[34px]",
  md: "px-4 py-2.5 text-xs sm:text-sm rounded-lg gap-2 min-h-[40px]",
  lg: "px-6 py-3 text-sm rounded-lg gap-2 min-h-[44px]",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      type = "button",
      className,
      children,
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={cn(
          "inline-flex items-center justify-center font-semibold transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C]/50 focus-visible:ring-offset-1",
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          className
        )}
        {...props}
      >
        {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
