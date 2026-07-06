// 提出のステータス（対応ワークフロー）
export type InspectionStatus = "submitted" | "in_progress" | "done";

export const STATUS_ORDER: InspectionStatus[] = ["submitted", "in_progress", "done"];

export const STATUS_LABEL: Record<InspectionStatus, string> = {
  submitted: "未対応",
  in_progress: "対応中",
  done: "完了",
};

// バッジ用の配色（背景 / 文字）
export const STATUS_STYLE: Record<InspectionStatus, { bg: string; fg: string }> = {
  submitted: { bg: "#F6E4E1", fg: "#9E2B20" },
  in_progress: { bg: "#FBEFD6", fg: "#8A5A00" },
  done: { bg: "#DDECE1", fg: "#3F6B52" },
};

export function isStatus(v: unknown): v is InspectionStatus {
  return v === "submitted" || v === "in_progress" || v === "done";
}

export function statusLabel(v: string | null | undefined): string {
  return isStatus(v) ? STATUS_LABEL[v] : "未対応";
}
