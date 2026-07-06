"use client";

import { useState } from "react";
import {
  Check, ChevronRight, Info, MapPin, Send, ShieldCheck, Stamp,
} from "lucide-react";
import { C, MONO } from "@/lib/tokens";
import { todayStr } from "@/lib/areas";
import type { AreaConfig } from "@/lib/areas";
import type { Resident, ReportsByArea, VisitedByArea, Unit } from "@/lib/types";
import { FloorPlan } from "./FloorPlan";
import { AreaSheet } from "./AreaSheet";
import {
  Field, Kv, PrimaryButton, ProgressBar, SectionLabel, Stat, Tag, TopBar, inputStyle,
} from "./ui";

type Screen = "intro" | "map" | "review" | "done" | "sending";

export function InspectionFlow({ unit, token }: { unit: Unit; token?: string }) {
  const [screen, setScreen] = useState<Screen>("intro");
  const [resident, setResident] = useState<Resident>({ name: "", phone: "", date: todayStr() });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [visited, setVisited] = useState<VisitedByArea>({});
  const [reports, setReports] = useState<ReportsByArea>({});
  const [error, setError] = useState<string | null>(null);

  const areas = unit.layout.areas;
  const symptoms = unit.layout.symptoms;

  const total = areas.length;
  const doneCount = Object.values(visited).filter(Boolean).length;
  const reportCount = Object.values(reports).reduce((n, a) => n + a.length, 0);
  const activeArea = areas.find((a) => a.id === activeId) || null;

  const markVisited = (id: string) => setVisited((v) => ({ ...v, [id]: true }));
  const setAreaReports = (id: string, list: ReportsByArea[string]) =>
    setReports((r) => ({ ...r, [id]: list }));

  async function submit() {
    setError(null);
    setScreen("sending");
    try {
      const fd = new FormData();
      const payloadAreas = areas.filter((a) => visited[a.id]).map((a) => {
        const rs = reports[a.id] || [];
        return {
          areaKey: a.id,
          confirmed: true,
          reports: rs.map((r) => {
            const photoKeys = r.photos.map((p) => {
              const key = `photo_${r.id}_${p.id}`;
              fd.append(key, p.file, p.file.name);
              return key;
            });
            return {
              point: r.point,
              symptoms: r.symptoms,
              comment: r.comment,
              aiAssisted: !!r.aiAssisted,
              aiDraft: r.aiDraft ?? null,
              photoKeys,
            };
          }),
        };
      });
      fd.append(
        "payload",
        JSON.stringify({ unitId: unit.id, resident, areas: payloadAreas, token }),
      );

      const res = await fetch("/api/inspections", { method: "POST", body: fd });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `送信に失敗しました (${res.status})`);
      }
      setScreen("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "送信に失敗しました");
      setScreen("review");
    }
  }

  return (
    <div style={{ background: C.paper, color: C.ink }} className="min-h-screen w-full font-sans">
      <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col">
        {screen === "intro" && (
          <Intro unit={unit} resident={resident} setResident={setResident} onStart={() => setScreen("map")} />
        )}

        {(screen === "map" || screen === "sending") && (
          <MapScreen
            areas={areas}
            visited={visited}
            reports={reports}
            doneCount={doneCount}
            total={total}
            onOpen={setActiveId}
            onBack={() => setScreen("intro")}
            onReview={() => setScreen("review")}
          />
        )}

        {screen === "review" && (
          <Review
            unit={unit}
            areas={areas}
            resident={resident}
            visited={visited}
            reports={reports}
            doneCount={doneCount}
            total={total}
            reportCount={reportCount}
            error={error}
            onBack={() => setScreen("map")}
            onEditArea={(id) => {
              setScreen("map");
              setActiveId(id);
            }}
            onSend={submit}
          />
        )}

        {screen === "sending" && <SendingOverlay />}

        {screen === "done" && (
          <Done
            unit={unit}
            resident={resident}
            reportCount={reportCount}
            doneCount={doneCount}
            total={total}
            onReset={() => {
              setScreen("intro");
              setVisited({});
              setReports({});
              setResident({ name: "", phone: "", date: todayStr() });
            }}
          />
        )}

        {activeArea && (
          <AreaSheet
            area={activeArea}
            symptoms={symptoms}
            reports={reports[activeArea.id] || []}
            onSave={(list) => setAreaReports(activeArea.id, list)}
            onDone={() => {
              markVisited(activeArea.id);
              setActiveId(null);
            }}
            onClose={() => setActiveId(null)}
          />
        )}
      </div>
    </div>
  );
}

/* ------------------------------ 導入 ------------------------------ */

function Intro({
  unit,
  resident,
  setResident,
  onStart,
}: {
  unit: Unit;
  resident: Resident;
  setResident: (r: Resident) => void;
  onStart: () => void;
}) {
  const canStart = resident.name.trim() && resident.date.trim();
  const roomNum = unit.roomLabel.replace("号室", "");
  return (
    <div className="flex flex-1 flex-col">
      <div className="px-6 pb-7 pt-10" style={{ background: C.ink, color: C.paper }}>
        <div className="flex items-center gap-2 text-xs tracking-widest" style={{ color: "#C9C2B4" }}>
          <span>入居時チェック</span>
          <span style={{ opacity: 0.5 }}>／</span>
          <span>MOVE-IN INSPECTION</span>
        </div>
        <h1 className="mt-4 text-2xl font-bold leading-tight">{unit.property.name}</h1>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-3xl font-bold" style={{ fontFamily: MONO }}>
            {roomNum}
          </span>
          <span className="text-sm" style={{ color: "#C9C2B4" }}>
            号室{unit.layoutType ? `・${unit.layoutType}` : ""}
          </span>
        </div>
        <p className="mt-1 text-xs" style={{ color: "#9AA0A0" }}>
          貸主：{unit.property.lessor}
        </p>
      </div>

      <div className="-mt-4 px-5">
        <div className="flex gap-3 rounded-2xl p-4" style={{ background: C.hankoTint, border: `1px solid ${C.line}` }}>
          <ShieldCheck size={20} style={{ color: C.hanko, flexShrink: 0, marginTop: 2 }} />
          <div className="text-sm leading-relaxed">
            <p className="font-bold" style={{ color: C.hankoDeep }}>
              報告した箇所は、退去時の原状回復の対象外になります。
            </p>
            <p className="mt-1" style={{ color: C.inkSoft }}>
              入居時からあるキズや汚れを記録しておくと、退去時にあなたの負担にならずに済みます。気づいた点は遠慮なく残しましょう。
            </p>
          </div>
        </div>
      </div>

      <div className="px-5 pb-4 pt-6">
        <SectionLabel>まず、あなたの情報を入力</SectionLabel>
        <div className="mt-3 space-y-3">
          <Field label="氏名" required>
            <input
              value={resident.name}
              onChange={(e) => setResident({ ...resident, name: e.target.value })}
              placeholder="山田 太郎"
              className="w-full rounded-xl px-3 py-3 text-base outline-none"
              style={inputStyle}
            />
          </Field>
          <Field label="連絡先電話番号">
            <input
              value={resident.phone}
              inputMode="tel"
              onChange={(e) => setResident({ ...resident, phone: e.target.value })}
              placeholder="090-0000-0000"
              className="w-full rounded-xl px-3 py-3 text-base outline-none"
              style={{ ...inputStyle, fontFamily: MONO }}
            />
          </Field>
          <Field label="確認日" required>
            <input
              type="date"
              value={resident.date}
              onChange={(e) => setResident({ ...resident, date: e.target.value })}
              className="w-full rounded-xl px-3 py-3 text-base outline-none"
              style={{ ...inputStyle, fontFamily: MONO }}
            />
          </Field>
        </div>
      </div>

      <div className="mt-auto px-5 pb-7 pt-3">
        <p className="mb-3 flex items-center gap-1.5 text-xs" style={{ color: C.inkSoft }}>
          <Info size={13} /> ご契約開始後2週間以内のご提出をお願いします。
        </p>
        <PrimaryButton disabled={!canStart} onClick={onStart}>
          部屋の確認をはじめる <ChevronRight size={18} />
        </PrimaryButton>
      </div>
    </div>
  );
}

/* --------------------------- 間取りマップ --------------------------- */

function MapScreen({
  areas,
  visited,
  reports,
  doneCount,
  total,
  onOpen,
  onBack,
  onReview,
}: {
  areas: AreaConfig[];
  visited: VisitedByArea;
  reports: ReportsByArea;
  doneCount: number;
  total: number;
  onOpen: (id: string) => void;
  onBack: () => void;
  onReview: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <TopBar title="どこを確認しますか？" onBack={onBack} />

      <div className="px-5 pt-3">
        <div className="flex items-center justify-between">
          <div className="text-sm" style={{ color: C.inkSoft }}>
            部屋をタップして、キズ・汚れを記録します
          </div>
          <div className="text-sm font-bold" style={{ fontFamily: MONO }}>
            <span style={{ color: doneCount === total ? C.moss : C.ink }}>{doneCount}</span>
            <span style={{ color: C.inkSoft }}> / {total}</span>
          </div>
        </div>
        <ProgressBar value={doneCount} max={total} />
      </div>

      <div className="px-4 pb-2 pt-3">
        <FloorPlan areas={areas} visited={visited} reports={reports} onOpen={onOpen} />
      </div>

      <div className="px-5 pb-4">
        <div className="grid grid-cols-2 gap-2">
          {areas.map((a) => {
            const cnt = (reports[a.id] || []).length;
            const done = !!visited[a.id];
            return (
              <button
                key={a.id}
                onClick={() => onOpen(a.id)}
                className="focus-ring flex items-center justify-between rounded-xl px-3 py-2.5 text-left"
                style={{ background: C.card, border: `1px solid ${done ? C.moss : C.line}` }}
              >
                <span>
                  <span className="text-sm font-semibold">{a.name}</span>
                  {a.sub && (
                    <span className="ml-1 text-xs" style={{ color: C.inkSoft }}>
                      {a.sub}
                    </span>
                  )}
                </span>
                {done ? (
                  <span className="flex items-center gap-1 text-xs font-bold" style={{ color: C.moss }}>
                    <Check size={14} />
                    {cnt > 0 ? `${cnt}件` : "済"}
                  </span>
                ) : (
                  <ChevronRight size={16} style={{ color: C.inkSoft }} />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className="mt-auto px-5 pb-7 pt-3"
        style={{ background: `linear-gradient(to top, ${C.paper}, transparent)` }}
      >
        <PrimaryButton onClick={onReview}>
          内容を確認する <ChevronRight size={18} />
        </PrimaryButton>
      </div>
    </div>
  );
}

/* ---------------------------- 確認・送信 ---------------------------- */

function Review({
  unit,
  areas,
  resident,
  visited,
  reports,
  doneCount,
  total,
  reportCount,
  error,
  onBack,
  onEditArea,
  onSend,
}: {
  unit: Unit;
  areas: AreaConfig[];
  resident: Resident;
  visited: VisitedByArea;
  reports: ReportsByArea;
  doneCount: number;
  total: number;
  reportCount: number;
  error: string | null;
  onBack: () => void;
  onEditArea: (id: string) => void;
  onSend: () => void;
}) {
  const canSend = resident.name.trim() && resident.date.trim();
  const allDone = doneCount === total;

  return (
    <div className="flex flex-1 flex-col">
      <TopBar title="内容の確認" onBack={onBack} />

      <div className="flex-1 overflow-y-auto px-5 py-4">
        <div className="rounded-2xl p-4" style={{ background: C.card, border: `1px solid ${C.line}` }}>
          <div className="grid grid-cols-3 gap-y-2 text-sm">
            <Kv k="氏名" v={resident.name || "—"} />
            <Kv k="電話" v={resident.phone || "—"} mono />
            <Kv k="確認日" v={resident.date || "—"} mono />
          </div>
          <div
            className="mt-3 flex items-center justify-between pt-3 text-sm"
            style={{ borderTop: `1px solid ${C.line}` }}
          >
            <span style={{ color: C.inkSoft }}>物件</span>
            <span className="font-semibold">
              {unit.property.name} {unit.roomLabel}
            </span>
          </div>
        </div>

        <div className="mt-4 flex gap-3">
          <Stat n={`${doneCount}/${total}`} label="確認した部屋" tone={allDone ? "moss" : "ink"} />
          <Stat n={reportCount} label="報告した件数" tone="hanko" />
        </div>

        <div className="mt-5 space-y-3">
          {areas.map((a) => {
            const rs = reports[a.id] || [];
            const done = !!visited[a.id];
            return (
              <div key={a.id} className="overflow-hidden rounded-2xl" style={{ background: C.card, border: `1px solid ${C.line}` }}>
                <div className="flex items-center justify-between px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{a.name}</span>
                    {a.sub && (
                      <span className="text-xs" style={{ color: C.inkSoft }}>
                        {a.sub}
                      </span>
                    )}
                    {done ? (
                      rs.length > 0 ? (
                        <Tag tone="hanko">{rs.length}件の報告</Tag>
                      ) : (
                        <Tag tone="moss">異常なし</Tag>
                      )
                    ) : (
                      <Tag tone="warn">未確認</Tag>
                    )}
                  </div>
                  <button
                    onClick={() => onEditArea(a.id)}
                    className="focus-ring rounded-lg px-2 py-1 text-xs font-semibold"
                    style={{ color: C.hanko }}
                  >
                    編集
                  </button>
                </div>
                {rs.length > 0 && (
                  <div className="space-y-2 px-4 pb-3" style={{ borderTop: `1px solid ${C.line}`, paddingTop: 10 }}>
                    {rs.map((r) => (
                      <div key={r.id} className="flex gap-3">
                        {r.photos[0] && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={r.photos[0].url}
                            alt=""
                            className="h-14 w-14 rounded-lg object-cover"
                            style={{ border: `1px solid ${C.line}`, flexShrink: 0 }}
                          />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap gap-1">
                            {r.point && <Tag tone="ink">{r.point}</Tag>}
                            {r.symptoms.map((s) => (
                              <Tag key={s} tone="hanko">
                                {s}
                              </Tag>
                            ))}
                          </div>
                          {r.comment && (
                            <p className="mt-1 truncate text-sm" style={{ color: C.inkSoft }}>
                              {r.comment}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {!allDone && (
          <p className="mt-4 flex items-start gap-1.5 text-xs" style={{ color: C.inkSoft }}>
            <Info size={13} style={{ flexShrink: 0, marginTop: 1 }} />
            未確認の部屋があります。このまま送信もできますが、全部屋を見てからの提出をおすすめします。
          </p>
        )}
      </div>

      <div className="px-5 pb-7 pt-3" style={{ background: `linear-gradient(to top, ${C.paper}, transparent)` }}>
        {error && (
          <p className="mb-2 text-xs" style={{ color: C.hanko }}>
            {error}
          </p>
        )}
        {!canSend && (
          <p className="mb-2 text-xs" style={{ color: C.hanko }}>
            ※ 氏名と確認日の入力が必要です
          </p>
        )}
        <PrimaryButton disabled={!canSend} onClick={onSend}>
          <Send size={17} /> {unit.property.lessor}に送信する
        </PrimaryButton>
      </div>
    </div>
  );
}

function SendingOverlay() {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: "rgba(20,22,26,0.45)" }}
    >
      <div className="rounded-2xl px-6 py-5 text-center" style={{ background: C.paper }}>
        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-t-transparent" style={{ borderColor: `${C.hanko} transparent ${C.hanko} ${C.hanko}` }} />
        <p className="text-sm font-semibold">送信しています…</p>
      </div>
    </div>
  );
}

/* ------------------------------ 完了 ------------------------------ */

function Done({
  unit,
  resident,
  reportCount,
  doneCount,
  total,
  onReset,
}: {
  unit: Unit;
  resident: Resident;
  reportCount: number;
  doneCount: number;
  total: number;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="stamp-in relative" style={{ width: 128, height: 128 }}>
        <div
          className="absolute inset-0 flex flex-col items-center justify-center rounded-full"
          style={{ border: `4px solid ${C.hanko}`, color: C.hanko }}
        >
          <span className="text-3xl font-bold leading-none">提出</span>
          <span className="text-3xl font-bold leading-none">済</span>
        </div>
      </div>

      <h2 className="mt-8 text-xl font-bold">提出が完了しました</h2>
      <p className="mt-2 max-w-xs text-sm" style={{ color: C.inkSoft }}>
        {resident.name ? `${resident.name} 様、` : ""}入居時チェックの内容を{unit.property.lessor}へお送りしました。控えは登録の連絡先にお送りします。
      </p>

      <div className="mt-6 flex gap-3">
        <Stat n={`${doneCount}/${total}`} label="確認した部屋" tone="moss" />
        <Stat n={reportCount} label="報告した件数" tone="hanko" />
      </div>

      <div className="mt-8 max-w-xs rounded-xl px-4 py-3 text-left text-xs" style={{ background: C.wash, color: C.inkSoft }}>
        <p className="flex items-center gap-1.5 font-semibold" style={{ color: C.ink }}>
          <Stamp size={13} /> 保存先について
        </p>
        <p className="mt-1">写真とデータは Supabase に保存され、管理会社の一覧画面（/admin）に届きます。</p>
      </div>

      <button
        onClick={onReset}
        className="focus-ring mt-6 rounded-lg px-3 py-2 text-sm font-semibold"
        style={{ color: C.hanko }}
      >
        最初からやり直す
      </button>
    </div>
  );
}
