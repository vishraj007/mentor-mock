import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Interloop — AI Mock Interviews",
  description:
    "A voice interviewer that listens, follows up, and gives honest feedback. No script. No chat box.",
  openGraph: {
    title: "Interloop — AI Mock Interviews",
    description: "Practice voice interviews with an AI that actually pushes back.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="font-body min-h-full antialiased">{children}</body>
    </html>
  );
}
