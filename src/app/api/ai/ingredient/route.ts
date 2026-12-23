import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { estimateIngredientByName } from "@/lib/gemini";

const schema = z.object({
  name: z.string().min(2).max(160),
  barcode: z.string().max(64).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please enter an ingredient or product name." }, { status: 400 });
    }
    const estimate = await estimateIngredientByName(parsed.data.name, parsed.data.barcode);
    return NextResponse.json({ estimate });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gemini ingredient lookup failed.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
