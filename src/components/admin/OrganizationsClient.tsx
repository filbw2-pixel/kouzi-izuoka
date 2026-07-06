"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Plus, Save, Trash2, Users, Building2, Bell } from "lucide-react";

export interface Org {
  id: string;
  name: string;
  role: string;
  property_count: number;
  member_count: number;
  notify_slack_webhook?: string | null;
  notify_email?: string | null;
}

async function call(method: string, body: unknown) {
  const res = await fetch("/api/org/organizations", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "操作に失敗しました");
  return json;
}

export function OrganizationsClient({ initialOrgs }: { initialOrgs: Org[] }) {
  const [orgs, setOrgs] = useState<Org[]>(initialOrgs);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await call("POST", { name });
      setOrgs((o) => [...o, res.organization as Org]);
      setName("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "作成に失敗しました");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="rounded-2xl border border-line bg-card p-4">
        <div className="mb-2 flex items-center gap-1.5 text-sm font-bold">
          <Plus size={16} /> 組織（管理会社）を作成
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && create()}
            placeholder="組織名（例：株式会社〇〇）"
            className="flex-1 rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none"
          />
          <button
            onClick={create}
            disabled={busy || !name.trim()}
            className="focus-ring flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold"
            style={{ background: busy || !name.trim() ? "#B7B2A6" : "var(--ink)", color: "var(--paper)" }}
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} 作成
          </button>
        </div>
        <p className="mt-2 text-xs text-ink-soft">作成すると、あなたがその組織の管理者（admin）になります。</p>
        {error && <p className="mt-2 text-sm text-hanko">{error}</p>}
      </div>

      <div className="mt-4 space-y-2">
        {orgs.map((o) => (
          <OrgRow
            key={o.id}
            org={o}
            onRenamed={(nm) => setOrgs((list) => list.map((x) => (x.id === o.id ? { ...x, name: nm } : x)))}
            onDeleted={() => setOrgs((list) => list.filter((x) => x.id !== o.id))}
          />
        ))}
      </div>
    </div>
  );
}

function OrgRow({ org, onRenamed, onDeleted }: { org: Org; onRenamed: (n: string) => void; onDeleted: () => void }) {
  const isAdmin = org.role === "admin";
  const [name, setName] = useState(org.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!name.trim() || name === org.name) return;
    setBusy(true);
    setError(null);
    try {
      await call("PATCH", { organizationId: org.id, name });
      onRenamed(name.trim());
    } catch (e) {
      setError(e instanceof Error ? e.message : "更新に失敗しました");
      setName(org.name);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`組織「${org.name}」を削除しますか？（物件が残っている場合は削除できません）`)) return;
    setBusy(true);
    setError(null);
    try {
      await call("DELETE", { organizationId: org.id });
      onDeleted();
    } catch (e) {
      setError(e instanceof Error ? e.message : "削除に失敗しました");
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-line bg-card p-3">
      <div className="flex items-center gap-2">
        {isAdmin ? (
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-sm font-semibold outline-none"
          />
        ) : (
          <span className="flex-1 truncate text-sm font-semibold">{org.name}</span>
        )}
        {isAdmin && name !== org.name && (
          <button
            onClick={save}
            disabled={busy}
            className="focus-ring inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold"
            style={{ background: "var(--ink)", color: "var(--paper)" }}
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} 保存
          </button>
        )}
        {!isAdmin && <span className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-ink-soft" style={{ background: "var(--wash)" }}>メンバー</span>}
      </div>

      <div className="mt-2 flex items-center gap-3 text-xs text-ink-soft">
        <span className="inline-flex items-center gap-1"><Building2 size={12} /> 物件 {org.property_count}</span>
        <Link href={`/admin/members?org=${org.id}`} className="focus-ring inline-flex items-center gap-1 font-semibold text-hanko">
          <Users size={12} /> メンバー {org.member_count}
        </Link>
        {isAdmin && (
          <button
            onClick={remove}
            disabled={busy || org.property_count > 0}
            title={org.property_count > 0 ? "物件が残っているため削除できません" : undefined}
            className="focus-ring ml-auto inline-flex items-center gap-1 font-semibold text-hanko disabled:opacity-40"
          >
            <Trash2 size={12} /> 削除
          </button>
        )}
      </div>
      {isAdmin && <NotifySettings org={org} />}
      {error && <p className="mt-2 text-sm text-hanko">{error}</p>}
    </div>
  );
}

function NotifySettings({ org }: { org: Org }) {
  const [slack, setSlack] = useState(org.notify_slack_webhook ?? "");
  const [email, setEmail] = useState(org.notify_email ?? "");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      await call("PATCH", { organizationId: org.id, notifySlackWebhook: slack, notifyEmail: email });
      setMsg("保存しました");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "保存に失敗しました");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setTesting(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch("/api/org/notify/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId: org.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "テスト送信に失敗しました");
      const parts: string[] = [];
      if (json.result?.slack) parts.push("Slack: 送信");
      if (json.result?.email) parts.push("メール: 送信");
      setMsg(parts.length ? `テスト送信しました（${parts.join("・")}）` : json.note || "送信先の応答がありませんでした");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "テスト送信に失敗しました");
    } finally {
      setTesting(false);
    }
  }

  return (
    <details className="mt-3">
      <summary className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-ink-soft">
        <Bell size={12} /> 通知設定
      </summary>
      <div className="mt-2 space-y-2">
        <div>
          <label className="text-[11px] font-semibold text-ink-soft">Slack互換 Webhook URL</label>
          <input
            value={slack}
            onChange={(e) => setSlack(e.target.value)}
            placeholder="https://hooks.slack.com/services/..."
            className="mt-1 w-full rounded-lg border border-line bg-paper px-2.5 py-1.5 text-sm outline-none"
          />
        </div>
        <div>
          <label className="text-[11px] font-semibold text-ink-soft">通知先メール</label>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ops@example.com"
            className="mt-1 w-full rounded-lg border border-line bg-paper px-2.5 py-1.5 text-sm outline-none"
          />
          <p className="mt-1 text-[10px] text-ink-soft">メール送信には環境変数 RESEND_API_KEY / NOTIFY_EMAIL_FROM が必要です。</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={save}
            disabled={busy}
            className="focus-ring inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold"
            style={{ background: busy ? "#B7B2A6" : "var(--ink)", color: "var(--paper)" }}
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} 保存
          </button>
          <button
            onClick={test}
            disabled={testing}
            className="focus-ring inline-flex items-center gap-1 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold"
          >
            {testing ? <Loader2 size={13} className="animate-spin" /> : <Bell size={13} />} テスト送信
          </button>
        </div>
        {msg && <p className="text-xs" style={{ color: "var(--moss)" }}>{msg}</p>}
        {err && <p className="text-sm text-hanko">{err}</p>}
      </div>
    </details>
  );
}
