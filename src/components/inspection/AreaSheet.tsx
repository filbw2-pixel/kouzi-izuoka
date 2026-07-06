"use client";

import { useRef, useState } from "react";
import {
  Camera, Check, Info, Loader2, MapPin, Plus, Sparkles, Trash2, X,
} from "lucide-react";
import { C } from "@/lib/tokens";
import { uid, type AreaConfig } from "@/lib/areas";
import type { Photo, Report } from "@/lib/types";
import type { Confidence, PhotoAnalysis } from "@/lib/ai/types";
import { compressImage, formatBytes } from "@/lib/imageCompress";
import { ChipLabel, Chip, PrimaryButton, SectionLabel, Tag, inputStyle } from "./ui";

type AiNote = { kind: "issue" | "clean" | "error"; text: string } | null;

const confLabel = (c: Confidence) => (c === "high" ? "高" : c === "medium" ? "中" : "低");

export function AreaSheet({
  area,
  symptoms: symptomOptions,
  reports,
  onSave,
  onDone,
  onClose,
}: {
  area: AreaConfig;
  symptoms: string[];
  reports: Report[];
  onSave: (list: Report[]) => void;
  onDone: () => void;
  onClose: () => void;
}) {
  const [list, setList] = useState<Report[]>(reports);
  const [point, setPoint] = useState("");
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [prepInfo, setPrepInfo] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<AiNote>(null);
  const [aiAssisted, setAiAssisted] = useState(false);
  const [aiDraft, setAiDraft] = useState<PhotoAnalysis | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const toggleSymptom = (s: string) =>
    setSymptoms((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  async function analyze(file: File) {
    setAnalyzing(true);
    setAiNote(null);
    try {
      const fd = new FormData();
      fd.append("photo", file);
      fd.append("areaName", area.name);
      fd.append("points", JSON.stringify(area.points));
      fd.append("symptoms", JSON.stringify(symptomOptions));
      const res = await fetch("/api/analyze-photo", { method: "POST", body: fd });
      if (!res.ok) throw new Error();
      const a: PhotoAnalysis = await res.json();
      setAiDraft(a); // 最終版との比較のためにAIの下書きを保持

      // 空のフィールドだけAIの下書きで埋める（入力済みは尊重）
      if (a.point && area.points.includes(a.point)) setPoint((prev) => prev || a.point);
      if (a.symptoms?.length) setSymptoms((prev) => Array.from(new Set([...prev, ...a.symptoms])));
      if (a.comment && a.hasIssue) {
        setComment((prev) => (prev.trim() ? prev : a.comment));
        setAiAssisted(true);
      }
      setAiNote(
        a.hasIssue
          ? { kind: "issue", text: `AIが下書きしました（確度: ${confLabel(a.confidence)}）。確認・修正できます。` }
          : { kind: "clean", text: "AI: 目立つキズ・汚れは見つかりませんでした。気になる点があれば手動で追加してください。" },
      );
    } catch {
      setAiNote({ kind: "error", text: "AI分析に失敗しました。手動で入力できます。" });
    } finally {
      setAnalyzing(false);
    }
  }

  const onFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setPreparing(true);
    setPrepInfo(null);
    try {
      const results = await Promise.all(files.map((f) => compressImage(f)));
      const added: Photo[] = results.map((r) => ({ id: uid(), url: URL.createObjectURL(r.file), file: r.file }));
      setPhotos((p) => [...p, ...added]);
      const before = results.reduce((n, r) => n + r.originalBytes, 0);
      const after = results.reduce((n, r) => n + r.compressedBytes, 0);
      setPrepInfo(results.some((r) => r.didCompress) ? `写真を圧縮しました（${formatBytes(before)} → ${formatBytes(after)}）` : null);
      setPreparing(false);
      void analyze(results[0].file); // 圧縮後の画像でAIチェック
    } catch {
      // 圧縮に失敗しても元画像で継続（安全側）
      const added: Photo[] = files.map((f) => ({ id: uid(), url: URL.createObjectURL(f), file: f }));
      setPhotos((p) => [...p, ...added]);
      setPreparing(false);
      void analyze(files[0]);
    }
  };

  const canAdd = point || symptoms.length || comment.trim() || photos.length;

  const resetDraft = () => {
    setPoint("");
    setSymptoms([]);
    setComment("");
    setPhotos([]);
    setAiNote(null);
    setPrepInfo(null);
    setAiAssisted(false);
    setAiDraft(null);
  };

  const addReport = () => {
    const r: Report = {
      id: uid(),
      point,
      symptoms,
      comment: comment.trim(),
      photos,
      aiAssisted,
      aiDraft: aiAssisted && aiDraft ? aiDraft : undefined,
    };
    const next = [...list, r];
    setList(next);
    onSave(next);
    resetDraft();
  };

  const removeReport = (id: string) => {
    const next = list.filter((r) => r.id !== id);
    setList(next);
    onSave(next);
  };

  const noteColor =
    aiNote?.kind === "error" ? C.hanko : aiNote?.kind === "clean" ? C.moss : C.hankoDeep;

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet" style={{ background: C.paper }} onClick={(e) => e.stopPropagation()}>
        {/* header */}
        <div className="px-5 pt-3 pb-3" style={{ borderBottom: `1px solid ${C.line}` }}>
          <div className="mx-auto mb-3 h-1 w-10 rounded-full" style={{ background: C.line }} />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin size={18} style={{ color: C.hanko }} />
              <h2 className="text-lg font-bold">
                {area.name}
                {area.sub && (
                  <span className="ml-1.5 text-sm font-normal" style={{ color: C.inkSoft }}>
                    {area.sub}
                  </span>
                )}
              </h2>
            </div>
            <button
              onClick={onClose}
              className="focus-ring rounded-full p-1.5"
              aria-label="閉じる"
              style={{ background: C.card, border: `1px solid ${C.line}` }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {list.length > 0 && (
            <div className="mb-5 space-y-2">
              <SectionLabel>この部屋の報告（{list.length}件）</SectionLabel>
              {list.map((r) => (
                <div key={r.id} className="rounded-xl p-3" style={{ background: C.card, border: `1px solid ${C.line}` }}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {r.point && <Tag tone="ink">{r.point}</Tag>}
                        {r.symptoms.map((s) => (
                          <Tag key={s} tone="hanko">
                            {s}
                          </Tag>
                        ))}
                        {r.aiAssisted && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold" style={{ color: C.inkSoft }}>
                            <Sparkles size={11} /> AI下書き
                          </span>
                        )}
                      </div>
                      {r.comment && (
                        <p className="mt-1.5 text-sm" style={{ color: C.inkSoft }}>
                          {r.comment}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => removeReport(r.id)}
                      className="focus-ring rounded-lg p-1.5"
                      aria-label="削除"
                      style={{ color: C.inkSoft }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  {r.photos.length > 0 && (
                    <div className="mt-2 flex gap-2 overflow-x-auto">
                      {r.photos.map((p) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={p.id}
                          src={p.url}
                          alt=""
                          className="h-16 w-16 rounded-lg object-cover"
                          style={{ border: `1px solid ${C.line}`, flexShrink: 0 }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <SectionLabel>気になる箇所を追加</SectionLabel>
          <div className="mt-2 rounded-2xl p-4" style={{ background: C.card, border: `1px solid ${C.line}` }}>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              multiple
              onChange={onFiles}
              className="hidden"
            />
            <div className="flex flex-wrap gap-2">
              {photos.map((p) => (
                <div key={p.id} className="relative" style={{ width: 72, height: 72 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.url}
                    alt=""
                    className="h-full w-full rounded-lg object-cover"
                    style={{ border: `1px solid ${C.line}` }}
                  />
                  <button
                    onClick={() => setPhotos((cur) => cur.filter((x) => x.id !== p.id))}
                    className="absolute -right-1.5 -top-1.5 rounded-full p-0.5"
                    style={{ background: C.ink, color: "#fff" }}
                    aria-label="写真を削除"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
              <button
                onClick={() => fileRef.current?.click()}
                className="focus-ring flex flex-col items-center justify-center rounded-lg"
                style={{ width: 72, height: 72, border: `1.5px dashed ${C.hanko}`, color: C.hanko, background: C.hankoTint }}
              >
                <Camera size={20} />
                <span className="mt-0.5 text-[10px] font-semibold">写真を撮る</span>
              </button>
            </div>

            {/* 画像最適化 / AIステータス */}
            {(preparing || analyzing || aiNote) && (
              <div
                className="mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-xs"
                style={{
                  background: preparing || analyzing ? C.wash : aiNote?.kind === "error" ? "#FBEDEB" : aiNote?.kind === "clean" ? C.mossTint : C.hankoTint,
                  color: preparing || analyzing ? C.inkSoft : noteColor,
                }}
              >
                {preparing ? (
                  <>
                    <Loader2 size={14} className="animate-spin" style={{ marginTop: 1, flexShrink: 0 }} />
                    <span>画像を最適化しています…</span>
                  </>
                ) : analyzing ? (
                  <>
                    <Loader2 size={14} className="animate-spin" style={{ marginTop: 1, flexShrink: 0 }} />
                    <span>AIが写真を確認しています…</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={14} style={{ marginTop: 1, flexShrink: 0 }} />
                    <span>{aiNote?.text}</span>
                  </>
                )}
              </div>
            )}
            {prepInfo && !preparing && !analyzing && (
              <p className="mt-2 text-[11px]" style={{ color: C.inkSoft }}>
                {prepInfo}
              </p>
            )}

            <div className="mt-4">
              <ChipLabel>箇所</ChipLabel>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {area.points.map((p) => (
                  <Chip key={p} active={point === p} onClick={() => setPoint(point === p ? "" : p)}>
                    {p}
                  </Chip>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <ChipLabel>状態（複数可）</ChipLabel>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {symptomOptions.map((s) => (
                  <Chip key={s} tone="hanko" active={symptoms.includes(s)} onClick={() => toggleSymptom(s)}>
                    {s}
                  </Chip>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between">
                <ChipLabel>メモ</ChipLabel>
                {aiAssisted && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold" style={{ color: C.hankoDeep }}>
                    <Sparkles size={11} /> AIが下書き
                  </span>
                )}
              </div>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={2}
                placeholder="例）床の右奥に10cmほどのへこみキズあり"
                className="mt-1.5 w-full resize-none rounded-xl px-3 py-2.5 text-sm outline-none"
                style={inputStyle}
              />
            </div>

            <button
              onClick={addReport}
              disabled={!canAdd}
              className="focus-ring mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold"
              style={{ background: canAdd ? C.ink : C.wash, color: canAdd ? C.paper : C.inkSoft }}
            >
              <Plus size={16} /> この報告を追加
            </button>
          </div>

          <p className="mt-4 flex items-start gap-1.5 text-xs" style={{ color: C.inkSoft }}>
            <Info size={13} style={{ flexShrink: 0, marginTop: 1 }} />
            写真を追加するとAIがキズ・汚れを自動でチェックし、下書きを埋めます。内容は必ずご確認ください。
          </p>
        </div>

        <div className="px-5 py-3" style={{ borderTop: `1px solid ${C.line}`, background: C.paper }}>
          <PrimaryButton onClick={onDone}>
            <Check size={18} />
            {list.length > 0 ? `${area.name}を確認済みにする（${list.length}件）` : `${area.name}を確認済みにする`}
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}
