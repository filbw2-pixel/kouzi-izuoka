import { NextResponse } from "next/server";
import { analyzeInspectionPhoto } from "@/lib/ai/analyzePhoto";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_BYTES = 8 * 1024 * 1024; // 8MB

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "リクエストの形式が不正です" }, { status: 400 });
  }

  const photo = form.get("photo");
  const areaName = String(form.get("areaName") ?? "");
  let points: string[] = [];
  try {
    const p = form.get("points");
    if (typeof p === "string") points = JSON.parse(p);
  } catch {
    points = [];
  }
  let symptoms: string[] = [];
  try {
    const sy = form.get("symptoms");
    if (typeof sy === "string") symptoms = JSON.parse(sy);
  } catch {
    symptoms = [];
  }

  if (!(photo instanceof File)) {
    return NextResponse.json({ error: "写真がありません" }, { status: 400 });
  }
  if (photo.size > MAX_BYTES) {
    return NextResponse.json({ error: "画像サイズが大きすぎます（8MBまで）" }, { status: 413 });
  }

  const mimeType = photo.type || "image/jpeg";
  const base64 = Buffer.from(await photo.arrayBuffer()).toString("base64");

  try {
    const analysis = await analyzeInspectionPhoto({ base64, mimeType, areaName, points, symptoms });
    return NextResponse.json(analysis);
  } catch (e) {
    const message = e instanceof Error ? e.message : "AI分析に失敗しました";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
