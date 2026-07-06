// 部屋・チェック項目の定義。geo は間取り図SVG（viewBox 300x412）上の [x, y, w, h]。
// 実データは units.layout_config(jsonb) に持ち、未設定のユニットは下の DEFAULT_LAYOUT に
// フォールバックする。resolveLayout() でjsonbを安全に検証して LayoutConfig に変換する。
export interface AreaConfig {
  id: string;
  name: string;
  sub: string;
  geo: [number, number, number, number];
  points: string[];
  rot?: number; // 回転角（度、中心まわり）。未指定=0
}

export interface LayoutConfig {
  areas: AreaConfig[];
  symptoms: string[];
}

export const DEFAULT_AREAS: AreaConfig[] = [
  { id: "yoshitsu", name: "洋室", sub: "4.8畳", geo: [150, 18, 132, 116],
    points: ["フローリング", "壁紙", "天井", "窓・サッシ", "クローゼット", "建具・ドア", "照明", "その他"] },
  { id: "bath", name: "浴室", sub: "", geo: [18, 18, 86, 74],
    points: ["浴槽", "壁・床", "水栓・シャワー", "鏡", "換気", "その他"] },
  { id: "washroom", name: "洗面・脱衣所", sub: "UT", geo: [18, 96, 86, 66],
    points: ["洗面台", "床", "壁", "洗濯機置場", "収納", "その他"] },
  { id: "toilet", name: "トイレ", sub: "", geo: [18, 166, 70, 58],
    points: ["便器", "床", "壁", "タンク・水栓", "その他"] },
  { id: "ldk", name: "LDK", sub: "11.8畳", geo: [112, 140, 170, 150],
    points: ["フローリング", "壁紙", "天井", "窓・サッシ", "キッチン設備", "エアコン", "建具・ドア", "照明", "その他"] },
  { id: "genkan", name: "玄関", sub: "", geo: [112, 296, 78, 58],
    points: ["床・土間", "壁", "ドア・鍵", "収納", "照明", "その他"] },
  { id: "balcony", name: "バルコニー", sub: "", geo: [112, 358, 170, 36],
    points: ["床", "手すり", "排水", "その他"] },
];

export const DEFAULT_SYMPTOMS = ["キズ", "汚れ", "へこみ", "破損", "変色", "動作不良", "その他"];

export const DEFAULT_LAYOUT: LayoutConfig = { areas: DEFAULT_AREAS, symptoms: DEFAULT_SYMPTOMS };

function isValidArea(a: unknown): a is AreaConfig {
  if (!a || typeof a !== "object") return false;
  const o = a as Record<string, unknown>;
  return (
    typeof o.id === "string" &&
    typeof o.name === "string" &&
    Array.isArray(o.geo) &&
    (o.geo as unknown[]).length === 4 &&
    (o.geo as unknown[]).every((n) => typeof n === "number") &&
    Array.isArray(o.points) &&
    (o.points as unknown[]).every((p) => typeof p === "string") &&
    (o.rot === undefined || typeof o.rot === "number")
  );
}

// units.layout_config(jsonb) を安全に LayoutConfig へ。無効な場合はデフォルトへフォールバック。
export function resolveLayout(raw: unknown): LayoutConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_LAYOUT;
  const obj = raw as Record<string, unknown>;
  const areas = Array.isArray(obj.areas)
    ? (obj.areas.filter(isValidArea) as AreaConfig[]).map((a) => ({ ...a, sub: a.sub ?? "", rot: typeof a.rot === "number" ? a.rot : 0 }))
    : [];
  const symptoms = Array.isArray(obj.symptoms)
    ? obj.symptoms.filter((s): s is string => typeof s === "string")
    : [];
  return {
    areas: areas.length ? areas : DEFAULT_AREAS,
    symptoms: symptoms.length ? symptoms : DEFAULT_SYMPTOMS,
  };
}

// 編集UI・API用の厳密バリデータ（エラーメッセージ付き）。保存前の検証に使う。
export function validateLayout(
  raw: unknown,
): { ok: true; layout: LayoutConfig } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "レイアウトはオブジェクトである必要があります" };
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.areas) || obj.areas.length === 0) {
    return { ok: false, error: "areas は1つ以上必要です" };
  }
  const ids = new Set<string>();
  for (let i = 0; i < obj.areas.length; i++) {
    const a = obj.areas[i];
    if (!isValidArea(a)) {
      return { ok: false, error: `areas[${i}] の形式が不正です（id, name, geo:[数値4つ], points:[文字列] が必要）` };
    }
    const id = (a as AreaConfig).id;
    if (ids.has(id)) return { ok: false, error: `id が重複しています: "${id}"` };
    ids.add(id);
  }
  const symptoms =
    Array.isArray(obj.symptoms) && obj.symptoms.length && obj.symptoms.every((s) => typeof s === "string")
      ? (obj.symptoms as string[])
      : DEFAULT_SYMPTOMS;
  const areas = (obj.areas as AreaConfig[]).map((a) => ({ ...a, sub: a.sub ?? "", rot: typeof a.rot === "number" ? a.rot : 0 }));
  return { ok: true, layout: { areas, symptoms } };
}

export const uid = () => Math.random().toString(36).slice(2, 9);

export function todayStr(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
