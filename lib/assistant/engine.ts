import { prisma } from "@/lib/db";
import { isHourInBookingShift } from "@/lib/booking/monthly";
import rawModelArtifact from "./model.json";

export interface AssistantHighlight {
  label: string;
  value: string;
  tone?: "emerald" | "sky" | "rose" | "amber" | "indigo";
}

export interface IntentPrediction {
  intent: string;
  score: number;
}

export interface ExtractedEntities {
  date?: string | null;       // YYYY-MM-DD
  dateLabel?: string | null;  // "today" | "tomorrow" | "day after" | YYYY-MM-DD
  hour?: number | null;       // 0..23
  section?: "BOYS" | "GIRLS" | "ALL" | null;
  seatCode?: string | null;   // e.g. "B-02"
  bookingRef?: string | null; // e.g. "BK-A1B2C3"
  durationHours?: number | null;
}

export interface AssistantContext {
  pendingIntent?: string | null;
  awaiting?: "section" | "hour" | "clarification" | null;
  entities?: ExtractedEntities;
  lastIntent?: string | null;
}

export interface AssistantReply {
  intent: string;
  confidence: number;
  margin: number;
  topPredictions: IntentPrediction[];
  entities: ExtractedEntities;
  uncertain: boolean;
  message: string;
  highlights?: AssistantHighlight[];
  suggestions: string[];
  action?: { label: string; href: string };
  context: AssistantContext | null;
}

interface TrainedIntentModel {
  metadata: {
    modelName?: string;
    modelVersion?: string;
    confidenceThreshold?: number;
    marginThreshold?: number;
    tokenizerVersion?: string;
    samples?: number;
    vocabSize?: number;
    holdoutAccuracy?: number;
    holdoutMacroF1?: number;
  };
  classes: string[];
  vocabulary: Record<string, number>;
  idf: number[];
  coef: number[][];
  intercept: number[];
}

export const DEFAULT_CONFIDENCE_THRESHOLD = 0.55;
export const DEFAULT_MARGIN_THRESHOLD = 0.12;

let cachedModel: TrainedIntentModel | null = null;
let modelValidationFailed = false;

/**
 * Safely validates and caches the exported model artifact at module scope.
 * Never crashes the server if model.json is invalid or corrupted.
 */
export function getValidatedModel(artifact: unknown = rawModelArtifact): TrainedIntentModel | null {
  if (artifact === rawModelArtifact) {
    if (cachedModel) return cachedModel;
    if (modelValidationFailed) return null;
  }

  if (!artifact || typeof artifact !== "object") {
    if (artifact === rawModelArtifact) modelValidationFailed = true;
    return null;
  }

  const m = artifact as Partial<TrainedIntentModel>;
  const valid =
    Array.isArray(m.classes) &&
    m.classes.length >= 2 &&
    m.vocabulary !== null &&
    typeof m.vocabulary === "object" &&
    Array.isArray(m.idf) &&
    m.idf.length > 0 &&
    Array.isArray(m.coef) &&
    m.coef.length === m.classes.length &&
    m.coef.every((row) => Array.isArray(row) && row.length === m.idf!.length) &&
    Array.isArray(m.intercept) &&
    m.intercept.length === m.classes.length;

  if (!valid) {
    if (artifact === rawModelArtifact) modelValidationFailed = true;
    return null;
  }

  const validated = m as TrainedIntentModel;
  if (artifact === rawModelArtifact) cachedModel = validated;
  return validated;
}

// Stage 1: Exact Unicode-aware tokenization matching ml/train_intent_model.py
const TOKEN_RE = /[\p{L}\p{N}]+/gu;

export function tokenize(text: string): string[] {
  const matches = text.toLowerCase().match(TOKEN_RE);
  return matches ? matches.filter(Boolean) : [];
}

export function makeFeatures(tokens: string[]): string[] {
  const features = tokens.map((t) => `u:${t}`);
  for (let i = 0; i < tokens.length - 1; i++) {
    features.push(`b:${tokens[i]} ${tokens[i + 1]}`);
  }
  return features;
}

export function vectorizeTfIdf(
  text: string,
  model: TrainedIntentModel
): Map<number, number> {
  const counts = new Map<string, number>();
  for (const feature of makeFeatures(tokenize(text))) {
    counts.set(feature, (counts.get(feature) ?? 0) + 1);
  }

  const vec = new Map<number, number>();
  for (const [feature, tf] of counts.entries()) {
    const idx = model.vocabulary[feature];
    if (idx !== undefined && idx >= 0 && idx < model.idf.length) {
      vec.set(idx, (1.0 + Math.log(tf)) * model.idf[idx]);
    }
  }

  let normSq = 0;
  for (const v of vec.values()) normSq += v * v;
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (const [idx, v] of vec.entries()) {
      vec.set(idx, v / norm);
    }
  }
  return vec;
}

function softmax(logits: number[]): number[] {
  const maximum = Math.max(...logits);
  const exps = logits.map((v) => Math.exp(Math.max(-60.0, v - maximum)));
  const total = exps.reduce((a, b) => a + b, 0);
  return exps.map((v) => v / total);
}

export interface PredictionEvaluation {
  intent: string;
  confidence: number;
  margin: number;
  topPredictions: IntentPrediction[];
  isUnknownVocab: boolean;
  uncertain: boolean;
}

// Stage 2 & 3: Predict top-3 intents & evaluate confidence + margin thresholds
export function predictAndEvaluate(
  text: string,
  modelOverride?: unknown
): PredictionEvaluation {
  const model = modelOverride !== undefined ? getValidatedModel(modelOverride) : getValidatedModel();
  if (!model) {
    return {
      intent: "unavailable",
      confidence: 0,
      margin: 0,
      topPredictions: [],
      isUnknownVocab: true,
      uncertain: true,
    };
  }

  const vec = vectorizeTfIdf(text, model);
  if (vec.size === 0) {
    return {
      intent: "unknown",
      confidence: 0,
      margin: 0,
      topPredictions: [],
      isUnknownVocab: true,
      uncertain: true,
    };
  }

  const logits = model.classes.map((_, c) => {
    let score = model.intercept[c];
    const row = model.coef[c];
    for (const [idx, val] of vec.entries()) {
      score += row[idx] * val;
    }
    return score;
  });

  const probs = softmax(logits);
  const ranked: IntentPrediction[] = model.classes
    .map((intent, idx) => ({
      intent,
      score: Number(probs[idx].toFixed(4)),
    }))
    .sort((a, b) => b.score - a.score);

  const top3 = ranked.slice(0, 3);
  const confidence = top3[0]?.score ?? 0;
  const margin = Number((confidence - (top3[1]?.score ?? 0)).toFixed(4));

  const confThreshold =
    typeof model.metadata?.confidenceThreshold === "number"
      ? model.metadata.confidenceThreshold
      : DEFAULT_CONFIDENCE_THRESHOLD;
  const marginThreshold =
    typeof model.metadata?.marginThreshold === "number"
      ? model.metadata.marginThreshold
      : DEFAULT_MARGIN_THRESHOLD;

  const uncertain = confidence < confThreshold || margin < marginThreshold;

  return {
    intent: uncertain ? "uncertain" : top3[0].intent,
    confidence,
    margin,
    topPredictions: top3,
    isUnknownVocab: false,
    uncertain,
  };
}

// Stage 4: Lightweight deterministic entity extraction (no invented values)
function formatHour(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  return `${h.toString().padStart(2, "0")}:00`;
}

function toIsoDate(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function extractEntities(query: string): ExtractedEntities {
  const q = query.toLowerCase();
  const entities: ExtractedEntities = {};

  // Seat code: B-01..B-50, G-01..G-50
  const seatMatch = query.match(/\b([bgBG])[- ]?(0?[1-9]|[1-4]\d|50)\b/);
  if (seatMatch) {
    const prefix = seatMatch[1].toUpperCase();
    const num = parseInt(seatMatch[2], 10).toString().padStart(2, "0");
    entities.seatCode = `${prefix}-${num}`;
  }

  // Booking reference: BK-XXXXXX
  const refMatch = query.match(/\b(BK-[A-Z0-9]{4,10})\b/i);
  if (refMatch) {
    entities.bookingRef = refMatch[1].toUpperCase();
  }

  // Section (English + Hindi/Hinglish)
  const hasBoys = /\b(boy|boys|male|ladke|ladko|ladkon|b-)\b/.test(q);
  const hasGirls = /\b(girl|girls|female|ladki|ladkiyo|ladkiyon|g-)\b/.test(q);
  const hasBoth = /\b(both|all|dono|sab|any section)\b/.test(q);
  if (hasBoth || (hasBoys && hasGirls)) {
    entities.section = "ALL";
  } else if (hasBoys) {
    entities.section = "BOYS";
  } else if (hasGirls) {
    entities.section = "GIRLS";
  }

  // Date (English + Hindi/Hinglish + explicit ISO date)
  const isoMatch = query.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    entities.date = isoMatch[1];
    entities.dateLabel = isoMatch[1];
  } else if (/\b(day after|parso|day after tomorrow)\b/.test(q)) {
    entities.date = toIsoDate(2);
    entities.dateLabel = "day after tomorrow";
  } else if (/\b(tomorrow|kal)\b/.test(q)) {
    entities.date = toIsoDate(1);
    entities.dateLabel = "tomorrow";
  } else if (/\b(today|aaj|now|abhi|tonight)\b/.test(q)) {
    entities.date = toIsoDate(0);
    entities.dateLabel = "today";
  }

  // Time / Hour (12h, 24h, named shift, Hindi/Hinglish)
  const ampm = q.match(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i);
  const h24 = q.match(/\b([01]?\d|2[0-3]):[0-5]\d\b/);
  const baje = q.match(/\b(1[0-2]|0?[1-9])\s*baje\b/i);

  if (ampm) {
    let hr = parseInt(ampm[1], 10);
    const period = ampm[3].toLowerCase();
    if (period === "pm" && hr !== 12) hr += 12;
    if (period === "am" && hr === 12) hr = 0;
    entities.hour = hr;
  } else if (h24) {
    entities.hour = parseInt(h24[1], 10);
  } else if (baje) {
    let hr = parseInt(baje[1], 10);
    if (/\b(raat|shaam|evening|night)\b/.test(q) && hr < 12) hr += 12;
    entities.hour = hr % 24;
  } else if (/\blate night\b/.test(q)) {
    entities.hour = 0;
  } else if (/\bdawn\b/.test(q)) {
    entities.hour = 4;
  } else if (/\b(morning|subah)\b/.test(q)) {
    entities.hour = 8;
  } else if (/\b(afternoon|dopahar)\b/.test(q)) {
    entities.hour = 12;
  } else if (/\b(evening|shaam)\b/.test(q)) {
    entities.hour = 16;
  } else if (/\b(night|raat|tonight)\b/.test(q)) {
    entities.hour = 20;
  } else if (/\b(now|abhi|right now)\b/.test(q)) {
    entities.hour = new Date().getHours();
  }

  // Duration (1h..12h, "4 hours", "4 ghante")
  const durMatch = q.match(/\b([1-9]|1[0-2])\s*(?:h|hr|hrs|hour|hours|ghante|ghanta)\b/);
  if (durMatch) {
    entities.durationHours = parseInt(durMatch[1], 10);
  }

  return entities;
}

// Helper: sanitize incoming client context so nothing untrusted enters logic
function sanitizeContext(ctx: AssistantContext | null | undefined): AssistantContext | null {
  if (!ctx || typeof ctx !== "object") return null;
  const safe: AssistantContext = {};
  if (typeof ctx.pendingIntent === "string") safe.pendingIntent = ctx.pendingIntent.slice(0, 40);
  if (ctx.awaiting === "section" || ctx.awaiting === "hour" || ctx.awaiting === "clarification") {
    safe.awaiting = ctx.awaiting;
  }
  if (typeof ctx.lastIntent === "string") safe.lastIntent = ctx.lastIntent.slice(0, 40);
  if (ctx.entities && typeof ctx.entities === "object") {
    const e: ExtractedEntities = {};
    if (ctx.entities.section === "BOYS" || ctx.entities.section === "GIRLS" || ctx.entities.section === "ALL") {
      e.section = ctx.entities.section;
    }
    if (typeof ctx.entities.hour === "number" && ctx.entities.hour >= 0 && ctx.entities.hour <= 23) {
      e.hour = Math.floor(ctx.entities.hour);
    }
    if (typeof ctx.entities.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(ctx.entities.date)) {
      e.date = ctx.entities.date;
    }
    if (typeof ctx.entities.dateLabel === "string") {
      e.dateLabel = ctx.entities.dateLabel.slice(0, 30);
    }
    if (typeof ctx.entities.seatCode === "string" && /^[BG]-\d{2}$/.test(ctx.entities.seatCode)) {
      e.seatCode = ctx.entities.seatCode;
    }
    if (typeof ctx.entities.bookingRef === "string" && /^BK-[A-Z0-9]{4,10}$/.test(ctx.entities.bookingRef)) {
      e.bookingRef = ctx.entities.bookingRef;
    }
    if (typeof ctx.entities.durationHours === "number" && ctx.entities.durationHours >= 1 && ctx.entities.durationHours <= 12) {
      e.durationHours = Math.floor(ctx.entities.durationHours);
    }
    safe.entities = e;
  }
  return safe;
}

async function getVisibleLimits() {
  try {
    const settings = await prisma.appSetting.findMany();
    return {
      boys: parseInt(settings.find((s) => s.key === "visible_seats_boys")?.value || "45", 10),
      girls: parseInt(settings.find((s) => s.key === "visible_seats_girls")?.value || "45", 10),
    };
  } catch {
    return { boys: 45, girls: 45 };
  }
}

async function getActiveSeatsAndBookings() {
  const [limits, allResources, bookings] = await Promise.all([
    getVisibleLimits(),
    prisma.resource.findMany({
      where: { status: "ACTIVE" },
      include: { zone: true },
      orderBy: { code: "asc" },
    }),
    prisma.booking.findMany({
      where: { status: { in: ["CONFIRMED", "CHECKED_IN"] } },
      select: { resourceId: true, startsAt: true, endsAt: true, status: true },
    }),
  ]);

  const seats = allResources.filter((res) => {
    const seatNum = parseInt(res.code.replace(/^[A-Za-z]+-/, ""), 10) || 1;
    return res.code.startsWith("B-") ? seatNum <= limits.boys : seatNum <= limits.girls;
  });

  return { limits, seats, bookings };
}

const DEFAULT_SUGGESTIONS = [
  "Any Boys seat free at 9 PM?",
  "When is it least crowded?",
  "Show my current shift",
  "How do I cancel a booking?",
];

/**
 * Main 8-stage assistant pipeline:
 * 1. Understand / sanitize input
 * 2. Predict intent via trained TF-IDF + Softmax model
 * 3. Evaluate confidence & margin thresholds
 * 4. Extract deterministic entities
 * 5. Resolve conversational context
 * 6. Validate required parameters
 * 7. Route to existing Prisma read queries (never bypasses auth)
 * 8. Generate structured response + updated context
 */
export async function answerAssistantQuery(
  rawQuery: string,
  userId?: string | null,
  rawContext?: AssistantContext | null
): Promise<AssistantReply> {
  // Stage 1: Understand & validate empty input
  const query = typeof rawQuery === "string" ? rawQuery.trim() : "";
  const prevContext = sanitizeContext(rawContext);

  if (!query) {
    return {
      intent: "empty",
      confidence: 0,
      margin: 0,
      topPredictions: [],
      entities: {},
      uncertain: true,
      message: "Please type a question — for example, ask about free seats, quietest hours, a seat code like `B-02`, or your active shift.",
      suggestions: DEFAULT_SUGGESTIONS,
      context: prevContext,
    };
  }

  // Stage 2 & 3: Predict intent & evaluate confidence/margin
  const prediction = predictAndEvaluate(query);

  // Stage 4: Extract entities
  const currentEntities = extractEntities(query);

  // Stage 5: Resolve conversational follow-up context
  let resolvedIntent = prediction.intent;
  let mergedEntities: ExtractedEntities = { ...currentEntities };
  let usedContext = false;

  if (prevContext?.pendingIntent === "seat_availability" && prevContext.awaiting === "section") {
    if (currentEntities.section) {
      resolvedIntent = "seat_availability";
      mergedEntities = {
        ...prevContext.entities,
        ...currentEntities,
        section: currentEntities.section,
      };
      usedContext = true;
    }
  } else if (prevContext?.pendingIntent === "seat_availability" && prevContext.awaiting === "hour") {
    if (typeof currentEntities.hour === "number") {
      resolvedIntent = "seat_availability";
      mergedEntities = {
        ...prevContext.entities,
        ...currentEntities,
        hour: currentEntities.hour,
      };
      usedContext = true;
    }
  }

  // Direct entity override for explicit seat code lookup (e.g., "Is B-02 free?")
  if (!usedContext && currentEntities.seatCode) {
    resolvedIntent = "specific_seat";
  }

  const baseMeta = {
    confidence: prediction.confidence,
    margin: prediction.margin,
    topPredictions: prediction.topPredictions,
    entities: mergedEntities,
    uncertain: usedContext ? false : prediction.uncertain,
  };

  // Stage 6 & 7: Validate & route safely to existing DB logic
  if (resolvedIntent === "specific_seat" && mergedEntities.seatCode) {
    const seat = await prisma.resource.findFirst({
      where: { code: mergedEntities.seatCode, status: "ACTIVE" },
      include: { zone: true },
    });

    if (!seat) {
      return {
        ...baseMeta,
        intent: "specific_seat",
        uncertain: false,
        message: `I couldn't find an active seat coded **${mergedEntities.seatCode}**. Valid seats are **B-01..B-50** (Boys) and **G-01..G-50** (Girls).`,
        suggestions: ["Any Boys seat free now?", "Any Girls seat free now?", "When is it least crowded?"],
        context: { lastIntent: "specific_seat" },
      };
    }

    const bookings = await prisma.booking.findMany({
      where: { resourceId: seat.id, status: { in: ["CONFIRMED", "CHECKED_IN"] } },
      select: { startsAt: true, endsAt: true },
    });

    const bookedHours: number[] = [];
    for (let h = 0; h < 24; h++) {
      if (bookings.some((b) => isHourInBookingShift(h, b))) bookedHours.push(h);
    }

    const openHoursCount = 24 - bookedHours.length;
    const busyText = bookedHours.length
      ? `${formatHour(bookedHours[0])} – ${formatHour(bookedHours[bookedHours.length - 1] + 1)} (${bookedHours.length}h booked)`
      : "Fully open 24/7";

    const checkHourMsg =
      typeof mergedEntities.hour === "number"
        ? bookedHours.includes(mergedEntities.hour)
          ? ` At **${formatHour(mergedEntities.hour)}**, it is **booked**.`
          : ` At **${formatHour(mergedEntities.hour)}**, it is **vacant**.`
        : "";

    return {
      ...baseMeta,
      intent: "specific_seat",
      uncertain: false,
      message:
        bookedHours.length === 0
          ? `Seat **${seat.code}** (${seat.zone.name}) is completely open across all 24 hours.${checkHourMsg}`
          : `Seat **${seat.code}** (${seat.zone.name}) has **${openHoursCount} open hours** and **${bookedHours.length} booked hours** daily.${checkHourMsg}`,
      highlights: [
        { label: "Seat", value: seat.code, tone: seat.code.startsWith("B-") ? "sky" : "indigo" },
        { label: "Open Hours", value: `${openHoursCount} / 24`, tone: openHoursCount > 0 ? "emerald" : "rose" },
        { label: "Busy Window", value: busyText, tone: bookedHours.length > 0 ? "amber" : "emerald" },
      ],
      action: userId
        ? { label: "Open Booking Grid", href: "/dashboard#book-seat" }
        : { label: "Sign In to Book", href: "/login" },
      suggestions: ["When is it least crowded?", "Any Boys seat free at 9 PM?", "Show my current shift"],
      context: { lastIntent: "specific_seat", entities: mergedEntities },
    };
  }

  // Handle uncertain / unknown-vocab / out-of-domain messages WITHOUT forcing an intent
  if (!usedContext && (prediction.isUnknownVocab || prediction.uncertain)) {
    const topHint =
      prediction.topPredictions.length > 0 && !prediction.isUnknownVocab
        ? ` Did you mean **${prediction.topPredictions[0].intent.replace(/_/g, " ")}**?`
        : "";

    return {
      ...baseMeta,
      intent: prediction.isUnknownVocab ? "unknown" : "uncertain",
      uncertain: true,
      message: `I'm not fully sure I understood that.${topHint} Could you clarify? I can help with live seat availability, quietest study hours, specific seats (like \`B-02\`), or your active shift.`,
      suggestions: DEFAULT_SUGGESTIONS,
      context: { awaiting: "clarification", lastIntent: prevContext?.lastIntent ?? null },
    };
  }

  if (resolvedIntent === "greeting") {
    return {
      ...baseMeta,
      intent: "greeting",
      message:
        "Hello! I'm **Ask StudySpot** — powered by a locally trained ML intent classifier and live library occupancy data. How can I help you today?",
      suggestions: DEFAULT_SUGGESTIONS,
      context: { lastIntent: "greeting" },
    };
  }

  if (resolvedIntent === "my_bookings") {
    if (!userId) {
      return {
        ...baseMeta,
        intent: "my_bookings",
        message: "Please sign in first so I can securely look up your active study shifts.",
        action: { label: "Sign In", href: "/login" },
        suggestions: ["Any Boys seat free now?", "When is it least crowded?", "How to register?"],
        context: { lastIntent: "my_bookings" },
      };
    }

    const myBookings = await prisma.booking.findMany({
      where: { userId, status: { in: ["CONFIRMED", "CHECKED_IN"] } },
      include: { resource: { include: { zone: true } } },
      orderBy: { startsAt: "asc" },
    });

    if (myBookings.length === 0) {
      return {
        ...baseMeta,
        intent: "my_bookings",
        message: "You don't have any active study shifts booked right now. Open the booking grid to reserve your daily seat!",
        action: { label: "Book a Seat", href: "/dashboard#book-seat" },
        suggestions: ["Any Boys seat free now?", "When is it least crowded?"],
        context: { lastIntent: "my_bookings" },
      };
    }

    const summaryLines = myBookings
      .map(
        (b) =>
          `• **${b.resource.code}** (${b.resource.zone.name}) — ${formatHour(
            b.startsAt.getHours()
          )} to ${formatHour(b.endsAt.getHours())} (${b.reference})`
      )
      .join("\n");

    return {
      ...baseMeta,
      intent: "my_bookings",
      message: `You have **${myBookings.length} active ${myBookings.length === 1 ? "shift" : "shifts"}**:\n${summaryLines}`,
      highlights: [
        { label: "Active Shifts", value: String(myBookings.length), tone: "indigo" },
        { label: "Primary Seat", value: myBookings[0].resource.code, tone: "emerald" },
      ],
      action: { label: "Manage Shifts", href: "/dashboard" },
      suggestions: ["How do I cancel a booking?", "When is it least crowded?"],
      context: { lastIntent: "my_bookings" },
    };
  }

  if (resolvedIntent === "quietest_time") {
    const { seats, bookings } = await getActiveSeatsAndBookings();
    const totalSeats = Math.max(1, seats.length);

    const hourlyCounts = Array.from({ length: 24 }, (_, hour) => {
      let occupied = 0;
      for (const s of seats) {
        const resBookings = bookings.filter((b) => b.resourceId === s.id);
        if (resBookings.some((b) => isHourInBookingShift(hour, b))) occupied++;
      }
      return { hour, occupied };
    });

    let bestStart = 0;
    let bestSum = Infinity;
    let peakStart = 0;
    let peakSum = -1;

    for (let start = 0; start < 24; start++) {
      let sum = 0;
      for (let i = 0; i < 4; i++) {
        sum += hourlyCounts[(start + i) % 24].occupied;
      }
      if (sum < bestSum) {
        bestSum = sum;
        bestStart = start;
      }
      if (sum > peakSum) {
        peakSum = sum;
        peakStart = start;
      }
    }

    const avgQuietPct = Math.round((bestSum / (4 * totalSeats)) * 100);
    const avgPeakPct = Math.round((peakSum / (4 * totalSeats)) * 100);

    return {
      ...baseMeta,
      intent: "quietest_time",
      message: `Based on live ongoing shifts across **${seats.length} active seats**, the quietest 4-hour study window is **${formatHour(
        bestStart
      )} – ${formatHour(bestStart + 4)}** (~${avgQuietPct}% occupied).`,
      highlights: [
        { label: "Quietest 4h", value: `${formatHour(bestStart)}–${formatHour(bestStart + 4)}`, tone: "emerald" },
        { label: "Quiet Load", value: `${avgQuietPct}%`, tone: "sky" },
        { label: "Peak 4h", value: `${formatHour(peakStart)}–${formatHour(peakStart + 4)} (${avgPeakPct}%)`, tone: "amber" },
      ],
      action: userId
        ? { label: "View 24/7 Grid", href: "/dashboard#book-seat" }
        : { label: "Sign In to Book", href: "/login" },
      suggestions: ["Any Boys seat free now?", "Any Girls seat free now?", "How do I book a seat?"],
      context: { lastIntent: "quietest_time" },
    };
  }

  if (resolvedIntent === "seat_availability") {
    // Stage 6: Ask follow-up clarification if user didn't specify Boys/Girls/both
    if (!mergedEntities.section) {
      return {
        ...baseMeta,
        intent: "seat_availability",
        message: "Which section would you like me to check — **Boys**, **Girls**, or **both sections**?",
        suggestions: ["Boys section", "Girls section", "Both sections"],
        context: {
          pendingIntent: "seat_availability",
          awaiting: "section",
          entities: mergedEntities,
          lastIntent: "seat_availability",
        },
      };
    }

    const { seats, bookings } = await getActiveSeatsAndBookings();
    const compartment = mergedEntities.section;
    const targetHour = typeof mergedEntities.hour === "number" ? mergedEntities.hour : new Date().getHours();
    const datePrefix = mergedEntities.dateLabel ? ` (${mergedEntities.dateLabel})` : "";

    const filteredSeats = seats.filter((s) => {
      if (compartment === "BOYS") return s.code.startsWith("B-");
      if (compartment === "GIRLS") return s.code.startsWith("G-");
      return true;
    });

    const freeSeats = filteredSeats.filter((s) => {
      const resBookings = bookings.filter((b) => b.resourceId === s.id);
      return !resBookings.some((b) => isHourInBookingShift(targetHour, b));
    });

    const sectionLabel =
      compartment === "BOYS"
        ? "Boys Compartment"
        : compartment === "GIRLS"
        ? "Girls Compartment"
        : "both compartments";

    const sampleCodes = freeSeats.slice(0, 5).map((s) => s.code).join(", ");

    return {
      ...baseMeta,
      intent: "seat_availability",
      message:
        freeSeats.length > 0
          ? `Yes! **${freeSeats.length} of ${filteredSeats.length}** seats in **${sectionLabel}** are vacant at **${formatHour(
              targetHour
            )}**${datePrefix}.\nOpen picks: **${sampleCodes}**${freeSeats.length > 5 ? " …" : ""}`
          : `All **${filteredSeats.length}** seats in **${sectionLabel}** are booked at **${formatHour(
              targetHour
            )}**${datePrefix}. Try checking the quietest study window!`,
      highlights: [
        { label: "Time", value: `${formatHour(targetHour)}${mergedEntities.dateLabel ? ` (${mergedEntities.dateLabel})` : ""}`, tone: "indigo" },
        { label: "Section", value: compartment === "ALL" ? "Both" : compartment, tone: "sky" },
        { label: "Vacant Seats", value: `${freeSeats.length} / ${filteredSeats.length}`, tone: freeSeats.length > 0 ? "emerald" : "rose" },
      ],
      action: userId
        ? { label: "Reserve Now", href: "/dashboard#book-seat" }
        : { label: "Sign In to Book", href: "/login" },
      suggestions: ["When is it least crowded?", "Check seat B-01", "Show my current shift"],
      context: { lastIntent: "seat_availability", entities: mergedEntities },
    };
  }

  if (resolvedIntent === "how_to_book") {
    return {
      ...baseMeta,
      intent: "how_to_book",
      message:
        "Booking a seat takes 10 seconds:\n1. Sign in to the **Student Portal** (`/dashboard`).\n2. Scroll to **Available 24/7 Library Seats**.\n3. Pick your compartment (Boys/Girls), click any **green vacant slot**, choose duration, and confirm.\nYour shift stays reserved daily until you cancel or the admin releases it.",
      action: userId
        ? { label: "Go to Booking Grid", href: "/dashboard#book-seat" }
        : { label: "Sign In", href: "/login" },
      suggestions: ["How do I cancel a booking?", "Any Boys seat free now?", "When is it least crowded?"],
      context: { lastIntent: "how_to_book" },
    };
  }

  if (resolvedIntent === "how_to_cancel") {
    return {
      ...baseMeta,
      intent: "how_to_cancel",
      message:
        "To release your reserved seat, open your **Student Dashboard** (`/dashboard`), find the shift under **My Upcoming Study Shifts**, and click **Cancel**. The seat turns green and becomes vacant immediately.",
      action: userId
        ? { label: "Open My Shifts", href: "/dashboard" }
        : { label: "Sign In", href: "/login" },
      suggestions: ["Show my current shift", "How do I book a seat?"],
      context: { lastIntent: "how_to_cancel" },
    };
  }

  if (resolvedIntent === "login_help") {
    return {
      ...baseMeta,
      intent: "login_help",
      message:
        "You can sign in using **either your Email Address or your Student ID** (e.g. `STU-2026-04`), your password, and the **case-sensitive CAPTCHA**. New students automatically get a sequential Student ID during registration. You can also update your name & phone by clicking your name in the dashboard navbar.",
      action: { label: "Go to Login", href: "/login" },
      suggestions: ["Library timings?", "How do I book a seat?"],
      context: { lastIntent: "login_help" },
    };
  }

  if (resolvedIntent === "hours_location") {
    const limits = await getVisibleLimits();
    return {
      ...baseMeta,
      intent: "hours_location",
      message: `StudySpot operates **24/7** on the **Ground Floor Facility** with two separate compartments:\n• **Boys Compartment:** ${limits.boys} active seats (\`B-01..B-50\`)\n• **Girls Compartment:** ${limits.girls} active seats (\`G-01..G-50\`)`,
      highlights: [
        { label: "Access", value: "24/7 Open", tone: "emerald" },
        { label: "Boys Active", value: `${limits.boys} Seats`, tone: "sky" },
        { label: "Girls Active", value: `${limits.girls} Seats`, tone: "indigo" },
      ],
      suggestions: ["Any Boys seat free now?", "When is it least crowded?", "How do I book a seat?"],
      context: { lastIntent: "hours_location" },
    };
  }

  return {
    ...baseMeta,
    intent: "uncertain",
    uncertain: true,
    message:
      "I'm not sure how to help with that yet. Try asking about seat availability, quietest hours, a seat code (`B-02`), or your current shift.",
    suggestions: DEFAULT_SUGGESTIONS,
    context: { awaiting: "clarification" },
  };
}
