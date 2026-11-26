import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;
    const body = await req.json();
    const { action, reason } = body; // action: "CHECK_IN" | "CANCEL"

    if (!["CHECK_IN", "CANCEL"].includes(action)) {
      return NextResponse.json(
        { error: { message: "Invalid action. Must be CHECK_IN or CANCEL." } },
        { status: 400 }
      );
    }

    const booking = await prisma.booking.findUnique({
      where: { id },
      include: {
        user: true,
        resource: { include: { zone: true } },
      },
    });

    if (!booking) {
      return NextResponse.json(
        { error: { message: "Booking not found." } },
        { status: 404 }
      );
    }

    let updated;
    const now = new Date();

    if (action === "CHECK_IN") {
      updated = await prisma.booking.update({
        where: { id },
        data: {
          status: "CHECKED_IN",
          checkedInAt: now,
          notes: booking.notes ? `${booking.notes} | Desk Checked-In by Staff` : "Desk Checked-In by Staff",
        },
      });

      await prisma.auditLog.create({
        data: {
          actorId: admin.id,
          action: "CHECK_IN",
          targetType: "BOOKING",
          targetId: booking.id,
          details: `Admin desk override check-in for ${booking.user.fullName} on seat ${booking.resource.code}`,
        },
      });
    } else {
      updated = await prisma.booking.update({
        where: { id },
        data: {
          status: "CANCELLED",
          cancelledAt: now,
          cancelledBy: admin.id,
          notes: reason ? `${booking.notes ? booking.notes + " | " : ""}Admin Override Cancel: ${reason}` : (booking.notes ? `${booking.notes} | Admin Cancelled` : "Admin Cancelled"),
        },
      });

      await prisma.auditLog.create({
        data: {
          actorId: admin.id,
          action: "CANCEL_BOOKING",
          targetType: "BOOKING",
          targetId: booking.id,
          details: `Admin staff cancelled booking ${booking.reference} for seat ${booking.resource.code}. Reason: ${reason || "Desk staff action"}`,
        },
      });
    }

    return NextResponse.json({ success: true, booking: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Override action failed";
    return NextResponse.json({ error: { message: msg } }, { status: 400 });
  }
}
