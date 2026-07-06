// レイアウト編集の幾何ロジック（Reactに依存しない純粋関数。テスト対象）。
export type Geo = [number, number, number, number];
export interface OrientedRect {
  geo: Geo;
  rot?: number; // 度
}
export interface Pt {
  x: number;
  y: number;
}

// 角度を [0,360) に正規化（整数）
export function normalizeAngle(deg: number): number {
  return ((Math.round(deg) % 360) + 360) % 360;
}

// 部屋の4隅（回転考慮・中心まわり）
export function cornersOf(r: OrientedRect): Pt[] {
  const [x, y, w, h] = r.geo;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const th = ((r.rot ?? 0) * Math.PI) / 180;
  const cos = Math.cos(th);
  const sin = Math.sin(th);
  return (
    [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ] as const
  ).map(([px, py]) => {
    const dx = px - cx;
    const dy = py - cy;
    return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
  });
}

function project(pts: Pt[], ax: Pt): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const p of pts) {
    const d = p.x * ax.x + p.y * ax.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

// 分離軸判定（SAT）。回転した矩形どうしの重なりを厳密に判定。
// rot=0 同士なら AABB と同じ結果になる（後方互換）。
export function rectsOverlap(a: OrientedRect, b: OrientedRect): boolean {
  const pa = cornersOf(a);
  const pb = cornersOf(b);
  const axes: Pt[] = [];
  for (const poly of [pa, pb]) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      axes.push({ x: -(p2.y - p1.y), y: p2.x - p1.x }); // 辺の法線
    }
  }
  for (const ax of axes) {
    const [amin, amax] = project(pa, ax);
    const [bmin, bmax] = project(pb, ax);
    if (amax < bmin || bmax < amin) return false; // 分離軸あり=重ならない
  }
  return true;
}

// 画面上のドラッグ量を、部屋のローカル軸へ変換（-θ回転）。回転リサイズ用。
export function screenDeltaToLocal(dx: number, dy: number, rotDeg: number): { dx: number; dy: number } {
  const th = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(th);
  const sin = Math.sin(th);
  return { dx: dx * cos + dy * sin, dy: -dx * sin + dy * cos };
}
