import { PDFDocument, rgb, type PDFFont, type PDFPage, type PDFImage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

export interface PdfItem {
  point: string;
  symptoms: string[];
  comment: string;
  photoPaths: string[];
}
export interface PdfArea {
  name: string;
  items: PdfItem[];
  confirmed: boolean;
}
export interface PdfInput {
  propertyName: string;
  roomLabel: string;
  lessor: string;
  layoutType: string | null;
  residentName: string;
  residentPhone: string | null;
  confirmedOn: string;
  submittedAt: string;
  statusLabel: string;
  assigneeEmail: string | null;
  areas: PdfArea[];
  generatedAt: string;
}

// A4
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 42;
const CONTENT_W = PAGE_W - MARGIN * 2;

const INK = rgb(0.11, 0.11, 0.11);
const SOFT = rgb(0.42, 0.42, 0.42);
const HANKO = rgb(0.62, 0.17, 0.13);
const LINE = rgb(0.82, 0.8, 0.75);

export async function buildInspectionPdf(
  input: PdfInput,
  fontBytes: Uint8Array,
  photos: Map<string, Uint8Array>,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: true });

  // 画像を事前に埋め込み（JPEG想定、失敗時はPNG、どちらもダメならスキップ）
  const imgCache = new Map<string, PDFImage | null>();
  async function getImage(path: string): Promise<PDFImage | null> {
    if (imgCache.has(path)) return imgCache.get(path)!;
    const bytes = photos.get(path);
    let img: PDFImage | null = null;
    if (bytes) {
      try {
        img = await doc.embedJpg(bytes);
      } catch {
        try {
          img = await doc.embedPng(bytes);
        } catch {
          img = null;
        }
      }
    }
    imgCache.set(path, img);
    return img;
  }

  let page: PDFPage = doc.addPage([PAGE_W, PAGE_H]);
  let cursor = 0; // 上マージンからの距離

  const yFor = (h: number) => PAGE_H - MARGIN - cursor - h;
  function newPage() {
    page = doc.addPage([PAGE_W, PAGE_H]);
    cursor = 0;
  }
  function ensure(h: number) {
    if (cursor + h > PAGE_H - MARGIN * 2) newPage();
  }
  function wrap(text: string, size: number, maxW: number): string[] {
    const out: string[] = [];
    for (const raw of (text || "").split("\n")) {
      let line = "";
      for (const ch of raw) {
        const t = line + ch;
        if (font.widthOfTextAtSize(t, size) > maxW && line) {
          out.push(line);
          line = ch;
        } else {
          line = t;
        }
      }
      out.push(line);
    }
    return out;
  }
  function text(s: string, size: number, opts: { x?: number; color?: typeof INK; maxW?: number; gap?: number } = {}) {
    const x = opts.x ?? MARGIN;
    const color = opts.color ?? INK;
    const maxW = opts.maxW ?? CONTENT_W - (x - MARGIN);
    const lineH = size * 1.5;
    for (const ln of wrap(s, size, maxW)) {
      ensure(lineH);
      page.drawText(ln, { x, y: yFor(size) - (lineH - size), size, font, color });
      cursor += lineH;
    }
    if (opts.gap) cursor += opts.gap;
  }
  function hr(gap = 8) {
    ensure(gap + 2);
    cursor += gap / 2;
    const y = PAGE_H - MARGIN - cursor;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 1, color: LINE });
    cursor += gap / 2 + 2;
  }

  // ---- ヘッダ ----
  text("入居時チェック 提出証", 9, { color: SOFT });
  text(`${input.propertyName} ${input.roomLabel}`, 18, { gap: 2 });
  text(`${input.layoutType ? input.layoutType + "・" : ""}貸主：${input.lessor}`, 9, { color: SOFT, gap: 4 });
  hr(10);

  // ---- メタ ----
  const metaLines: string[] = [
    `氏名：${input.residentName}`,
    `連絡先：${input.residentPhone || "—"}`,
    `確認日：${input.confirmedOn}`,
    `提出日時：${input.submittedAt}`,
    `ステータス：${input.statusLabel}`,
  ];
  if (input.assigneeEmail) metaLines.push(`担当者：${input.assigneeEmail}`);
  for (const m of metaLines) text(m, 10.5);
  cursor += 6;

  // ---- 部屋ごと ----
  for (const area of input.areas) {
    ensure(30);
    text(area.name, 13, { gap: 2 });
    // 見出し下線
    const y = PAGE_H - MARGIN - cursor + 2;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 0.6, color: LINE });
    cursor += 4;

    if (area.items.length === 0) {
      text("異常なし", 10.5, { color: rgb(0.25, 0.42, 0.32), gap: 6 });
      continue;
    }

    for (const it of area.items) {
      ensure(20);
      const tags = [it.point, ...it.symptoms].filter(Boolean).join(" / ");
      if (tags) text(tags, 10.5, { color: HANKO });
      if (it.comment) text(it.comment, 10, { color: INK, x: MARGIN });

      // 写真
      const imgs: PDFImage[] = [];
      for (const p of it.photoPaths) {
        const im = await getImage(p);
        if (im) imgs.push(im);
      }
      if (imgs.length) {
        const thumbW = 108;
        const gap = 6;
        let x = MARGIN;
        let rowH = 0;
        cursor += 2;
        for (const im of imgs) {
          const h = (im.height / im.width) * thumbW;
          if (x + thumbW > PAGE_W - MARGIN) {
            cursor += rowH + gap;
            x = MARGIN;
            rowH = 0;
          }
          ensure(h);
          page.drawImage(im, { x, y: yFor(h), width: thumbW, height: h });
          x += thumbW + gap;
          rowH = Math.max(rowH, h);
        }
        cursor += rowH + gap;
      }
      cursor += 4;
    }
    cursor += 4;
  }

  // ---- フッタ ----
  cursor += 6;
  text(`この書面は入居時チェックの提出内容を出力したものです。発行日時：${input.generatedAt}`, 8, { color: SOFT });

  return doc.save();
}
