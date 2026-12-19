import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { loginSchema } from "@/lib/validation/auth";
import { verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { verifyCaptchaChallenge } from "@/lib/auth/captcha";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid input" } },
        { status: 400 }
      );
    }

    const isCaptchaValid = await verifyCaptchaChallenge(
      parsed.data.captchaToken,
      parsed.data.captchaInput
    );
    if (!isCaptchaValid) {
      return NextResponse.json(
        { error: { code: "INVALID_CAPTCHA", message: "Invalid or expired CAPTCHA code. Please try again." } },
        { status: 400 }
      );
    }

    const rawIdentifier = (parsed.data.identifier || parsed.data.email || "").trim();
    const normalizedIdentifier = rawIdentifier.toLowerCase();

    const user = await prisma.user.findFirst({
      where: rawIdentifier.includes("@")
        ? { email: normalizedIdentifier }
        : {
            OR: [
              { studentId: { equals: rawIdentifier, mode: "insensitive" } },
              { email: normalizedIdentifier },
            ],
          },
    });

    if (!user) {
      return NextResponse.json(
        { error: { code: "INVALID_CREDENTIALS", message: "Invalid email/Student ID or password" } },
        { status: 401 }
      );
    }

    const isPasswordValid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!isPasswordValid) {
      return NextResponse.json(
        { error: { code: "INVALID_CREDENTIALS", message: "Invalid email/Student ID or password" } },
        { status: 401 }
      );
    }

    if (user.status === "SUSPENDED") {
      return NextResponse.json(
        { error: { code: "ACCOUNT_SUSPENDED", message: "Your account has been suspended. Please contact library desk." } },
        { status: 403 }
      );
    }

    if (user.status === "PENDING") {
      return NextResponse.json(
        { error: { code: "ACCOUNT_PENDING", message: "Your registration is awaiting admin approval." } },
        { status: 403 }
      );
    }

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
    console.error("Login error:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred during sign in." } },
      { status: 500 }
    );
  }
}
