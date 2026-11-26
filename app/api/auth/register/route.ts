import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { registerSchema } from "@/lib/validation/auth";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid input" } },
        { status: 400 }
      );
    }

    const { fullName, email, password, studentId, phone } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();
    const cleanStudentId = studentId.trim();

    // Check duplicate email
    const existingEmail = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existingEmail) {
      return NextResponse.json(
        { error: { code: "EMAIL_TAKEN", message: "An account with this email address already exists" } },
        { status: 409 }
      );
    }

    // Check duplicate studentId (case-insensitive)
    const existingStudentId = await prisma.user.findFirst({
      where: { studentId: { equals: cleanStudentId, mode: "insensitive" } },
    });
    if (existingStudentId) {
      return NextResponse.json(
        { error: { code: "STUDENT_ID_TAKEN", message: "This student ID is already registered" } },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);

    const user = await prisma.user.create({
      data: {
        fullName: fullName.trim(),
        email: normalizedEmail,
        passwordHash,
        studentId: cleanStudentId,
        phone: phone && phone.trim() !== "" ? phone.trim() : null,
        role: "STUDENT",
        status: "ACTIVE",
      },
    });

    await createSession({
      userId: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
      studentId: user.studentId,
      sessionVersion: user.sessionVersion,
    });

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        studentId: user.studentId,
      },
    });
  } catch (error) {
    console.error("Registration error:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Unable to complete registration. Please try again." } },
      { status: 500 }
    );
  }
}
