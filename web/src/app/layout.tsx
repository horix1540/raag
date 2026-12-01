import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Confidence-Aware RAG Studio",
  description:
    "Two-gate selective prediction architecture with real-time verification, claim-level NLI groundedness, and calibrated confidence gating.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <head>
        <link
          rel="preconnect"
          href="https://fonts.googleapis.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[var(--color-bg)] text-[var(--color-text)] antialiased min-h-screen">
        {children}
      </body>
    </html>
  );
}
