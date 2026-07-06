"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Check } from "lucide-react";
import { STATUS_ORDER, STATUS_LABEL, STATUS_STYLE, type InspectionStatus } from "@/lib/status";

export function StatusControl({
  inspectionId,
  current,
}: {
  inspectionId: string;
  current: InspectionStatus;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<InspectionStatus>(current);
  const [busy, setBusy] = useState<InspectionStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function change(next: InspectionStatus) {
    if (next === status) return;
    setBusy(next);
    setError(null);
    setSaved(false);
    const prev = status;
    setStatus(next);
    try {
      const res = await fetch("/api/org/inspections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inspectionId, status: next }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "更新に失敗しました");
      setSaved(true);
      setTimeout(() => setSaved(false), 1600);
      router.refresh();
    } catch (e) {
      setStatus(prev);
      setError(e instanceof Error ? e.message : "更新に失敗しました");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <div className="mb-2 flex items-center gap-2 text-sm font-bold">
        対応ステータス
        {saved && <span className="inline-flex items-center gap-0.5 text-xs font-normal" style={{ color: "var(--moss)" }}><Check size={12} /> 保存しました</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        {STATUS_ORDER.map((s) => {
          const active = s === status;
          const style = STATUS_STYLE[s];
          return (
            <button
              key={s}
              onClick={() => change(s)}
              disabled={busy !== null}
              className="focus-ring inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold"
              style={
                active
                  ? { background: style.bg, color: style.fg, borderColor: style.fg }
                  : { background: "var(--paper)", color: "var(--ink-soft)", borderColor: "var(--line)" }
              }
            >
              {busy === s ? <Loader2 size={13} className="animate-spin" /> : null}
              {STATUS_LABEL[s]}
            </button>
          );
        })}
      </div>
      {error && <p className="mt-2 text-sm text-hanko">{error}</p>}
    </div>
  );
}
