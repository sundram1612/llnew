import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";

const COOKIE_NAME = "studyspot_session";
const SECRET_KEY = new TextEncoder().encode(
  process.env.AUTH_SECRET || "studyspot-dev-secret-key-change-in-production-1234567890"
);

export interface SessionPayload {
  userId: string;
  email: string;
  role: string;
  fullName: string;
  studentId?: string | null;
  sessionVersion: number;
}

export async function createSession(payload: SessionPayload): Promise<string> {
  const expiresIn = payload.role === "ADMIN" ? "8h" : "7d";
  const maxAge = payload.role === "ADMIN" ? 8 * 60 * 60 : 7 * 24 * 60 * 60;

  const token = await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(SECRET_KEY);

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });

  return token;
}

export async function getSession(): Promise<SessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return null;

    const { payload } = await jwtVerify(token, SECRET_KEY);
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getCurrentUser() {
  const session = await getSession();
  if (!session?.userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      studentId: true,
      phone: true,
      role: true,
      status: true,
      sessionVersion: true,
      createdAt: true,
    },
  });

  if (!user) return null;
  if (user.status !== "ACTIVE") return null;
  if (user.sessionVersion !== session.sessionVersion) return null;

  return user;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("UNAUTHORIZED");
  }
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "ADMIN") {
    throw new Error("FORBIDDEN");
  }
  return user;
}
