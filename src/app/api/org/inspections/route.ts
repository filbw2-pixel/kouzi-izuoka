import { NextResponse } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getCaller, orgIdForInspection } from "@/lib/admin/orgAccess";
import { isStatus } from "@/lib/status";
import { notifyAssignment, baseUrlFromRequest } from "@/lib/notify";

export const runtime = "nodejs";

// 共通: ログイン + その提出の組織メンバーであること
async function guard(inspectionId: unknown): Promise<
  | { ok: true; admin: SupabaseClient; user: User; inspectionId: string; orgId: string }
  | { ok: false; res: NextResponse }
> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { ok: false, res: NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY が未設定です" }, { status: 500 }) };
  }
  if (typeof inspectionId !== "string" || !inspectionId) {
    return { ok: false, res: NextResponse.json({ error: "inspectionId が必要です" }, { status: 400 }) };
  }
  const user = await getCaller();
  if (!user) return { ok: false, res: NextResponse.json({ error: "ログインが必要です" }, { status: 401 }) };

  const admin = createSupabaseAdmin();
  const orgId = await orgIdForInspection(admin, inspectionId);
  if (!orgId) return { ok: false, res: NextResponse.json({ error: "提出が見つかりません" }, { status: 404 }) };

  const { data: me } = await admin
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", orgId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!me) return { ok: false, res: NextResponse.json({ error: "この提出を操作する権限がありません" }, { status: 403 }) };

  return { ok: true, admin, user, inspectionId, orgId };
}

// ステータス変更 / 担当者アサイン（履歴も記録）
export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  const g = await guard(body.inspectionId);
  if (!g.ok) return g.res;
  const { admin, user, inspectionId, orgId } = g;

  // ---- 担当者アサイン ----
  if ("assigneeId" in body) {
    const assigneeId = body.assigneeId === null ? null : typeof body.assigneeId === "string" && body.assigneeId ? body.assigneeId : undefined;
    if (assigneeId === undefined) return NextResponse.json({ error: "assigneeId が不正です" }, { status: 400 });

    let assigneeEmail: string | null = null;
    if (assigneeId) {
      const { data: members } = await admin.rpc("org_members_page", { p_org: orgId, p_q: "", p_limit: 1000, p_offset: 0 });
      const target = (members ?? []).find((m: { user_id: string; email: string }) => m.user_id === assigneeId);
      if (!target) return NextResponse.json({ error: "担当者は組織メンバーである必要があります" }, { status: 400 });
      assigneeEmail = target.email;
    }

    const { error } = await admin.from("inspections").update({ assignee_id: assigneeId }).eq("id", inspectionId);
    if (error) return NextResponse.json({ error: `更新に失敗しました: ${error.message}` }, { status: 500 });

    await admin.from("inspection_events").insert({
      inspection_id: inspectionId,
      actor_id: user.id,
      actor_email: user.email ?? null,
      kind: "assign",
      note: assigneeId ? `担当者を ${assigneeEmail} に設定` : "担当者を解除",
    });

    // 担当者本人への通知（割り当て時のみ・非同期・失敗は無視）
    if (assigneeId && assigneeEmail) {
      try {
        const [{ data: orgRow }, { data: insp }] = await Promise.all([
          admin.from("organizations").select("notify_slack_webhook").eq("id", orgId).maybeSingle(),
          admin.from("inspections").select("units(room_label, properties(name))").eq("id", inspectionId).maybeSingle(),
        ]);
        const u = insp ? (Array.isArray(insp.units) ? insp.units[0] : insp.units) : null;
        const p = u ? (Array.isArray(u.properties) ? u.properties[0] : u.properties) : null;
        await notifyAssignment(orgRow?.notify_slack_webhook ?? null, {
          assigneeEmail,
          propertyName: p?.name ?? "物件",
          roomLabel: u?.room_label ?? "",
          inspectionId,
          baseUrl: baseUrlFromRequest(req),
        });
      } catch (e) {
        console.error("assignment notify failed", e);
      }
    }
    return NextResponse.json({ ok: true });
  }

  // ---- ステータス変更 ----
  if (!isStatus(body.status)) return NextResponse.json({ error: "status が不正です" }, { status: 400 });
  const { data: cur } = await admin.from("inspections").select("status").eq("id", inspectionId).maybeSingle();
  const fromStatus = (cur?.status as string | null) ?? null;

  if (fromStatus === body.status) return NextResponse.json({ ok: true }); // 変更なし

  const { error } = await admin
    .from("inspections")
    .update({ status: body.status, status_updated_at: new Date().toISOString() })
    .eq("id", inspectionId);
  if (error) return NextResponse.json({ error: `更新に失敗しました: ${error.message}` }, { status: 500 });

  await admin.from("inspection_events").insert({
    inspection_id: inspectionId,
    actor_id: user.id,
    actor_email: user.email ?? null,
    kind: "status",
    from_status: fromStatus,
    to_status: body.status,
  });

  return NextResponse.json({ ok: true });
}

// 対応メモの追加
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const g = await guard(body.inspectionId);
  if (!g.ok) return g.res;

  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (!note) return NextResponse.json({ error: "メモを入力してください" }, { status: 400 });
  if (note.length > 2000) return NextResponse.json({ error: "メモが長すぎます" }, { status: 400 });

  const { admin, user, inspectionId } = g;
  const { error } = await admin.from("inspection_events").insert({
    inspection_id: inspectionId,
    actor_id: user.id,
    actor_email: user.email ?? null,
    kind: "note",
    note,
  });
  if (error) return NextResponse.json({ error: `追加に失敗しました: ${error.message}` }, { status: 500 });

  return NextResponse.json({ ok: true });
}
