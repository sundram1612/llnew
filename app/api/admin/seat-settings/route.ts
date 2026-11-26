import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/session";

export async function GET() {
  try {
    const settings = (prisma as unknown as { appSetting?: { findMany: () => Promise<Array<{ key: string; value: string }>> } })
      .appSetting?.findMany
      ? await (prisma as unknown as { appSetting: { findMany: () => Promise<Array<{ key: string; value: string }>> } }).appSetting.findMany()
      : [
          { key: "visible_seats_boys", value: "45" },
          { key: "visible_seats_girls", value: "45" },
        ];

    const boysLimit = parseInt(settings.find((s) => s.key === "visible_seats_boys")?.value || "45", 10);
    const girlsLimit = parseInt(settings.find((s) => s.key === "visible_seats_girls")?.value || "45", 10);

    return NextResponse.json({
      boysLimit,
      girlsLimit,
      totalVisible: boysLimit + girlsLimit,
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to load settings" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();
    const { boysLimit, girlsLimit } = body;

    const bLimit = Math.max(1, Math.min(50, parseInt(boysLimit || "45", 10)));
    const gLimit = Math.max(1, Math.min(50, parseInt(girlsLimit || "45", 10)));

    const activeBoysCodes = Array.from({ length: bLimit }, (_, i) => `B-${(i + 1).toString().padStart(2, "0")}`);
    const activeGirlsCodes = Array.from({ length: gLimit }, (_, i) => `G-${(i + 1).toString().padStart(2, "0")}`);

    const operations: any[] = [];

    // Update settings if appSetting model is available
    if ((prisma as any).appSetting?.upsert) {
      operations.push(
        prisma.appSetting.upsert({
          where: { key: "visible_seats_boys" },
          update: { value: bLimit.toString() },
          create: { key: "visible_seats_boys", value: bLimit.toString() },
        }),
        prisma.appSetting.upsert({
          where: { key: "visible_seats_girls" },
          update: { value: gLimit.toString() },
          create: { key: "visible_seats_girls", value: gLimit.toString() },
        })
      );
    }

    // Update resource status by seat codes
    operations.push(
      prisma.resource.updateMany({
        where: { code: { in: activeBoysCodes } },
        data: { status: "ACTIVE" },
      }),
      prisma.resource.updateMany({
        where: { code: { startsWith: "B-", notIn: activeBoysCodes } },
        data: { status: "ARCHIVED" },
      }),
      prisma.resource.updateMany({
        where: { code: { in: activeGirlsCodes } },
        data: { status: "ACTIVE" },
      }),
      prisma.resource.updateMany({
        where: { code: { startsWith: "G-", notIn: activeGirlsCodes } },
        data: { status: "ARCHIVED" },
      }),
      prisma.auditLog.create({
        data: {
          actorId: admin.id,
          action: "UPDATE_SEAT_CONFIG",
          targetType: "SETTING",
          targetId: "visible_seats",
          details: `Updated visible seats: Boys=${bLimit}, Girls=${gLimit}, Total=${bLimit + gLimit}`,
        },
      })
    );

    await prisma.$transaction(operations);

    return NextResponse.json({
      success: true,
      boysLimit: bLimit,
      girlsLimit: gLimit,
      totalVisible: bLimit + gLimit,
    });
  } catch (error: unknown) {
    console.error("Failed to update seat settings:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update seat settings" },
      { status: 400 }
    );
  }
}
