"use client";

import { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { C, MONO } from "@/lib/tokens";

export const inputStyle = {
  background: C.card,
  border: `1px solid ${C.line}`,
  color: C.ink,
} as const;

export function TopBar({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div
      className="sticky top-0 z-10 flex items-center gap-2 px-3 py-3"
      style={{ background: C.paper, borderBottom: `1px solid ${C.line}` }}
    >
      <button
        onClick={onBack}
        className="focus-ring rounded-full p-2"
        aria-label="戻る"
        style={{ background: C.card, border: `1px solid ${C.line}` }}
      >
        <ChevronLeft size={18} />
      </button>
      <h1 className="text-base font-bold">{title}</h1>
    </div>
  );
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="focus-ring flex w-full items-center justify-center gap-1.5 rounded-2xl py-3.5 text-base font-bold transition-opacity"
      style={{
        background: disabled ? "#B7B2A6" : C.ink,
        color: C.paper,
        opacity: disabled ? 0.7 : 1,
      }}
    >
      {children}
    </button>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <div className="text-xs font-bold tracking-wide" style={{ color: C.inkSoft }}>
      {children}
    </div>
  );
}

export function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">
        {label}
        {required && <span style={{ color: C.hanko }}> *</span>}
      </span>
      {children}
    </label>
  );
}

export function ChipLabel({ children }: { children: ReactNode }) {
  return (
    <span className="text-xs font-semibold" style={{ color: C.inkSoft }}>
      {children}
    </span>
  );
}

export function Chip({
  children,
  active,
  onClick,
  tone = "ink",
}: {
  children: ReactNode;
  active?: boolean;
  onClick?: () => void;
  tone?: "ink" | "hanko";
}) {
  const on = tone === "hanko" ? C.hanko : C.ink;
  return (
    <button
      onClick={onClick}
      className="focus-ring rounded-full px-3 py-1.5 text-xs font-semibold transition-colors"
      style={{
        background: active ? on : C.card,
        color: active ? "#fff" : C.ink,
        border: `1px solid ${active ? on : C.line}`,
      }}
    >
      {children}
    </button>
  );
}

type TagTone = "ink" | "hanko" | "moss" | "warn";

export function Tag({ children, tone = "ink" }: { children: ReactNode; tone?: TagTone }) {
  const map: Record<TagTone, { bg: string; fg: string }> = {
    ink: { bg: C.wash, fg: C.ink },
    hanko: { bg: C.hankoTint, fg: C.hankoDeep },
    moss: { bg: C.mossTint, fg: C.moss },
    warn: { bg: "#FBEED0", fg: "#8A6410" },
  };
  const s = map[tone];
  return (
    <span
      className="rounded-md px-1.5 py-0.5 text-xs font-semibold"
      style={{ background: s.bg, color: s.fg }}
    >
      {children}
    </span>
  );
}

export function Kv({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div>
      <div className="text-xs" style={{ color: C.inkSoft }}>
        {k}
      </div>
      <div className="truncate font-semibold" style={{ fontFamily: mono ? MONO : undefined }}>
        {v}
      </div>
    </div>
  );
}

export function Stat({
  n,
  label,
  tone = "ink",
}: {
  n: ReactNode;
  label: string;
  tone?: "ink" | "hanko" | "moss";
}) {
  const fg = tone === "hanko" ? C.hanko : tone === "moss" ? C.moss : C.ink;
  return (
    <div
      className="flex-1 rounded-2xl px-4 py-3 text-center"
      style={{ background: C.card, border: `1px solid ${C.line}` }}
    >
      <div className="text-2xl font-bold" style={{ color: fg, fontFamily: MONO }}>
        {n}
      </div>
      <div className="mt-0.5 text-xs" style={{ color: C.inkSoft }}>
        {label}
      </div>
    </div>
  );
}

export function ProgressBar({ value, max }: { value: number; max: number }) {
  const pct = max ? Math.round((value / max) * 100) : 0;
  return (
    <div
      className="mt-2 h-1.5 w-full overflow-hidden rounded-full"
      style={{ background: C.wash }}
    >
      <div
        className="h-full rounded-full transition-all"
        style={{ width: `${pct}%`, background: value === max ? C.moss : C.ink }}
      />
    </div>
  );
}

export function Legend({
  color,
  border,
  label,
}: {
  color: string;
  border: string;
  label: string;
}) {
  return (
    <span className="flex items-center gap-1.5">
      <span
        className="inline-block h-3 w-3 rounded-sm"
        style={{ background: color, border: `1px solid ${border}` }}
      />
      {label}
    </span>
  );
}
