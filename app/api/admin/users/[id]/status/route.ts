import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;
    const body = await req.json();
    const { status } = body;

    if (!["ACTIVE", "SUSPENDED"].includes(status)) {
      return NextResponse.json(
        { error: { message: "Invalid status. Must be ACTIVE or SUSPENDED." } },
        { status: 400 }
      );
    }

    const targetUser = await prisma.user.findUnique({
      where: { id },
    });

    if (!targetUser) {
      return NextResponse.json(
        { error: { message: "User not found." } },
        { status: 404 }
      );
    }

    if (targetUser.role === "ADMIN") {
      return NextResponse.json(
        { error: { message: "Cannot modify status of administrator account." } },
        { status: 403 }
      );
    }

    // Update user status and increment sessionVersion so any existing session cookie is immediately revoked!
    const updated = await prisma.user.update({
      where: { id },
      data: {
        status,
        sessionVersion: { increment: 1 },
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        status: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: status === "SUSPENDED" ? "USER_SUSPEND" : "USER_ACTIVATE",
        targetType: "USER",
        targetId: id,
        details: `${status === "SUSPENDED" ? "Suspended" : "Reactivated"} student ${targetUser.fullName} (${targetUser.email}). Active sessions revoked.`,
      },
    });

    return NextResponse.json({ success: true, user: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to update user status";
    return NextResponse.json({ error: { message: msg } }, { status: 400 });
  }
}
