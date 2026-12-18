import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 42,
          background: "linear-gradient(135deg, #4f46e5 0%, #6366f1 55%, #38bdf8 100%)",
        }}
      >
        <svg width="110" height="110" viewBox="0 0 64 64" fill="none">
          <path
            d="M15 22.5C15 20.8 16.4 19.5 18.1 19.7C23.2 20.2 28.4 21.8 32 24.4C35.6 21.8 40.8 20.2 45.9 19.7C47.6 19.5 49 20.8 49 22.5V43.2C49 44.7 47.9 45.9 46.4 46.1C41.4 46.6 36.2 48.1 32 50.5C27.8 48.1 22.6 46.6 17.6 46.1C16.1 45.9 15 44.7 15 43.2V22.5Z"
            stroke="#FFFFFF"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="rgba(255,255,255,0.16)"
          />
          <path d="M32 24.5V50" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="48.5" cy="15.5" r="6" fill="#10B981" stroke="#FFFFFF" strokeWidth="2.2" />
        </svg>
      </div>
    ),
    { ...size }
  );
}
