import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();

    const resources = await prisma.resource.findMany({
      include: {
        zone: true,
      },
      orderBy: [
        { zone: { sortOrder: "asc" } },
        { code: "asc" },
      ],
    });

    return NextResponse.json({ resources });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unauthorized";
    return NextResponse.json({ error: { message: msg } }, { status: 401 });
  }
}
