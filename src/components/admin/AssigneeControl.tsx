"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, UserCog, Check } from "lucide-react";

export interface MemberOption {
  id: string;
  email: string;
}

export function AssigneeControl({
  inspectionId,
  current,
  options,
}: {
  inspectionId: string;
  current: string | null;
  options: MemberOption[];
}) {
  const router = useRouter();
  const [value, setValue] = useState<string>(current ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function change(next: string) {
    setBusy(true);
    setError(null);
    setSaved(false);
    const prev = value;
    setValue(next);
    try {
      const res = await fetch("/api/org/inspections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inspectionId, assigneeId: next || null }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "更新に失敗しました");
      setSaved(true);
      setTimeout(() => setSaved(false), 1600);
      router.refresh();
    } catch (e) {
      setValue(prev);
      setError(e instanceof Error ? e.message : "更新に失敗しました");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <div className="mb-2 flex items-center gap-1.5 text-sm font-bold">
        <UserCog size={16} /> 担当者
        {busy && <Loader2 size={13} className="animate-spin text-ink-soft" />}
        {saved && <span className="inline-flex items-center gap-0.5 text-xs font-normal" style={{ color: "var(--moss)" }}><Check size={12} /> 保存しました</span>}
      </div>
      <select
        value={value}
        disabled={busy}
        onChange={(e) => change(e.target.value)}
        className="w-full rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none"
      >
        <option value="">未割り当て</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.email}
          </option>
        ))}
      </select>
      {error && <p className="mt-2 text-sm text-hanko">{error}</p>}
    </div>
  );
}
