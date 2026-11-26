import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { checkInBookingService } from "@/lib/booking/service";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const booking = await checkInBookingService(id, user.id);

    return NextResponse.json({ success: true, booking });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: { message: error instanceof Error ? error.message : "Failed to check in" } },
      { status: 400 }
    );
  }
}
