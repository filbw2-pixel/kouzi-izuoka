export type Confidence = "high" | "medium" | "low";

export interface PhotoAnalysis {
  hasIssue: boolean;    // 気になる箇所があるか
  point: string;        // 箇所（候補内、なければ ""）
  symptoms: string[];   // 状態タグ（候補内）
  comment: string;      // 入居者視点の日本語下書き
  confidence: Confidence;
}
