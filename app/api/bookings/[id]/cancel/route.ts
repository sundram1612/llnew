import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { cancelBookingService } from "@/lib/booking/service";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const reason = body?.reason;

    const booking = await cancelBookingService(id, user.id, reason);

    return NextResponse.json({ success: true, booking });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: { message: error instanceof Error ? error.message : "Failed to cancel booking" } },
      { status: 400 }
    );
  }
}
