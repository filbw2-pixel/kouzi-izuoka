"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Shield, Trash2, UserPlus, User, Copy, Check } from "lucide-react";

export interface MemberRow {
  userId: string;
  email: string;
  role: string;
}

async function call(method: string, body: unknown) {
  const res = await fetch("/api/org/members", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "操作に失敗しました");
  return json;
}

export function MembersClient({
  orgId,
  isAdmin,
  callerId,
  members: initial,
}: {
  orgId: string;
  isAdmin: boolean;
  callerId: string;
  members: MemberRow[];
}) {
  const router = useRouter();
  const [members, setMembers] = useState<MemberRow[]>(initial);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");
  const [adding, setAdding] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function add() {
    const em = email.trim();
    if (!em) return;
    setAdding(true);
    setError(null);
    setMessage(null);
    setInviteLink(null);
    try {
      const res = await call("POST", { organizationId: orgId, email: em, role });
      setMembers((m) => {
        const others = m.filter((x) => x.email !== em);
        return [{ userId: res.member?.userId ?? em, email: em, role }, ...others];
      });
      setEmail("");
      setRole("member");
      setMessage(res.status === "invited" ? `${em} を招待しました` : `${em} を追加しました`);
      setInviteLink(res.inviteLink ?? null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "追加に失敗しました");
    } finally {
      setAdding(false);
    }
  }

  async function changeRole(m: MemberRow, next: string) {
    setPendingId(m.userId);
    setError(null);
    const prev = members;
    setMembers((list) => list.map((x) => (x.userId === m.userId ? { ...x, role: next } : x)));
    try {
      await call("PATCH", { organizationId: orgId, userId: m.userId, role: next });
    } catch (e) {
      setMembers(prev);
      setError(e instanceof Error ? e.message : "変更に失敗しました");
    } finally {
      setPendingId(null);
    }
  }

  async function remove(m: MemberRow) {
    if (!confirm(`${m.email} を組織から削除しますか？`)) return;
    setPendingId(m.userId);
    setError(null);
    try {
      await call("DELETE", { organizationId: orgId, userId: m.userId });
      setMembers((list) => list.filter((x) => x.userId !== m.userId));
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "削除に失敗しました");
    } finally {
      setPendingId(null);
    }
  }

  async function copyLink() {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* noop */
    }
  }

  return (
    <div>
      {isAdmin && (
        <div className="rounded-2xl border border-line bg-card p-4">
          <div className="mb-2 flex items-center gap-1.5 text-sm font-bold">
            <UserPlus size={16} /> メンバーを追加・招待
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
              placeholder="member@example.com"
              className="flex-1 rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none"
            >
              <option value="member">メンバー</option>
              <option value="admin">管理者</option>
            </select>
            <button
              onClick={add}
              disabled={adding || !email.trim()}
              className="focus-ring flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold"
              style={{ background: adding || !email.trim() ? "#B7B2A6" : "var(--ink)", color: "var(--paper)" }}
            >
              {adding ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />} 追加
            </button>
          </div>
          <p className="mt-2 text-xs text-ink-soft">
            既存ユーザーは即時追加、未登録は招待します。SMTP設定時は招待メールを送信、未設定でも下の招待リンクを共有できます。
          </p>
          {message && <p className="mt-2 text-sm" style={{ color: "var(--moss)" }}>{message}</p>}
          {inviteLink && (
            <div className="mt-2 rounded-xl border border-line bg-paper p-2.5">
              <div className="mb-1 text-[11px] font-semibold text-ink-soft">招待リンク（本人に共有してください）</div>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate text-xs">{inviteLink}</code>
                <button onClick={copyLink} className="focus-ring inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2 py-1 text-xs font-semibold">
                  {copied ? <Check size={13} style={{ color: "var(--moss)" }} /> : <Copy size={13} />}
                  {copied ? "コピー済み" : "コピー"}
                </button>
              </div>
            </div>
          )}
          {error && <p className="mt-2 text-sm text-hanko">{error}</p>}
        </div>
      )}

      {!isAdmin && error && <p className="mb-2 text-sm text-hanko">{error}</p>}

      <div className="mt-4 space-y-2">
        {members.length === 0 && (
          <p className="rounded-xl border border-line bg-card p-4 text-sm text-ink-soft">該当するメンバーがいません。</p>
        )}
        {members.map((m) => {
          const isSelf = m.userId === callerId;
          const pending = pendingId === m.userId;
          const admin = m.role === "admin";
          return (
            <div key={m.userId} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full"
                  style={{ background: admin ? "#F6E4E1" : "var(--wash)", color: admin ? "#9E2B20" : "var(--ink-soft)" }}
                >
                  {admin ? <Shield size={16} /> : <User size={16} />}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">
                    {m.email}
                    {isSelf && <span className="ml-1 text-xs font-normal text-ink-soft">（あなた）</span>}
                  </div>
                  <div className="text-[11px] text-ink-soft">{admin ? "管理者" : "メンバー"}</div>
                </div>
              </div>

              {isAdmin && (
                <div className="flex flex-shrink-0 items-center gap-2">
                  <select
                    value={m.role}
                    disabled={pending}
                    onChange={(e) => changeRole(m, e.target.value)}
                    className="rounded-lg border border-line bg-paper px-2 py-1.5 text-xs font-semibold outline-none"
                  >
                    <option value="member">メンバー</option>
                    <option value="admin">管理者</option>
                  </select>
                  <button onClick={() => remove(m)} disabled={pending} className="focus-ring rounded-lg p-1.5 text-ink-soft" aria-label="削除">
                    {pending ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
