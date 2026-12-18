import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ensureLibraryBootstrapped } from "@/lib/db/bootstrap";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureLibraryBootstrapped();
    const [locations, resources] = await Promise.all([
      prisma.location.count(),
      prisma.resource.count({ where: { status: "ACTIVE" } }),
    ]);
    return NextResponse.json({
      ok: true,
      db: "connected",
      locations,
      activeSeats: resources,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, db: "error", message: error instanceof Error ? error.message : "Database unreachable" },
      { status: 500 }
    );
  }
}
