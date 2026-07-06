// プロトタイプと同一のデザイントークン。
// 動的な色（部屋の状態など）はTailwindのpurge対象になり得るため、
// インラインstyleでこの定数を参照します。globals.css の :root と値を揃えています。
export const C = {
  paper: "#F5F2EC",
  card: "#FFFFFF",
  ink: "#22282E",
  inkSoft: "#657079",
  line: "#E4DED2",
  wash: "#EEE9DE",
  hanko: "#C0392B",
  hankoDeep: "#9E2B20",
  moss: "#3F6B52",
  mossTint: "#E7EFE9",
  hankoTint: "#F6E4E1",
} as const;

export const MONO =
  '"SFMono-Regular",ui-monospace,"DejaVu Sans Mono",monospace';
