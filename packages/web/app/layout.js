import "./globals.css";

export const metadata = {
  title: "Chalkring — It points at the exact step. Or stays silent.",
  description:
    "Chalkring helps you pinpoint where an AI agent run went wrong. Deterministic checks, exact step, evidence shown. If the evidence is inconclusive, it doesn't flag a failure. No LLM judge required.",
  icons: { icon: "/favicon.svg" },
  openGraph: {
    title: "Chalkring — Your agent failed at 2am. Which step?",
    description: "Deterministic failure forensics for money agents.",
    images: ["/social-preview.png"],
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
