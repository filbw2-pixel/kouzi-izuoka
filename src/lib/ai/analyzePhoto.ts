import { DEFAULT_SYMPTOMS } from "@/lib/areas";
import type { Confidence, PhotoAnalysis } from "./types";

export interface AnalyzeInput {
  base64: string;
  mimeType: string;
  areaName: string;
  points: string[];
  symptoms?: string[];
}

type Provider = "gemini" | "anthropic" | "mock";

function resolveProvider(): Provider {
  const explicit = process.env.AI_PROVIDER?.toLowerCase();
  if (explicit === "gemini" || explicit === "anthropic" || explicit === "mock") {
    return explicit;
  }
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  return "mock";
}

function symptomsOf(input: AnalyzeInput): string[] {
  return input.symptoms && input.symptoms.length ? input.symptoms : DEFAULT_SYMPTOMS;
}

function buildPrompt(areaName: string, points: string[], symptoms: string[]): string {
  return [
    "あなたは賃貸物件の「入居時チェック」を手伝うアシスタントです。",
    `この写真は部屋の「${areaName}」で撮影されました。`,
    "入居者が入居時からあるキズ・汚れ・不具合を記録するための下書きを作成してください。",
    "",
    "ルール:",
    "- 実際に写真から視認できるものだけを対象にし、推測で不具合を作り出さないこと。",
    "- 目立つ問題が見当たらなければ hasIssue を false にすること。",
    `- point は次のいずれかから最も近いものを選ぶ（該当なしは空文字）: ${points.join(" / ")}`,
    `- symptoms は次のいずれかを0個以上（該当するものだけ）: ${symptoms.join(" / ")}`,
    "- comment は日本語で、入居者が書いたような丁寧で簡潔な1〜2文。写真内の位置（例: 右下・中央付近）が分かれば含める。誇張しない。",
    "- confidence は写真の鮮明さと判断の確からしさに応じて high / medium / low。",
  ].join("\n");
}

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    hasIssue: { type: "boolean" },
    point: { type: "string" },
    symptoms: { type: "array", items: { type: "string" } },
    comment: { type: "string" },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
  },
  required: ["hasIssue", "point", "symptoms", "comment", "confidence"],
} as const;

// ---- 出力の正規化（候補外の値を除外し、型を安全化） ----
function normalize(raw: unknown, points: string[], allowedSymptoms: string[]): PhotoAnalysis {
  const o = (raw ?? {}) as Record<string, unknown>;
  const point = typeof o.point === "string" && points.includes(o.point) ? o.point : "";
  const symptoms = Array.isArray(o.symptoms)
    ? o.symptoms.filter((s): s is string => typeof s === "string" && allowedSymptoms.includes(s))
    : [];
  const conf = o.confidence;
  const confidence: Confidence =
    conf === "high" || conf === "medium" || conf === "low" ? conf : "low";
  return {
    hasIssue: Boolean(o.hasIssue),
    point,
    symptoms,
    comment: typeof o.comment === "string" ? o.comment.slice(0, 400) : "",
    confidence,
  };
}

function extractJson(text: string): unknown {
  const cleaned = text.replace(/```json/gi, "").replace(/```/g, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const s = cleaned.indexOf("{");
    const e = cleaned.lastIndexOf("}");
    if (s !== -1 && e !== -1) return JSON.parse(cleaned.slice(s, e + 1));
    throw new Error("AIの応答をJSONとして解釈できませんでした");
  }
}

// ---------------- Gemini ----------------
async function withGemini(input: AnalyzeInput): Promise<PhotoAnalysis> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY が未設定です");
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            { text: buildPrompt(input.areaName, input.points, symptomsOf(input)) },
            { inlineData: { mimeType: input.mimeType, data: input.base64 } },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: RESPONSE_SCHEMA,
        temperature: 0.2,
      },
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Gemini API エラー (${res.status}): ${detail.slice(0, 200)}`);
  }
  const data = await res.json();
  const text: string =
    data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  return normalize(extractJson(text), input.points, symptomsOf(input));
}

// ---------------- Anthropic (Claude) ----------------
async function withAnthropic(input: AnalyzeInput): Promise<PhotoAnalysis> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("ANTHROPIC_API_KEY が未設定です");
  const model = process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-latest";

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 512,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: input.mimeType, data: input.base64 },
            },
            { text: buildPrompt(input.areaName, input.points, symptomsOf(input)) + "\n\nJSONオブジェクトのみを出力してください。", type: "text" },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Anthropic API エラー (${res.status}): ${detail.slice(0, 200)}`);
  }
  const data = await res.json();
  const text: string =
    data?.content?.filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("") ?? "";
  return normalize(extractJson(text), input.points, symptomsOf(input));
}

// ---------------- Mock（キー未設定でも動く） ----------------
function withMock(input: AnalyzeInput): PhotoAnalysis {
  return {
    hasIssue: true,
    point: input.points[0] ?? "",
    symptoms: ["キズ"],
    comment: `${input.areaName}に小さなキズのようなものが見られます。（AIモック応答：環境変数 GEMINI_API_KEY などを設定すると実際のAI検知が有効になります）`,
    confidence: "low",
  };
}

export async function analyzeInspectionPhoto(input: AnalyzeInput): Promise<PhotoAnalysis> {
  const provider = resolveProvider();
  if (provider === "gemini") return withGemini(input);
  if (provider === "anthropic") return withAnthropic(input);
  return withMock(input);
}

export function activeProvider(): Provider {
  return resolveProvider();
}
