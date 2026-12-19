import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser, createSession } from "@/lib/auth/session";

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(80, "Full name is too long"),
  phone: z.string().trim().max(20, "Phone number is too long").optional().or(z.literal("")),
});

export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const parsed = updateProfileSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid input" } },
        { status: 400 }
      );
    }

    const cleanName = parsed.data.fullName.trim();
    const cleanPhone = parsed.data.phone ? parsed.data.phone.trim() : null;

    // Strictly update ONLY fullName and phone — email and studentId cannot be changed here
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        fullName: cleanName,
        phone: cleanPhone || null,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        studentId: true,
        phone: true,
        role: true,
        sessionVersion: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: "UPDATE_PROFILE",
        targetType: "USER",
        targetId: user.id,
        details: `Updated profile name to "${cleanName}"${cleanPhone ? ` and phone to "${cleanPhone}"` : ""}`,
      },
    });

    // Refresh session cookie so cached fullName matches immediately
    await createSession({
      userId: updated.id,
      email: updated.email,
      role: updated.role,
      fullName: updated.fullName,
      studentId: updated.studentId,
      sessionVersion: updated.sessionVersion,
    });

    return NextResponse.json({
      success: true,
      user: {
        id: updated.id,
        email: updated.email,
        fullName: updated.fullName,
        studentId: updated.studentId,
        phone: updated.phone,
        role: updated.role,
      },
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Please sign in to update your profile." } },
        { status: 401 }
      );
    }
    console.error("Profile update error:", error);
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: "Failed to update profile." } },
      { status: 500 }
    );
  }
}
