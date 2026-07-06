"use client";

import { C } from "@/lib/tokens";
import type { AreaConfig } from "@/lib/areas";
import type { ReportsByArea, VisitedByArea } from "@/lib/types";
import { Legend } from "./ui";

const FONT =
  '"Hiragino Kaku Gothic ProN","Hiragino Sans","Noto Sans JP",Meiryo,system-ui,sans-serif';
const MONO = '"SFMono-Regular",ui-monospace,"DejaVu Sans Mono",monospace';

export function FloorPlan({
  areas,
  visited,
  reports,
  onOpen,
}: {
  areas: AreaConfig[];
  visited: VisitedByArea;
  reports: ReportsByArea;
  onOpen: (id: string) => void;
}) {
  return (
    <div className="rounded-2xl p-3" style={{ background: C.card, border: `1px solid ${C.line}` }}>
      <svg viewBox="0 0 300 412" width="100%" role="group" aria-label="間取り図">
        <rect x="10" y="10" width="280" height="392" rx="6" fill="none" stroke={C.line} strokeWidth="2" />
        {areas.map((a) => {
          const [x, y, w, h] = a.geo;
          const done = !!visited[a.id];
          const cnt = (reports[a.id] || []).length;
          const fill = cnt > 0 ? C.hankoTint : done ? C.mossTint : C.wash;
          const stroke = cnt > 0 ? C.hanko : done ? C.moss : "#D8D0BF";
          const short = h < 46;
          const rot = a.rot ?? 0;
          return (
            <g
              key={a.id}
              transform={rot ? `rotate(${rot} ${x + w / 2} ${y + h / 2})` : undefined}
              onClick={() => onOpen(a.id)}
              className="fp-room"
              style={{ cursor: "pointer" }}
              tabIndex={0}
              role="button"
              aria-label={`${a.name}を確認`}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onOpen(a.id)}
            >
              <rect x={x} y={y} width={w} height={h} rx="4" fill={fill} stroke={stroke} strokeWidth="1.5" />
              <text
                x={x + w / 2}
                y={y + (short ? h / 2 + 4 : h / 2 - 2)}
                textAnchor="middle"
                fontSize={a.id === "ldk" ? 16 : 13}
                fontWeight="700"
                fill={C.ink}
                style={{ fontFamily: FONT }}
              >
                {a.name}
              </text>
              {a.sub && !short && (
                <text
                  x={x + w / 2}
                  y={y + h / 2 + 14}
                  textAnchor="middle"
                  fontSize="10"
                  fill={C.inkSoft}
                  style={{ fontFamily: MONO }}
                >
                  {a.sub}
                </text>
              )}
              {done && cnt === 0 && (
                <g transform={`translate(${x + w - 15},${y + 15})`}>
                  <circle r="9" fill="none" stroke={C.moss} strokeWidth="1.4" opacity="0.9" />
                  <text textAnchor="middle" y="3.5" fontSize="9" fontWeight="700" fill={C.moss} style={{ fontFamily: FONT }}>
                    済
                  </text>
                </g>
              )}
              {cnt > 0 && (
                <g transform={`translate(${x + w - 14},${y + 14})`}>
                  <circle r="10" fill={C.hanko} />
                  <text textAnchor="middle" y="4" fontSize="11" fontWeight="700" fill="#fff" style={{ fontFamily: MONO }}>
                    {cnt}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 pt-2 text-xs" style={{ color: C.inkSoft }}>
        <Legend color={C.wash} border="#D8D0BF" label="未確認" />
        <Legend color={C.mossTint} border={C.moss} label="確認済み（異常なし）" />
        <Legend color={C.hankoTint} border={C.hanko} label="報告あり" />
      </div>
    </div>
  );
}
