import type { Config } from "tailwindcss";

// パレット・書体はプロトタイプと同じトークンを踏襲。
// 動的な色（部屋の状態など）はインラインstyleで tokens.ts を参照します。
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#F5F2EC",
        card: "#FFFFFF",
        ink: "#22282E",
        "ink-soft": "#657079",
        line: "#E4DED2",
        wash: "#EEE9DE",
        hanko: "#C0392B",
        "hanko-deep": "#9E2B20",
        moss: "#3F6B52",
      },
      fontFamily: {
        sans: ['"Hiragino Kaku Gothic ProN"', '"Hiragino Sans"', '"Noto Sans JP"', "Meiryo", "system-ui", "sans-serif"],
        mono: ['"SFMono-Regular"', "ui-monospace", '"DejaVu Sans Mono"', "monospace"],
      },
      maxWidth: { md: "28rem" },
    },
  },
  plugins: [],
};
export default config;
