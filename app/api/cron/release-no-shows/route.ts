import { NextResponse } from "next/server";
import { releaseNoShowBookings } from "@/lib/booking/cleanup";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const graceParam = searchParams.get("grace");
    const graceMinutes = graceParam ? parseInt(graceParam, 10) : 15;

    const result = await releaseNoShowBookings(graceMinutes);

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      graceMinutesApplied: graceMinutes,
      ...result,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Cleanup job failed";
    return NextResponse.json({ error: { message: msg } }, { status: 500 });
  }
}

export async function POST(req: Request) {
  return GET(req);
}
