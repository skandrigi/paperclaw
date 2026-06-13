import type { Metadata } from "next";
import { Archivo, Newsreader, Spline_Sans_Mono } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/shell/AppShell";

// Three voices: grotesque for chrome and labels, serif for headlines and
// agent testimony, mono for measurements.
const sans = Archivo({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const serif = Newsreader({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
  // This Next version has no fallback metrics for Newsreader; Georgia from
  // the font stack covers the swap window instead.
  adjustFontFallback: false,
});

const mono = Spline_Sans_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Paperclaw",
  description: "Multi-agent paper-trading backtest simulator",
};

// Set the theme class before first paint to avoid a flash.
// Default: light (the paper edition); dark is the evening edition.
const themeScript = `(function(){try{var t=localStorage.getItem('paperclaw-theme');var m=(t==='light'||t==='dark')?t:'light';var r=document.documentElement;r.classList.remove('light','dark');r.classList.add(m);}catch(e){document.documentElement.classList.add('light');}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${serif.variable} ${mono.variable} light`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen bg-bg font-sans text-fg antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
