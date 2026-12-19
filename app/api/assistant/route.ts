import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { answerAssistantQuery, type AssistantContext } from "@/lib/assistant/engine";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const query = typeof body?.query === "string" ? body.query.slice(0, 300) : "";
    const context = (body?.context && typeof body.context === "object"
      ? body.context
      : null) as AssistantContext | null;

    const session = await getSession();
    const reply = await answerAssistantQuery(query, session?.userId ?? null, context);

    return NextResponse.json(reply, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Assistant API error:", error);
    return NextResponse.json(
      {
        intent: "error",
        confidence: 0,
        margin: 0,
        topPredictions: [],
        entities: {},
        uncertain: true,
        message: "Sorry, I couldn't check live library data right now. Please try again in a moment.",
        suggestions: ["Any Boys seat free now?", "When is it least crowded?"],
        context: null,
      },
      { status: 500 }
    );
  }
}
