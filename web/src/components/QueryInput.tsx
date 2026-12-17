"use client";

import { useRef, useEffect, useState } from "react";
import { Search, Loader2 } from "lucide-react";

interface QueryInputProps {
  value: string;
  onChange: (val: string) => void;
  onSubmit: (question: string) => void;
  isLoading?: boolean;
}

export function QueryInput({ value, onChange, onSubmit, isLoading }: QueryInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isFocused, setIsFocused] = useState(false);

  // Global '/' keyboard shortcut to focus query input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !["INPUT", "TEXTAREA"].includes((e.target as HTMLElement).tagName)
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (value.trim() && !isLoading) {
      onSubmit(value.trim());
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <div
        className={`flex items-center gap-2 w-full pl-4 pr-2 py-1.5 rounded-2xl bg-[var(--color-surface-2)] border transition-all ${
          isFocused
            ? "border-[var(--color-accent)] shadow-[0_0_0_3px_rgba(124,140,255,0.2)]"
            : "border-[var(--color-border)] hover:border-[var(--color-border-strong)]"
        }`}
      >
        <div className="text-[var(--color-text-faint)] shrink-0">
          <Search className="w-4 h-4" />
        </div>

        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          placeholder="Ask a question against indexed documents... (press / to focus)"
          disabled={isLoading}
          className="flex-1 min-w-0 py-2.5 px-2 bg-transparent text-sm text-[var(--color-text)] placeholder-[var(--color-text-faint)] focus:outline-none disabled:opacity-50"
        />

        <div className="flex items-center gap-2 shrink-0">
          {!isFocused && !value && (
            <kbd className="hidden sm:inline-block px-2 py-0.5 text-[10px] font-mono font-medium text-[var(--color-text-faint)] bg-[var(--color-surface-3)] border border-[var(--color-border)] rounded shadow-sm">
              /
            </kbd>
          )}

          <button
            type="submit"
            disabled={!value.trim() || isLoading}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[var(--color-accent)] text-[#0B0D12] hover:bg-[#929fff] disabled:opacity-40 disabled:hover:bg-[var(--color-accent)] disabled:cursor-not-allowed transition-all shadow-[0_1px_8px_rgba(124,140,255,0.2)] cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Verifying...</span>
              </>
            ) : (
              <span>Verify & Ask</span>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
