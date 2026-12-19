import { NextResponse } from "next/server";
import { generateCaptchaChallenge, verifyCaptchaChallenge } from "@/lib/auth/captcha";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const challenge = await generateCaptchaChallenge();
    return NextResponse.json(challenge, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
      },
    });
  } catch (error) {
    console.error("CAPTCHA generation error:", error);
    return NextResponse.json(
      { error: { code: "CAPTCHA_ERROR", message: "Failed to generate CAPTCHA" } },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const captchaToken = typeof body?.captchaToken === "string" ? body.captchaToken : "";
    const captchaInput = typeof body?.captchaInput === "string" ? body.captchaInput : "";

    if (!captchaToken || captchaInput.trim().length !== 5) {
      return NextResponse.json({ valid: false });
    }

    const valid = await verifyCaptchaChallenge(captchaToken, captchaInput);
    return NextResponse.json({ valid });
  } catch {
    return NextResponse.json({ valid: false });
  }
}
