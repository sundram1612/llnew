import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { createBookingSchema } from "@/lib/validation/booking";
import { createBookingService } from "@/lib/booking/service";
import { createOngoingEndDate } from "@/lib/booking/monthly";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await req.json();

    const parsed = createBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid booking data" } },
        { status: 400 }
      );
    }

    const { resourceId, date, startHour, startMinute, durationHours, notes } = parsed.data;

    // Calculate start Date object (Day 1)
    const [year, month, day] = date.split("-").map(Number);
    const startsAt = new Date(year, month - 1, day, startHour, startMinute, 0, 0);

    // Reserved ongoing everyday until removed by student or admin
    const endsAt = createOngoingEndDate(startsAt, durationHours);
    const endHour = (startHour + durationHours) % 24;

    const shiftNotes = `Assigned Shift (${startHour.toString().padStart(2, "0")}:00 - ${endHour.toString().padStart(2, "0")}:00 Daily • Ongoing)`;
    const combinedNotes = notes?.trim() ? `${notes.trim()} | ${shiftNotes}` : shiftNotes;

    const booking = await createBookingService({
      userId: user.id,
      resourceId,
      startsAt,
      endsAt,
      notes: combinedNotes,
      source: user.role === "ADMIN" ? "ADMIN" : "WEB",
    });

    return NextResponse.json({ success: true, booking });
  } catch (error: unknown) {
    console.error("Booking creation error:", error);
    return NextResponse.json(
      { error: { code: "BOOKING_FAILED", message: error instanceof Error ? error.message : "Failed to create booking" } },
      { status: 400 }
    );
  }
}

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(req.url);
    const scope = searchParams.get("scope"); // upcoming | past | all

    const whereClause: Record<string, unknown> = {
      userId: user.id,
    };

    if (scope === "upcoming") {
      whereClause.status = { in: ["CONFIRMED", "CHECKED_IN"] };
    } else if (scope === "past") {
      whereClause.status = { in: ["COMPLETED", "CANCELLED", "NO_SHOW"] };
    }

    const bookings = await prisma.booking.findMany({
      where: whereClause,
      include: {
        resource: {
          include: { zone: true },
        },
      },
      orderBy: { startsAt: scope === "upcoming" ? "asc" : "desc" },
    });

    return NextResponse.json(
      { bookings },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        },
      }
    );
  } catch (error: unknown) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Please log in to view bookings" } },
      { status: 401 }
    );
  }
}
