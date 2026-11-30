import React from "react";
import { cn } from "../../lib/utils";

export type CardVariant = "default" | "warm" | "elevated" | "subtle" | "accent";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
}

const CARD_VARIANTS: Record<CardVariant, string> = {
  default: "bg-white border border-[#D9C5A3] rounded-2xl shadow-sm",
  warm: "bg-[#FAF6EE] border border-[#D9C5A3] rounded-2xl shadow-sm",
  elevated: "bg-white border border-[#D9C5A3] rounded-2xl shadow-md",
  subtle: "bg-[#FAF6EE]/70 border border-[#D9C5A3] rounded-xl",
  accent: "bg-[#EEF2E7] border border-[#5C6B45]/35 rounded-2xl",
};

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ variant = "default", className, children, ...props }, ref) => (
    <div ref={ref} className={cn(CARD_VARIANTS[variant], className)} {...props}>
      {children}
    </div>
  )
);

Card.displayName = "Card";
