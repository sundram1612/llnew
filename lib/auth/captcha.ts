import crypto from "crypto";
import { SignJWT, jwtVerify } from "jose";

const CAPTCHA_SECRET = new TextEncoder().encode(
  (process.env.AUTH_SECRET || "studyspot-dev-secret-key-change-in-production-1234567890") +
    ":studyspot-captcha-v1"
);

// Ambiguity-free alphanumeric set (no 0/O, 1/l/I)
const CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

// Colorful palette inspired by the reference Text CAPTCHA
const CHAR_COLORS = [
  "#E0823D", // warm orange
  "#B56584", // dusty rose
  "#2F4454", // deep slate navy
  "#4A9B9F", // teal
  "#6C5B8E", // muted violet
  "#C05621", // burnt amber
  "#2B6CB0", // crisp blue
];

const LINE_COLORS = [
  "#D9A05B",
  "#9E6B84",
  "#5D8A82",
  "#6B6B9B",
  "#5B86A5",
  "#B38252",
  "#4C7A77",
];

function randomInt(min: number, max: number): number {
  return crypto.randomInt(min, max + 1);
}

function hashAnswer(answer: string, nonce: string): string {
  return crypto
    .createHash("sha256")
    .update(`${answer.trim()}:${nonce}`)
    .digest("hex");
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildCaptchaSvg(code: string): string {
  const width = 220;
  const height = 72;

  // Build crossing colored lines (behind + subtle over characters)
  const backLines: string[] = [];
  for (let i = 0; i < 6; i++) {
    const x1 = randomInt(10, 80);
    const y1 = randomInt(8, height - 8);
    const x2 = randomInt(width - 80, width - 10);
    const y2 = randomInt(8, height - 8);
    const color = LINE_COLORS[randomInt(0, LINE_COLORS.length - 1)];
    const opacity = (randomInt(55, 85) / 100).toFixed(2);
    const strokeWidth = (randomInt(14, 22) / 10).toFixed(1);
    backLines.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" opacity="${opacity}" />`
    );
  }

  const frontLines: string[] = [];
  for (let i = 0; i < 3; i++) {
    const x1 = randomInt(18, width - 90);
    const y1 = randomInt(10, height - 10);
    const x2 = randomInt(90, width - 16);
    const y2 = randomInt(10, height - 10);
    const color = LINE_COLORS[randomInt(0, LINE_COLORS.length - 1)];
    const opacity = (randomInt(45, 70) / 100).toFixed(2);
    const strokeWidth = (randomInt(12, 18) / 10).toFixed(1);
    frontLines.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" opacity="${opacity}" />`
    );
  }

  // Shuffle color order slightly so adjacent characters always look distinct
  const shuffledColors = [...CHAR_COLORS].sort(() => (crypto.randomInt(0, 2) === 0 ? -1 : 1));

  // Build individual characters with slight rotation & vertical jitter
  const charElements: string[] = [];
  const startX = 34;
  const stepX = 38;

  for (let i = 0; i < code.length; i++) {
    const ch = escapeXml(code[i]);
    const x = startX + i * stepX + randomInt(-3, 3);
    const y = 47 + randomInt(-5, 5);
    const rotate = randomInt(-14, 14);
    const fontSize = randomInt(33, 38);
    const color = shuffledColors[i % shuffledColors.length];

    charElements.push(
      `<text x="${x}" y="${y}" fill="${color}" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-size="${fontSize}" font-weight="800" text-anchor="middle" transform="rotate(${rotate} ${x} ${y})" letter-spacing="1">${ch}</text>`
    );
  }

  // Subtle ambient noise dots
  const dots: string[] = [];
  for (let i = 0; i < 18; i++) {
    const cx = randomInt(10, width - 10);
    const cy = randomInt(8, height - 8);
    const r = (randomInt(7, 15) / 10).toFixed(1);
    const color = LINE_COLORS[randomInt(0, LINE_COLORS.length - 1)];
    dots.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" opacity="0.28" />`);
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="CAPTCHA verification image">`,
    `<rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="12" fill="#FAF9F5" stroke="#CBD5E1" stroke-width="1.5" />`,
    ...dots,
    ...backLines,
    ...charElements,
    ...frontLines,
    `</svg>`,
  ].join("");
}

export interface CaptchaChallenge {
  captchaToken: string;
  imageDataUrl: string;
}

export async function generateCaptchaChallenge(): Promise<CaptchaChallenge> {
  let code = "";
  for (let i = 0; i < 5; i++) {
    code += CHARSET[randomInt(0, CHARSET.length - 1)];
  }

  const nonce = crypto.randomBytes(12).toString("hex");
  const answerHash = hashAnswer(code, nonce);

  const captchaToken = await new SignJWT({ answerHash, nonce })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(CAPTCHA_SECRET);

  const svg = buildCaptchaSvg(code);
  const imageDataUrl = `data:image/svg+xml;base64,${Buffer.from(svg, "utf-8").toString("base64")}`;

  return { captchaToken, imageDataUrl };
}

export async function verifyCaptchaChallenge(
  token: string,
  userInput: string
): Promise<boolean> {
  if (!token || !userInput || !userInput.trim()) return false;

  try {
    const { payload } = await jwtVerify(token, CAPTCHA_SECRET);
    const expectedHash = typeof payload.answerHash === "string" ? payload.answerHash : "";
    const nonce = typeof payload.nonce === "string" ? payload.nonce : "";

    if (!expectedHash || !nonce) return false;

    const actualHash = hashAnswer(userInput, nonce);
    const expectedBuf = Buffer.from(expectedHash, "hex");
    const actualBuf = Buffer.from(actualHash, "hex");

    if (expectedBuf.length !== actualBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  } catch {
    return false;
  }
}
