import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireAdmin();

    const { searchParams } = new URL(req.url);
    const dateParam = searchParams.get("date"); // YYYY-MM-DD
    const status = searchParams.get("status") || "ALL"; // ALL | CONFIRMED | CHECKED_IN | CANCELLED
    const search = searchParams.get("search")?.trim().toLowerCase() || "";

    const where: Record<string, unknown> = {};

    if (dateParam) {
      const startOfDay = new Date(`${dateParam}T00:00:00`);
      const endOfDay = new Date(`${dateParam}T23:59:59.999`);
      where.startsAt = { lte: endOfDay };
      where.endsAt = { gte: startOfDay };
    }

    if (status !== "ALL") {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { reference: { contains: search, mode: "insensitive" } },
        { user: { fullName: { contains: search, mode: "insensitive" } } },
        { user: { email: { contains: search, mode: "insensitive" } } },
        { resource: { code: { contains: search, mode: "insensitive" } } },
      ];
    }

    const bookings = await prisma.booking.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            studentId: true,
          },
        },
        resource: {
          include: {
            zone: true,
          },
        },
      },
      orderBy: { startsAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ bookings });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unauthorized";
    return NextResponse.json({ error: { message: msg } }, { status: 401 });
  }
}
