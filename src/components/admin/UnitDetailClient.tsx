"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save, Trash2 } from "lucide-react";

export function UnitForm({
  unit,
  propertyId,
  inspectionCount,
}: {
  unit: { id: string; room_label: string; layout_type: string | null };
  propertyId: string;
  inspectionCount: number;
}) {
  const router = useRouter();
  const [roomLabel, setRoomLabel] = useState(unit.room_label);
  const [layoutType, setLayoutType] = useState(unit.layout_type ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch("/api/org/units", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unitId: unit.id, roomLabel, layoutType }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "更新に失敗しました");
      setSaved(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "更新に失敗しました");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm("この部屋を削除しますか？")) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/org/units", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unitId: unit.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "削除に失敗しました");
      router.push(`/admin/properties/${propertyId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "削除に失敗しました");
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <div className="mb-2 text-sm font-bold">部屋情報</div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="flex-1">
          <label className="text-xs font-semibold text-ink-soft">号室</label>
          <input
            value={roomLabel}
            onChange={(e) => setRoomLabel(e.target.value)}
            className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none"
          />
        </div>
        <div className="sm:w-40">
          <label className="text-xs font-semibold text-ink-soft">タイプ</label>
          <input
            value={layoutType}
            onChange={(e) => setLayoutType(e.target.value)}
            className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none"
          />
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button
          onClick={save}
          disabled={busy || !roomLabel.trim()}
          className="focus-ring flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold"
          style={{ background: busy || !roomLabel.trim() ? "#B7B2A6" : "var(--ink)", color: "var(--paper)" }}
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} 保存
        </button>
        {saved && <span className="text-xs" style={{ color: "var(--moss)" }}>保存しました</span>}
        <button
          onClick={remove}
          disabled={busy || inspectionCount > 0}
          title={inspectionCount > 0 ? "提出済みの記録があるため削除できません" : undefined}
          className="focus-ring ml-auto flex items-center gap-1 rounded-xl px-3 py-2 text-sm font-semibold text-hanko disabled:opacity-40"
        >
          <Trash2 size={15} /> 削除
        </button>
      </div>
      {inspectionCount > 0 && (
        <p className="mt-2 text-xs text-ink-soft">提出が {inspectionCount} 件あるため、この部屋は削除できません。</p>
      )}
      {error && <p className="mt-2 text-sm text-hanko">{error}</p>}
    </div>
  );
}
