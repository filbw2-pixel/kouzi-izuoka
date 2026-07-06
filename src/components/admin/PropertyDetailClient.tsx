"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";

export function PropertyForm({
  property,
  orgs = [],
  currentOrgId,
}: {
  property: { id: string; name: string; lessor: string | null };
  orgs?: { id: string; name: string }[];
  currentOrgId?: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(property.name);
  const [lessor, setLessor] = useState(property.lessor ?? "");
  const [targetOrg, setTargetOrg] = useState(currentOrgId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch("/api/org/properties", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId: property.id,
          name,
          lessor,
          ...(targetOrg && targetOrg !== currentOrgId ? { organizationId: targetOrg } : {}),
        }),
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
    if (!confirm("この物件を削除しますか？（部屋が残っている場合は削除できません）")) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/org/properties", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ propertyId: property.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "削除に失敗しました");
      router.push("/admin/properties");
    } catch (e) {
      setError(e instanceof Error ? e.message : "削除に失敗しました");
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <div className="mb-2 text-sm font-bold">物件情報</div>
      <div className="flex flex-col gap-2">
        <label className="text-xs font-semibold text-ink-soft">物件名</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none"
        />
        <label className="text-xs font-semibold text-ink-soft">貸主</label>
        <input
          value={lessor}
          onChange={(e) => setLessor(e.target.value)}
          className="rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none"
        />
        {orgs.length > 1 && (
          <>
            <label className="text-xs font-semibold text-ink-soft">所属組織</label>
            <select
              value={targetOrg}
              onChange={(e) => setTargetOrg(e.target.value)}
              className="rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none"
            >
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                  {o.id === currentOrgId ? "（現在）" : ""}
                </option>
              ))}
            </select>
          </>
        )}
        <div className="mt-1 flex items-center gap-2">
          <button
            onClick={save}
            disabled={busy || !name.trim()}
            className="focus-ring flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold"
            style={{ background: busy || !name.trim() ? "#B7B2A6" : "var(--ink)", color: "var(--paper)" }}
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} 保存
          </button>
          {saved && <span className="text-xs" style={{ color: "var(--moss)" }}>保存しました</span>}
          <button
            onClick={remove}
            disabled={busy}
            className="focus-ring ml-auto flex items-center gap-1 rounded-xl px-3 py-2 text-sm font-semibold text-hanko"
          >
            <Trash2 size={15} /> 削除
          </button>
        </div>
        {error && <p className="text-sm text-hanko">{error}</p>}
      </div>
    </div>
  );
}

export function CreateUnitForm({ propertyId }: { propertyId: string }) {
  const router = useRouter();
  const [roomLabel, setRoomLabel] = useState("");
  const [layoutType, setLayoutType] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    if (!roomLabel.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/org/units", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ propertyId, roomLabel, layoutType }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "作成に失敗しました");
      setRoomLabel("");
      setLayoutType("");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "作成に失敗しました");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <div className="mb-2 flex items-center gap-1.5 text-sm font-bold">
        <Plus size={16} /> 部屋を追加
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={roomLabel}
          onChange={(e) => setRoomLabel(e.target.value)}
          placeholder="号室（例：105号室）"
          className="flex-1 rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none"
        />
        <input
          value={layoutType}
          onChange={(e) => setLayoutType(e.target.value)}
          placeholder="タイプ（例：1LDK）"
          className="rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none sm:w-40"
        />
        <button
          onClick={create}
          disabled={busy || !roomLabel.trim()}
          className="focus-ring flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold"
          style={{ background: busy || !roomLabel.trim() ? "#B7B2A6" : "var(--ink)", color: "var(--paper)" }}
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} 追加
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-hanko">{error}</p>}
    </div>
  );
}
