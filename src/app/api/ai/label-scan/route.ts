import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { scanNutritionLabel } from "@/lib/gemini";

const schema = z.object({
  imageBase64: z.string().min(20),
  mimeType: z.string().default("image/jpeg"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid image payload." }, { status: 400 });
    }
    const cleanBase64 = parsed.data.imageBase64.replace(/^data:[^;]+;base64,/, "");
    const estimate = await scanNutritionLabel(cleanBase64, parsed.data.mimeType);
    return NextResponse.json({ estimate });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gemini label scan failed.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
