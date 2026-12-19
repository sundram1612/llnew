import type { Metadata } from "next";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import AskStudySpot from "@/components/assistant/AskStudySpot";
import "./globals.css";

export const metadata: Metadata = {
  title: "StudySpot — 24/7 Library Seat & Room Booking",
  description: "Reserve individual study seats and rooms dynamically 24 hours a day.",
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var t = localStorage.getItem('studyspot-theme');
    var theme = (t === 'light' || t === 'dark') ? t : 'dark';
    document.documentElement.classList.remove('dark', 'light');
    document.documentElement.classList.add(theme);
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col font-sans bg-slate-950 text-slate-100">
        <ThemeProvider>
          {children}
          <AskStudySpot />
        </ThemeProvider>
      </body>
    </html>
  );
}
