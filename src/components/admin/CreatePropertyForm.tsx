"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";

export interface OrgOption {
  id: string;
  name: string;
}

export function CreatePropertyForm({ orgs }: { orgs: OrgOption[] }) {
  const router = useRouter();
  const [orgId, setOrgId] = useState(orgs[0]?.id ?? "");
  const [name, setName] = useState("");
  const [lessor, setLessor] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    if (!name.trim() || !orgId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/org/properties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId: orgId, name, lessor }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "作成に失敗しました");
      setName("");
      setLessor("");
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
        <Plus size={16} /> 物件を追加
      </div>
      <div className="flex flex-col gap-2">
        {orgs.length > 1 && (
          <select
            value={orgId}
            onChange={(e) => setOrgId(e.target.value)}
            className="rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none"
          >
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        )}
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="物件名（例：グロースハイツ新石切Ⅱ）"
          className="rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none"
        />
        <input
          value={lessor}
          onChange={(e) => setLessor(e.target.value)}
          placeholder="貸主（省略時は物件名）"
          className="rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none"
        />
        <button
          onClick={create}
          disabled={busy || !name.trim()}
          className="focus-ring flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold"
          style={{ background: busy || !name.trim() ? "#B7B2A6" : "var(--ink)", color: "var(--paper)" }}
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
          追加
        </button>
        {error && <p className="text-sm text-hanko">{error}</p>}
      </div>
    </div>
  );
}
