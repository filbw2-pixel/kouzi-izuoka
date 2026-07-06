import { isStatus, type InspectionStatus } from "@/lib/status";

export interface InspectionFilters {
  status: InspectionStatus | null;
  q: string;
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
  mine: boolean;
}

export function parseInspectionFilters(sp: Record<string, string | undefined>): InspectionFilters {
  return {
    status: isStatus(sp.status) ? sp.status : null,
    q: (sp.q ?? "").trim(),
    from: (sp.from ?? "").trim(),
    to: (sp.to ?? "").trim(),
    mine: sp.mine === "1",
  };
}

// Supabase のクエリビルダに検索・期間・担当・ステータスを適用。
// Supabase のビルダ型は非常に深いため、構造的な Chain 型へキャストして深掘りを避ける。
interface Chain {
  eq(column: string, value: unknown): Chain;
  ilike(column: string, pattern: string): Chain;
  gte(column: string, value: string): Chain;
  lte(column: string, value: string): Chain;
}
export function applyInspectionFilters<T>(query: T, f: InspectionFilters, userId: string): T {
  let q = query as unknown as Chain;
  if (f.status) q = q.eq("status", f.status);
  if (f.mine) q = q.eq("assignee_id", userId);
  if (f.q) q = q.ilike("resident_name", `%${f.q}%`);
  if (f.from) q = q.gte("submitted_at", `${f.from}T00:00:00`);
  if (f.to) q = q.lte("submitted_at", `${f.to}T23:59:59.999`);
  return q as unknown as T;
}

// 現在のフィルタを保ったままのクエリ文字列（extra で上書き/追加）
export function filtersToQuery(f: InspectionFilters, extra: Record<string, string | number> = {}): string {
  const p = new URLSearchParams();
  if (f.status) p.set("status", f.status);
  if (f.q) p.set("q", f.q);
  if (f.from) p.set("from", f.from);
  if (f.to) p.set("to", f.to);
  if (f.mine) p.set("mine", "1");
  for (const [k, v] of Object.entries(extra)) {
    if (v === "" ) p.delete(k);
    else p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : "";
}

export function hasAnyFilter(f: InspectionFilters): boolean {
  return !!(f.status || f.q || f.from || f.to || f.mine);
}
