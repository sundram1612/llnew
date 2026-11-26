import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { releaseNoShowBookings } from "@/lib/booking/cleanup";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await req.json().catch(() => ({}));
    const graceMinutes = typeof body.graceMinutes === "number" ? body.graceMinutes : 15;

    const result = await releaseNoShowBookings(graceMinutes);

    return NextResponse.json({
      success: true,
      graceMinutesApplied: graceMinutes,
      ...result,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to run no-show release";
    return NextResponse.json({ error: { message: msg } }, { status: 400 });
  }
}
