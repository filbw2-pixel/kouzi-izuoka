"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Loader2, Link2, Copy, Check, Ban, Plus, QrCode } from "lucide-react";

export interface LinkRow {
  id: string;
  token: string;
  unit_id: string;
  expires_at: string | null;
  use_count: number;
  last_used_at: string | null;
  max_uses: number | null;
}
export interface UnitWithLinks {
  id: string;
  room_label: string;
  layout_type: string | null;
  property_name: string;
  links: LinkRow[];
}

function buildUrl(unitId: string, token: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/inspect/${unitId}?token=${token}`;
}

function statusText(link: LinkRow): { label: string; used: boolean } {
  if (link.max_uses === 1) {
    const used = link.use_count > 0;
    return { label: used ? "1回のみ・使用済み（無効）" : "1回のみ・未使用", used };
  }
  return {
    label: link.use_count > 0 ? `${link.use_count}回提出` : "未提出",
    used: false,
  };
}

export function LinksManager({ units }: { units: UnitWithLinks[] }) {
  return (
    <div className="space-y-3">
      {units.length === 0 && (
        <p className="rounded-xl border border-line bg-card p-4 text-sm text-ink-soft">
          管理できる部屋がありません。物件・部屋の登録と組織への割り当てを確認してください。
        </p>
      )}
      {units.map((u) => (
        <UnitCard key={u.id} unit={u} />
      ))}
    </div>
  );
}

function UnitCard({ unit }: { unit: UnitWithLinks }) {
  const [links, setLinks] = useState<LinkRow[]>(unit.links);
  const [days, setDays] = useState("0");
  const [singleUse, setSingleUse] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qrId, setQrId] = useState<string | null>(null);

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/org/links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unitId: unit.id, expiresInDays: Number(days), singleUse }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "発行に失敗しました");
      const link = json.link as LinkRow;
      setLinks((l) => [link, ...l]);
      setQrId(link.id); // 発行後すぐQRを表示
    } catch (e) {
      setError(e instanceof Error ? e.message : "発行に失敗しました");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    if (!confirm("このリンクを失効させますか？（開いている入居者は送信できなくなります）")) return;
    setError(null);
    try {
      const res = await fetch("/api/org/links", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "失効に失敗しました");
      setLinks((l) => l.filter((x) => x.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "失効に失敗しました");
    }
  }

  async function copy(link: LinkRow) {
    try {
      await navigator.clipboard.writeText(buildUrl(unit.id, link.token));
      setCopiedId(link.id);
      setTimeout(() => setCopiedId((c) => (c === link.id ? null : c)), 1600);
    } catch {
      setError("コピーに失敗しました。手動で選択してください。");
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <div className="mb-3 flex items-baseline gap-2">
        <span className="font-bold">{unit.room_label}</span>
        {unit.layout_type && <span className="text-xs text-ink-soft">{unit.layout_type}</span>}
        <span className="ml-auto text-xs text-ink-soft">{unit.property_name}</span>
      </div>

      {/* 発行 */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <span className="text-xs font-semibold text-ink-soft">有効期限</span>
        <select
          value={days}
          onChange={(e) => setDays(e.target.value)}
          className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none"
        >
          <option value="0">無期限</option>
          <option value="7">7日</option>
          <option value="14">14日</option>
          <option value="30">30日</option>
        </select>
        <label className="inline-flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={singleUse} onChange={(e) => setSingleUse(e.target.checked)} />
          1回のみ有効
        </label>
        <button
          onClick={generate}
          disabled={busy}
          className="focus-ring flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold sm:ml-auto"
          style={{ background: busy ? "#B7B2A6" : "var(--ink)", color: "var(--paper)" }}
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
          入居者リンクを発行
        </button>
      </div>

      {error && <p className="mt-2 text-sm text-hanko">{error}</p>}

      {/* 有効なリンク */}
      <div className="mt-3 space-y-2">
        {links.length === 0 ? (
          <p className="text-xs text-ink-soft">有効なリンクはありません。発行して入居者に共有してください。</p>
        ) : (
          links.map((link) => {
            const st = statusText(link);
            const showQr = qrId === link.id;
            return (
              <div key={link.id} className="rounded-xl px-3 py-2.5" style={{ background: "var(--paper)", border: "1px solid var(--line)" }}>
                <div className="flex items-center gap-2">
                  <Link2 size={14} className="flex-shrink-0 text-ink-soft" />
                  <code className="min-w-0 flex-1 truncate text-xs" style={{ color: "var(--ink-soft)" }}>
                    /inspect/…?token={link.token.slice(0, 10)}…
                  </code>
                  <button
                    onClick={() => setQrId((c) => (c === link.id ? null : link.id))}
                    className="focus-ring inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2 py-1 text-xs font-semibold"
                    aria-pressed={showQr}
                  >
                    <QrCode size={13} /> QR
                  </button>
                  <button
                    onClick={() => copy(link)}
                    className="focus-ring inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2 py-1 text-xs font-semibold"
                  >
                    {copiedId === link.id ? <Check size={13} style={{ color: "var(--moss)" }} /> : <Copy size={13} />}
                    {copiedId === link.id ? "コピー済み" : "コピー"}
                  </button>
                  <button
                    onClick={() => revoke(link.id)}
                    className="focus-ring inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-hanko"
                  >
                    <Ban size={13} /> 失効
                  </button>
                </div>

                <div className="mt-1 pl-6 text-[11px] text-ink-soft">
                  {link.expires_at ? `期限 ${new Date(link.expires_at).toLocaleDateString("ja-JP")}` : "無期限"}
                  {" ・ "}
                  <span style={st.used ? { color: "var(--hanko)", fontWeight: 600 } : undefined}>{st.label}</span>
                  {link.last_used_at ? `（最終 ${new Date(link.last_used_at).toLocaleDateString("ja-JP")}）` : ""}
                </div>

                {showQr && (
                  <div className="mt-2 flex flex-col items-center gap-2 rounded-lg border border-line bg-card p-3">
                    <div style={{ background: "#fff", padding: 8, borderRadius: 8 }}>
                      <QRCodeSVG value={buildUrl(unit.id, link.token)} size={168} level="M" />
                    </div>
                    <p className="text-center text-[11px] text-ink-soft">
                      入居者にこのQRを読み取ってもらうと、そのままチェックを開始できます。
                    </p>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
