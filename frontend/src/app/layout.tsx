import type { Metadata } from "next";
import {
  IBM_Plex_Mono,
  Schibsted_Grotesk,
  Source_Serif_4,
} from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/shell/AppShell";

// Three voices: grotesque for chrome, serif for agent reasoning, mono for data.
const sans = Schibsted_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-sans",
  display: "swap",
});

const serif = Source_Serif_4({
  subsets: ["latin"],
  weight: ["400", "600"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Paperclaw",
  description: "Multi-agent paper-trading backtest simulator",
};

// Set the theme class before first paint to avoid a flash. Default: dark.
const themeScript = `(function(){try{var t=localStorage.getItem('paperclaw-theme');var m=(t==='light'||t==='dark')?t:'dark';var r=document.documentElement;r.classList.remove('light','dark');r.classList.add(m);}catch(e){document.documentElement.classList.add('dark');}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${serif.variable} ${mono.variable} dark`}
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
