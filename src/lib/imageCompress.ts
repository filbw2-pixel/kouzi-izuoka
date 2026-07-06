// クライアント側の画像圧縮。
// スマホ撮影の大きな画像を、送信前に長辺を縮小＋JPEG再エンコードして軽量化する。
// 目的: AI解析・アップロードのレイテンシとコストを下げ、体感速度を上げること。
//
// 方針:
// - 長辺が MAX_EDGE を超える場合のみ縮小（拡大はしない）
// - EXIF の回転は createImageBitmap の imageOrientation で吸収（未対応環境は <img> にフォールバック）
// - 画像でない/デコード失敗/かえって大きくなる場合は元ファイルをそのまま返す（非破壊・安全側）

export interface CompressOptions {
  maxEdge?: number; // 長辺の最大px
  quality?: number; // JPEG品質 0–1
  minBytesToCompress?: number; // これ未満かつ縮小不要ならそのまま
}

export interface CompressResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  didCompress: boolean;
}

const DEFAULTS: Required<CompressOptions> = {
  maxEdge: 1600,
  quality: 0.72,
  minBytesToCompress: 300 * 1024, // 300KB
};

type Loaded = {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
};

async function loadImage(file: File): Promise<Loaded> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bmp, width: bmp.width, height: bmp.height, cleanup: () => bmp.close() };
    } catch {
      // フォールバックへ
    }
  }
  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error("画像のデコードに失敗しました"));
    im.src = url;
  });
  return {
    source: img,
    width: img.naturalWidth,
    height: img.naturalHeight,
    cleanup: () => URL.revokeObjectURL(url),
  };
}

export async function compressImage(file: File, opts: CompressOptions = {}): Promise<CompressResult> {
  const { maxEdge, quality, minBytesToCompress } = { ...DEFAULTS, ...opts };
  const asIs: CompressResult = {
    file,
    originalBytes: file.size,
    compressedBytes: file.size,
    didCompress: false,
  };

  if (typeof document === "undefined") return asIs; // SSRガード
  if (!file.type.startsWith("image/")) return asIs;

  let loaded: Loaded | null = null;
  try {
    loaded = await loadImage(file);
    const { width, height } = loaded;
    if (!width || !height) return asIs;

    const longEdge = Math.max(width, height);
    const scale = longEdge > maxEdge ? maxEdge / longEdge : 1;

    // 十分小さく、縮小も不要なら劣化を避けてそのまま
    if (scale === 1 && file.size < minBytesToCompress) return asIs;

    const w = Math.round(width * scale);
    const h = Math.round(height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return asIs;
    ctx.drawImage(loaded.source, 0, 0, w, h);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    if (!blob || blob.size >= file.size) return asIs; // 効果がなければ元を使う

    const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    const out = new File([blob], name, { type: "image/jpeg", lastModified: Date.now() });
    return { file: out, originalBytes: file.size, compressedBytes: out.size, didCompress: true };
  } catch {
    return asIs;
  } finally {
    loaded?.cleanup();
  }
}

export function formatBytes(b: number): string {
  return b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)}MB` : `${Math.round(b / 1024)}KB`;
}
