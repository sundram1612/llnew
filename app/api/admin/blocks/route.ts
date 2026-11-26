import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();

    const now = new Date();
    // Return blocks that haven't ended yet (or ended in last 24h)
    const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const blocks = await prisma.resourceBlock.findMany({
      where: {
        endsAt: { gte: cutoff },
      },
      include: {
        resource: {
          include: {
            zone: true,
          },
        },
      },
      orderBy: { startsAt: "asc" },
    });

    return NextResponse.json({ blocks });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unauthorized";
    return NextResponse.json(
      { error: { code: msg === "FORBIDDEN" ? "FORBIDDEN" : "UNAUTHORIZED", message: msg } },
      { status: msg === "FORBIDDEN" ? 403 : 401 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();

    const { resourceId, reason, startsAt, endsAt } = body;

    if (!resourceId || !reason || !startsAt || !endsAt) {
      return NextResponse.json(
        { error: { message: "Resource, reason, startsAt, and endsAt are required." } },
        { status: 400 }
      );
    }

    const startDate = new Date(startsAt);
    const endDate = new Date(endsAt);

    if (endDate <= startDate) {
      return NextResponse.json(
        { error: { message: "End time must be after start time." } },
        { status: 400 }
      );
    }

    const resource = await prisma.resource.findUnique({
      where: { id: resourceId },
      include: { zone: true },
    });

    if (!resource) {
      return NextResponse.json(
        { error: { message: "Selected seat not found." } },
        { status: 404 }
      );
    }

    // Check for conflicting student bookings
    const conflictingBookings = await prisma.booking.findMany({
      where: {
        resourceId,
        status: { in: ["CONFIRMED", "CHECKED_IN"] },
        startsAt: { lt: endDate },
        endsAt: { gt: startDate },
      },
      include: { user: true },
    });

    if (conflictingBookings.length > 0) {
      return NextResponse.json(
        {
          error: {
            message: `Seat ${resource.code} has ${conflictingBookings.length} active student booking(s) during this window. Cancel or relocate them first before placing under maintenance.`,
          },
        },
        { status: 409 }
      );
    }

    const block = await prisma.resourceBlock.create({
      data: {
        resourceId,
        reason: reason.trim(),
        startsAt: startDate,
        endsAt: endDate,
        createdBy: admin.email,
      },
      include: {
        resource: {
          include: { zone: true },
        },
      },
    });

    // Write audit log
    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: "CREATE_BLOCK",
        targetType: "RESOURCE",
        targetId: resourceId,
        details: `Placed seat ${resource.code} (${resource.zone.name}) under maintenance from ${startDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} to ${endDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Reason: ${reason.trim()}`,
      },
    });

    return NextResponse.json({ success: true, block });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to create maintenance block";
    return NextResponse.json(
      { error: { message: msg } },
      { status: 400 }
    );
  }
}
