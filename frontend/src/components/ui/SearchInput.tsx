import React, { useId } from "react";
import { Search, X } from "lucide-react";
import { cn } from "../../lib/utils";

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  icon?: React.ReactNode;
  className?: string;
  inputClassName?: string;
  id?: string;
}

export function SearchInput({
  value,
  onChange,
  label,
  placeholder = "Search...",
  icon,
  className,
  inputClassName,
  id,
}: SearchInputProps) {
  const generatedId = useId();
  const inputId = id || generatedId;

  return (
    <div className={cn("relative", className)}>
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <span
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8D7B6D] flex items-center"
        aria-hidden="true"
      >
        {icon ?? <Search className="w-4 h-4" />}
      </span>
      <input
        id={inputId}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn(
          "w-full pl-9 pr-8 py-2 text-xs sm:text-sm border border-[#D9C5A3] rounded-lg bg-[#FAF6EE] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25 focus:border-[#8B5E3C] text-[#3B3028] placeholder-[#8D7B6D] transition",
          inputClassName
        )}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={`Clear ${label}`}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#8D7B6D] hover:text-[#3B3028] hover:bg-[#EDE3D2] transition cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
