import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServer } from "@/lib/supabase/server";

// セッションから呼び出し元ユーザーを取得
export async function getCaller() {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export async function isOrgAdmin(admin: SupabaseClient, orgId: string, userId: string): Promise<boolean> {
  const { data } = await admin
    .from("organization_members")
    .select("role")
    .eq("organization_id", orgId)
    .eq("user_id", userId)
    .maybeSingle();
  return data?.role === "admin";
}

export async function orgIdForProperty(admin: SupabaseClient, propertyId: string): Promise<string | null> {
  const { data } = await admin
    .from("properties")
    .select("organization_id")
    .eq("id", propertyId)
    .maybeSingle();
  return (data?.organization_id as string | undefined) ?? null;
}

export async function orgIdForUnit(admin: SupabaseClient, unitId: string): Promise<string | null> {
  const { data } = await admin
    .from("units")
    .select("properties(organization_id)")
    .eq("id", unitId)
    .maybeSingle();
  const p = data ? (Array.isArray(data.properties) ? data.properties[0] : data.properties) : null;
  return (p?.organization_id as string | undefined) ?? null;
}

export async function orgIdForInspection(admin: SupabaseClient, inspectionId: string): Promise<string | null> {
  const { data } = await admin
    .from("inspections")
    .select("units(properties(organization_id))")
    .eq("id", inspectionId)
    .maybeSingle();
  const u = data ? (Array.isArray(data.units) ? data.units[0] : data.units) : null;
  const p = u ? (Array.isArray(u.properties) ? u.properties[0] : u.properties) : null;
  return (p?.organization_id as string | undefined) ?? null;
}
