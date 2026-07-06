import type { PhotoAnalysis } from "@/lib/ai/types";
import type { LayoutConfig } from "@/lib/areas";

export interface Property {
  name: string;
  lessor: string;
}

export interface Unit {
  id: string;
  roomLabel: string;
  layoutType: string | null;
  property: Property;
  layout: LayoutConfig;
}

export interface Resident {
  name: string;
  phone: string;
  date: string; // YYYY-MM-DD
}

export interface Photo {
  id: string;
  url: string;   // プレビュー用のオブジェクトURL
  file: File;    // 送信時にアップロードする実体
}

export interface Report {
  id: string;
  point: string;
  symptoms: string[];
  comment: string;
  photos: Photo[];
  aiAssisted?: boolean; // AIが下書きを生成した報告か
  aiDraft?: PhotoAnalysis; // AIが最初に提案した内容（最終版との比較用）
}

// areaKey -> 報告の配列
export type ReportsByArea = Record<string, Report[]>;
// areaKey -> 確認済みフラグ
export type VisitedByArea = Record<string, boolean>;
