import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  createSessionToken,
  hashPassword,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  verifyPassword,
  generateRandomToken,
} from "@/lib/auth";

const loginSchema = z.object({
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Password is required." }, { status: 400 });
    }

    let profile = await prisma.userProfile.findUnique({ where: { id: "default" } });
    const envPassword = process.env.APP_PASSWORD || "lifter";

    if (!profile) {
      profile = await prisma.userProfile.create({
        data: {
          id: "default",
          passwordHash: hashPassword(envPassword),
          healthSyncToken:
            process.env.HEALTH_SYNC_TOKEN &&
            !process.env.HEALTH_SYNC_TOKEN.startsWith("replace-with-")
              ? process.env.HEALTH_SYNC_TOKEN
              : generateRandomToken(24),
        },
      });
    } else if (!profile.passwordHash) {
      profile = await prisma.userProfile.update({
        where: { id: "default" },
        data: { passwordHash: hashPassword(envPassword) },
      });
    }

    const ok = verifyPassword(parsed.data.password, profile.passwordHash);
    if (!ok) {
      return NextResponse.json({ error: "Invalid password." }, { status: 401 });
    }

    const token = createSessionToken(profile.id);
    const res = NextResponse.json({ ok: true, displayName: profile.displayName });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production" && req.nextUrl.protocol === "https:",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Login failed." }, { status: 500 });
  }
}
