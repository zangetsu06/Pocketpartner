import type { Metadata, Viewport } from "next";
import { Inter, Newsreader } from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  display: "swap",
  style: ["normal", "italic"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "PocketPartner",
    template: "%s · PocketPartner",
  },
  description:
    "A private, calm morning briefing and grounded partner-and-fatherhood coach.",
  applicationName: "PocketPartner",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "PocketPartner",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF8F5" },
    { media: "(prefers-color-scheme: dark)", color: "#16181A" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${inter.variable}`}
      suppressHydrationWarning
    >
      <body className="font-sans bg-canvas text-ink min-h-dvh antialiased selection:bg-amber-soft selection:text-ink">
        {children}
      </body>
    </html>
  );
}
