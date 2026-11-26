import { NextResponse } from "next/server";
import { getNextStudentId } from "@/lib/auth/student-id";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const nextStudentId = await getNextStudentId();
    return NextResponse.json(
      { nextStudentId },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("Failed to generate next student ID:", error);
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: "Failed to generate next student ID" } },
      { status: 500 }
    );
  }
}
