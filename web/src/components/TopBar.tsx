"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Shield, BookOpen, BarChart3, Radio } from "lucide-react";
import type { HealthStatus } from "@/types/api";

interface TopBarProps {
  health?: HealthStatus | null;
  passageCount?: number;
  activeArm?: string;
}

export function TopBar({ health, passageCount, activeArm = "Guarded (2-Gate)" }: TopBarProps) {
  const pathname = usePathname();

  const navLinks = [
    { href: "/", label: "Verification Studio", icon: Shield },
    { href: "/how-to-use", label: "Architecture & Viva Guide", icon: BookOpen },
    { href: "/dashboard", label: "Telemetry & Audit", icon: BarChart3 },
  ];

  const provider = health?.provider ?? "gemini";
  const model = health?.generator_model ?? "gemini-2.5-flash";
  const passages = passageCount ?? health?.passage_count ?? 6;

  return (
    <header className="border-b border-[var(--color-border)] bg-[var(--color-surface-1)] sticky top-0 z-40 px-4 sm:px-6 lg:px-8 py-3.5">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
        {/* Left: Brand Wordmark */}
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2 group">
            <div className="w-8 h-8 rounded-lg bg-[rgba(124,140,255,0.15)] border border-[rgba(124,140,255,0.3)] flex items-center justify-center text-[var(--color-accent)] group-hover:bg-[rgba(124,140,255,0.25)] transition-colors">
              <Shield className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-base tracking-tight text-[var(--color-text)]">
                Confidence-Aware RAG
              </span>
              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[rgba(124,140,255,0.12)] border border-[rgba(124,140,255,0.25)] text-[var(--color-accent)] uppercase">
                Studio
              </span>
            </div>
          </Link>

          {/* Navigation Pills */}
          <nav className="hidden md:flex items-center gap-1 ml-4 pl-4 border-l border-[var(--color-border)]">
            {navLinks.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    active
                      ? "bg-[var(--color-surface-3)] text-white border border-[var(--color-border-strong)]"
                      : "text-[var(--color-text-muted)] hover:text-white hover:bg-[var(--color-surface-2)]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Live Telemetry Status Chips */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--color-surface-2)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-pass)] animate-pulse" />
            <span>
              {provider} · <strong className="text-[var(--color-text)]">{model}</strong>
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--color-surface-2)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
            <span>verifier</span>
            <strong className="text-[var(--color-text)]">nli</strong>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--color-surface-2)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-pass)]" />
            <span>
              <strong className="text-[var(--color-text)]">{passages}</strong> passages
            </span>
          </div>

          <div className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[rgba(124,140,255,0.1)] border border-[rgba(124,140,255,0.25)] text-[var(--color-accent)] font-semibold">
            <Radio className="w-3 h-3 text-[var(--color-accent)]" />
            <span>{activeArm}</span>
          </div>
        </div>
      </div>
    </header>
  );
}
