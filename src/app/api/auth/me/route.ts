import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  const profile = await prisma.userProfile.findUnique({
    where: { id: session.sub },
    select: { id: true, displayName: true, themeMode: true },
  });
  return NextResponse.json({ authenticated: true, profile });
}
