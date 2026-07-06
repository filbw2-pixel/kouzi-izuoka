// CSV生成ヘルパ。Excelでの日本語文字化けを防ぐため既定でUTF-8 BOMを付与する。
export type CsvCell = string | number | null | undefined;

export function csvEscape(v: CsvCell): string {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function toCsv(rows: CsvCell[][], withBom = true): string {
  const body = rows.map((r) => r.map(csvEscape).join(",")).join("\r\n");
  return (withBom ? "\uFEFF" : "") + body;
}

// ダウンロード用のHTTPヘッダ（日本語ファイル名対応）
export function csvHeaders(filename: string): HeadersInit {
  return {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
    "Cache-Control": "no-store",
  };
}
