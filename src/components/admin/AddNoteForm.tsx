"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessageSquarePlus } from "lucide-react";

export function AddNoteForm({ inspectionId }: { inspectionId: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const n = note.trim();
    if (!n) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/org/inspections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inspectionId, note: n }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "追加に失敗しました");
      setNote("");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "追加に失敗しました");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="対応メモを記録（例：入居者へ連絡、業者手配 など）"
        rows={2}
        className="w-full rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none"
      />
      <div className="mt-2 flex items-center gap-2">
        <button
          onClick={submit}
          disabled={busy || !note.trim()}
          className="focus-ring inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold"
          style={{ background: busy || !note.trim() ? "#B7B2A6" : "var(--ink)", color: "var(--paper)" }}
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <MessageSquarePlus size={15} />} メモを追加
        </button>
        {error && <span className="text-sm text-hanko">{error}</span>}
      </div>
    </div>
  );
}
