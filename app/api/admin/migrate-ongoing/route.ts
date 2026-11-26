import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/session";
import { createOngoingEndDate, isMultiDayOrOngoing, ONGOING_END_YEAR } from "@/lib/booking/monthly";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/migrate-ongoing
 * Migrates all CONFIRMED/CHECKED_IN bookings to the ongoing (2099) model.
 * Updates endsAt to year 2099 based on the original shift duration.
 */
export async function POST(req: Request) {
  try {
    await requireAdmin();

    // Find all active bookings that are NOT already ongoing (endsAt < 2099)
    const bookings = await prisma.booking.findMany({
      where: {
        status: { in: ["CONFIRMED", "CHECKED_IN"] },
      },
    });

    const toMigrate = bookings.filter(
      (b) => !isMultiDayOrOngoing(b.startsAt, b.endsAt) || b.endsAt.getFullYear() < ONGOING_END_YEAR
    );

    let migrated = 0;
    for (const booking of toMigrate) {
      // Calculate duration from original booking
      const durationMs = booking.endsAt.getTime() - booking.startsAt.getTime();
      const durationHours = Math.max(1, Math.round(durationMs / (1000 * 60 * 60)));

      // Create a new ongoing endsAt
      const newEndsAt = createOngoingEndDate(booking.startsAt, durationHours);

      await prisma.booking.update({
        where: { id: booking.id },
        data: { endsAt: newEndsAt },
      });
      migrated++;
    }

    return NextResponse.json({
      success: true,
      total: bookings.length,
      migrated,
      message: `Migrated ${migrated} booking(s) to ongoing model.`,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: error instanceof Error ? error.message : "Migration failed" } },
      { status: 500 }
    );
  }
}

/**
 * GET /api/admin/migrate-ongoing
 * Returns a dry-run preview of what would be migrated.
 */
export async function GET(req: Request) {
  try {
    await requireAdmin();

    const bookings = await prisma.booking.findMany({
      where: {
        status: { in: ["CONFIRMED", "CHECKED_IN"] },
      },
      select: {
        id: true,
        reference: true,
        startsAt: true,
        endsAt: true,
        status: true,
      },
    });

    const toMigrate = bookings.filter(
      (b) => !isMultiDayOrOngoing(b.startsAt, b.endsAt) || b.endsAt.getFullYear() < ONGOING_END_YEAR
    );

    return NextResponse.json({
      total: bookings.length,
      needsMigration: toMigrate.length,
      alreadyOngoing: bookings.length - toMigrate.length,
      preview: toMigrate.slice(0, 10).map((b) => ({
        reference: b.reference,
        status: b.status,
        currentStartsAt: b.startsAt.toISOString(),
        currentEndsAt: b.endsAt.toISOString(),
        startHour: b.startsAt.getHours(),
        endHour: b.endsAt.getHours(),
      })),
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: error instanceof Error ? error.message : "Failed to preview" } },
      { status: 500 }
    );
  }
}
