"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save, RotateCcw, RotateCw, Plus, Trash2, Move, Copy, Grid3x3, AlertTriangle } from "lucide-react";
import { DEFAULT_LAYOUT, validateLayout, uid, type AreaConfig, type LayoutConfig } from "@/lib/areas";
import { rectsOverlap, normalizeAngle, screenDeltaToLocal } from "@/lib/geometry";

const VB_W = 300;
const VB_H = 412;
const PAD = 8;
const MIN_W = 40;
const MIN_H = 28;
const SNAP = 10;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

type DragState = { id: string; mode: "move" | "resize"; startX: number; startY: number; geo: [number, number, number, number]; rot: number } | null;

export function LayoutEditor({
  unitId,
  initial,
  hasCustom,
}: {
  unitId: string;
  initial: LayoutConfig;
  hasCustom: boolean;
}) {
  const router = useRouter();
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<DragState>(null);

  const [areas, setAreas] = useState<AreaConfig[]>(initial.areas);
  const [symptoms, setSymptoms] = useState<string[]>(initial.symptoms);
  const [selectedId, setSelectedId] = useState<string | null>(initial.areas[0]?.id ?? null);
  const [snap, setSnap] = useState(true);
  const [symInput, setSymInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const selected = areas.find((a) => a.id === selectedId) ?? null;
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const selRef = useRef<string | null>(selectedId);
  selRef.current = selectedId;

  const snapVal = (v: number) => (snapRef.current ? Math.round(v / SNAP) * SNAP : Math.round(v));

  // 重なっている部屋のID集合
  const overlapIds = useMemo(() => {
    const ids = new Set<string>();
    for (let i = 0; i < areas.length; i++) {
      for (let j = i + 1; j < areas.length; j++) {
        if (rectsOverlap(areas[i], areas[j])) {
          ids.add(areas[i].id);
          ids.add(areas[j].id);
        }
      }
    }
    return ids;
  }, [areas]);

  function updateArea(id: string, patch: Partial<AreaConfig>) {
    setAreas((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  }

  // ---- ドラッグ ----
  function startDrag(e: React.PointerEvent, area: AreaConfig, mode: "move" | "resize") {
    e.stopPropagation();
    setSelectedId(area.id);
    svgRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = { id: area.id, mode, startX: e.clientX, startY: e.clientY, geo: [...area.geo], rot: area.rot ?? 0 };
  }
  function onSvgMove(e: React.PointerEvent) {
    const d = dragRef.current;
    const svg = svgRef.current;
    if (!d || !svg) return;
    const r = svg.getBoundingClientRect();
    const dx = (e.clientX - d.startX) * (VB_W / r.width);
    const dy = (e.clientY - d.startY) * (VB_H / r.height);
    let [x, y, w, h] = d.geo;
    if (d.mode === "move") {
      x = clamp(snapVal(x + dx), PAD, VB_W - PAD - w);
      y = clamp(snapVal(y + dy), PAD, VB_H - PAD - h);
    } else {
      // 回転している部屋は、画面上のドラッグ量を部屋のローカル軸へ変換してリサイズ
      const local = screenDeltaToLocal(dx, dy, d.rot);
      w = clamp(snapVal(w + local.dx), MIN_W, VB_W - PAD - x);
      h = clamp(snapVal(h + local.dy), MIN_H, VB_H - PAD - y);
    }
    updateArea(d.id, { geo: [x, y, w, h] });
  }
  function onSvgUp(e: React.PointerEvent) {
    if (dragRef.current) svgRef.current?.releasePointerCapture(e.pointerId);
    dragRef.current = null;
  }

  // ---- 矢印キーで微調整 ----
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const id = selRef.current;
      if (!id) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      const map: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const d = map[e.key];
      if (!d) return;
      e.preventDefault();
      const step = e.shiftKey ? SNAP : 1;
      setAreas((prev) =>
        prev.map((a) => {
          if (a.id !== id) return a;
          let [x, y, w, h] = a.geo;
          x = clamp(x + d[0] * step, PAD, VB_W - PAD - w);
          y = clamp(y + d[1] * step, PAD, VB_H - PAD - h);
          return { ...a, geo: [x, y, w, h] };
        }),
      );
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ---- 部屋の追加・複製・削除 ----
  function addRoom() {
    const id = `room_${uid()}`;
    setAreas((prev) => [...prev, { id, name: "新しい部屋", sub: "", geo: [110, 120, 90, 70], points: ["床", "壁", "その他"] }]);
    setSelectedId(id);
  }
  function duplicateRoom() {
    if (!selected) return;
    const id = `room_${uid()}`;
    const [x, y, w, h] = selected.geo;
    const geo: [number, number, number, number] = [
      clamp(x + 12, PAD, VB_W - PAD - w),
      clamp(y + 12, PAD, VB_H - PAD - h),
      w,
      h,
    ];
    setAreas((prev) => [...prev, { ...selected, id, name: `${selected.name}のコピー`, geo, points: [...selected.points] }]);
    setSelectedId(id);
  }
  function removeRoom(id: string) {
    setAreas((prev) => prev.filter((a) => a.id !== id));
    if (selectedId === id) setSelectedId(null);
  }

  function addSymptom() {
    const s = symInput.trim();
    if (s && !symptoms.includes(s)) setSymptoms((prev) => [...prev, s]);
    setSymInput("");
  }

  // ---- 保存・既定 ----
  async function save() {
    const v = validateLayout({ areas, symptoms });
    if (!v.ok) {
      setError(v.error);
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch("/api/org/units", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unitId, layoutConfig: v.layout }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "保存に失敗しました");
      setSaved(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存に失敗しました");
    } finally {
      setBusy(false);
    }
  }

  function loadDefault() {
    setAreas(DEFAULT_LAYOUT.areas.map((a) => ({ ...a, geo: [...a.geo] as [number, number, number, number], points: [...a.points] })));
    setSymptoms([...DEFAULT_LAYOUT.symptoms]);
    setSelectedId(DEFAULT_LAYOUT.areas[0]?.id ?? null);
    setError(null);
  }

  async function resetToDefault() {
    if (!confirm("この部屋のカスタム設定を解除し、既定レイアウトに戻しますか？")) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/org/units", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unitId, layoutConfig: null }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "解除に失敗しました");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "解除に失敗しました");
      setBusy(false);
    }
  }

  const jsonText = JSON.stringify({ areas, symptoms }, null, 2);
  const gridLines = snap ? SNAP : 50;

  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <div className="mb-1 flex items-center gap-1.5 text-sm font-bold">
        <Move size={16} /> レイアウト編集（ドラッグで移動・右下でリサイズ・矢印キーで微調整）
      </div>
      <p className="mb-3 text-xs text-ink-soft">
        {hasCustom ? "この部屋はカスタム設定を使用中です。" : "この部屋は既定レイアウトを使用中です（保存するとカスタムになります）。"}
      </p>

      {overlapIds.size > 0 && (
        <div className="mb-2 flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold" style={{ background: "#FBEFD6", color: "#8A5A00" }}>
          <AlertTriangle size={14} /> 部屋が重なっています（{overlapIds.size}室）。必要なら位置を調整してください。
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {/* キャンバス */}
        <div>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${VB_W} ${VB_H}`}
            width="100%"
            style={{ touchAction: "none", background: "var(--paper)", borderRadius: 12, border: "1px solid var(--line)" }}
            onPointerMove={onSvgMove}
            onPointerUp={onSvgUp}
            onPointerDown={() => setSelectedId(null)}
          >
            {Array.from({ length: Math.floor(VB_W / gridLines) }, (_, i) => (
              <line key={`v${i}`} x1={(i + 1) * gridLines} y1={0} x2={(i + 1) * gridLines} y2={VB_H} stroke="#e8e3d8" strokeWidth={0.5} />
            ))}
            {Array.from({ length: Math.floor(VB_H / gridLines) }, (_, i) => (
              <line key={`h${i}`} x1={0} y1={(i + 1) * gridLines} x2={VB_W} y2={(i + 1) * gridLines} stroke="#e8e3d8" strokeWidth={0.5} />
            ))}
            <rect x={10} y={10} width={VB_W - 20} height={VB_H - 20} rx={6} fill="none" stroke="var(--line)" strokeWidth={2} />

            {areas.map((a) => {
              const [x, y, w, h] = a.geo;
              const sel = a.id === selectedId;
              const over = overlapIds.has(a.id);
              const stroke = sel ? "var(--hanko)" : over ? "#C77700" : "#D8D0BF";
              const fill = sel ? "#F6E4E1" : over ? "#FBEFD6" : "#EEE9DE";
              const rot = a.rot ?? 0;
              return (
                <g key={a.id} transform={rot ? `rotate(${rot} ${x + w / 2} ${y + h / 2})` : undefined}>
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    rx={4}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={sel ? 2 : 1.5}
                    strokeDasharray={over && !sel ? "4 3" : undefined}
                    style={{ cursor: "move" }}
                    onPointerDown={(e) => startDrag(e, a, "move")}
                  />
                  <text x={x + w / 2} y={y + h / 2} textAnchor="middle" dominantBaseline="middle" fontSize={13} fontWeight={700} fill="var(--ink)" style={{ pointerEvents: "none", userSelect: "none" }}>
                    {a.name}
                  </text>
                  {sel && (
                    <rect x={x + w - 9} y={y + h - 9} width={12} height={12} rx={2} fill="var(--hanko)" style={{ cursor: "nwse-resize" }} onPointerDown={(e) => startDrag(e, a, "resize")} />
                  )}
                </g>
              );
            })}
          </svg>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button onClick={addRoom} className="focus-ring inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-semibold">
              <Plus size={13} /> 部屋を追加
            </button>
            <button onClick={loadDefault} className="focus-ring inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-semibold">
              <RotateCcw size={13} /> 既定を読み込む
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-semibold">
              <input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} />
              <Grid3x3 size={13} /> スナップ
            </label>
            <button onClick={save} disabled={busy} className="focus-ring ml-auto inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold" style={{ background: busy ? "#B7B2A6" : "var(--ink)", color: "var(--paper)" }}>
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} 保存
            </button>
          </div>
          {saved && <p className="mt-2 text-xs" style={{ color: "var(--moss)" }}>保存しました</p>}
          {error && <p className="mt-2 text-sm text-hanko">{error}</p>}
          {hasCustom && (
            <button onClick={resetToDefault} disabled={busy} className="focus-ring mt-2 inline-flex items-center gap-1 text-xs font-semibold text-hanko">
              <RotateCcw size={13} /> カスタムを解除して既定に戻す
            </button>
          )}
        </div>

        {/* 選択中の部屋 */}
        <div>
          {selected ? (
            <div className="rounded-xl border border-line p-3" style={{ background: "var(--paper)" }}>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-ink-soft">選択中の部屋</span>
                <div className="flex items-center gap-2">
                  <button onClick={duplicateRoom} className="focus-ring inline-flex items-center gap-1 text-xs font-semibold text-ink-soft">
                    <Copy size={13} /> 複製
                  </button>
                  <button onClick={() => removeRoom(selected.id)} className="focus-ring inline-flex items-center gap-1 text-xs font-semibold text-hanko">
                    <Trash2 size={13} /> 削除
                  </button>
                </div>
              </div>
              <label className="text-[11px] font-semibold text-ink-soft">部屋名</label>
              <input value={selected.name} onChange={(e) => updateArea(selected.id, { name: e.target.value })} className="mb-2 mt-1 w-full rounded-lg border border-line bg-card px-2.5 py-1.5 text-sm outline-none" />
              <label className="text-[11px] font-semibold text-ink-soft">補足（例：4.8畳）</label>
              <input value={selected.sub} onChange={(e) => updateArea(selected.id, { sub: e.target.value })} className="mb-2 mt-1 w-full rounded-lg border border-line bg-card px-2.5 py-1.5 text-sm outline-none" />
              <label className="text-[11px] font-semibold text-ink-soft">箇所（1行に1つ）</label>
              <textarea value={selected.points.join("\n")} onChange={(e) => updateArea(selected.id, { points: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean) })} rows={6} className="mt-1 w-full rounded-lg border border-line bg-card px-2.5 py-1.5 text-sm outline-none" />
              <div className="mt-1 font-mono text-[10px] text-ink-soft">id: {selected.id}・位置 [{selected.geo.join(", ")}]</div>
              <div className="mt-2 flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-ink-soft">回転</span>
                <button
                  onClick={() => updateArea(selected.id, { rot: normalizeAngle((selected.rot ?? 0) - 15) })}
                  className="focus-ring inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2 py-1 text-xs font-semibold"
                >
                  <RotateCcw size={12} /> 15°
                </button>
                <span className="w-10 text-center font-mono text-xs tabular-nums">{selected.rot ?? 0}°</span>
                <button
                  onClick={() => updateArea(selected.id, { rot: normalizeAngle((selected.rot ?? 0) + 15) })}
                  className="focus-ring inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2 py-1 text-xs font-semibold"
                >
                  <RotateCw size={12} /> 15°
                </button>
                <button
                  onClick={() => updateArea(selected.id, { rot: 0 })}
                  className="focus-ring rounded-lg border border-line bg-card px-2 py-1 text-xs font-semibold"
                >
                  0°
                </button>
              </div>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-line p-4 text-xs text-ink-soft">
              間取り図の部屋をタップすると、ここで名前・箇所を編集できます。矢印キーで微調整（Shiftで{SNAP}px単位）。
            </p>
          )}

          <div className="mt-3 rounded-xl border border-line p-3" style={{ background: "var(--paper)" }}>
            <div className="mb-1.5 text-xs font-bold text-ink-soft">状態タグ（全部屋共通）</div>
            <div className="flex flex-wrap gap-1.5">
              {symptoms.map((s) => (
                <span key={s} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold" style={{ background: "var(--wash)" }}>
                  {s}
                  <button onClick={() => setSymptoms((prev) => prev.filter((x) => x !== s))} className="text-ink-soft" aria-label="削除">×</button>
                </span>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <input value={symInput} onChange={(e) => setSymInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addSymptom()} placeholder="タグを追加" className="flex-1 rounded-lg border border-line bg-card px-2.5 py-1.5 text-sm outline-none" />
              <button onClick={addSymptom} className="focus-ring rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold">追加</button>
            </div>
          </div>
        </div>
      </div>

      <details className="mt-4">
        <summary className="cursor-pointer text-xs font-semibold text-ink-soft">JSON（読み取り）</summary>
        <pre className="mt-2 overflow-x-auto rounded-xl border border-line bg-paper p-3 font-mono text-[11px]">{jsonText}</pre>
      </details>
    </div>
  );
}
