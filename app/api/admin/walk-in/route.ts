import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { createBookingService } from "@/lib/booking/service";
import { createOngoingEndDate } from "@/lib/booking/monthly";

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();

    const {
      resourceId,
      startsAt,
      endsAt,
      durationHours: rawDurationHours,
      studentName,
      studentEmail,
      studentId,
      password,
      notes,
      autoCheckIn = true,
    } = body;

    if (!resourceId || !startsAt || (!endsAt && !rawDurationHours) || !studentName || !studentEmail || !studentId?.trim()) {
      return NextResponse.json(
        { error: { message: "Seat, shift time, student name, student email, and Student ID are required." } },
        { status: 400 }
      );
    }

    const startDate = new Date(startsAt);
    const durationHours =
      typeof rawDurationHours === "number" && rawDurationHours >= 1
        ? Math.round(rawDurationHours)
        : Math.max(1, Math.round((new Date(endsAt).getTime() - startDate.getTime()) / (3600 * 1000))) || 4;
    // Set as ongoing assigned shift until removed
    const endDate = createOngoingEndDate(startDate, durationHours);

    // 1. Locate or create student account
    const cleanEmail = studentEmail.trim().toLowerCase();
    const cleanStudentId = studentId.trim();

    let targetUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email: cleanEmail },
          { studentId: { equals: cleanStudentId, mode: "insensitive" } },
        ],
      },
    });

    if (!targetUser) {
      if (!password || typeof password !== "string" || password.length < 6) {
        return NextResponse.json(
          { error: { message: "Password (at least 6 characters) is required for new student credentials." } },
          { status: 400 }
        );
      }

      const passwordHash = await hashPassword(password);

      targetUser = await prisma.user.create({
        data: {
          email: cleanEmail,
          fullName: studentName.trim(),
          studentId: cleanStudentId,
          passwordHash,
          role: "STUDENT",
          status: "ACTIVE",
        },
      });
    } else if (!targetUser.studentId) {
      const idTaken = await prisma.user.findFirst({
        where: { studentId: { equals: cleanStudentId, mode: "insensitive" } },
      });
      if (!idTaken) {
        targetUser = await prisma.user.update({
          where: { id: targetUser.id },
          data: { studentId: cleanStudentId },
        });
      }
    }

    // 2. Create the booking through booking service
    const booking = await createBookingService({
      userId: targetUser.id,
      resourceId,
      startsAt: startDate,
      endsAt: endDate,
      notes: notes?.trim() || "Walk-in desk booking",
      source: "WALK_IN",
    });

    // 3. Auto check-in if student is physically at the desk
    let finalBooking = booking;
    if (autoCheckIn) {
      finalBooking = await prisma.booking.update({
        where: { id: booking.id },
        data: {
          status: "CHECKED_IN",
          checkedInAt: new Date(),
        },
        include: {
          resource: { include: { zone: true } },
          user: true,
        },
      });
    }

    // 4. Audit Log
    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: "CREATE_BOOKING",
        targetType: "BOOKING",
        targetId: booking.id,
        details: `Walk-in reservation at desk for ${targetUser.fullName} (${targetUser.email}) on seat ${booking.resource.code}. Auto-checked-in: ${autoCheckIn}`,
      },
    });

    return NextResponse.json({ success: true, booking: finalBooking });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to create walk-in booking";
    return NextResponse.json({ error: { message: msg } }, { status: 400 });
  }
}
