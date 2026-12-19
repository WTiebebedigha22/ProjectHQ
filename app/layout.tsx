import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://projecthq.vercel.app"),
  title: {
    default: "ProjectHQ | Academic Project Support & Progress Tracking",
    template: "%s | ProjectHQ",
  },
  description:
    "ProjectHQ helps university students organise academic project requests, access research and implementation support, and track progress from submission to completion.",
  applicationName: "ProjectHQ",
  category: "education",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_NG",
    siteName: "ProjectHQ",
    title: "ProjectHQ | Academic Project Support & Progress Tracking",
    description:
      "Organise academic project requests, access research and implementation support, and track progress with ProjectHQ.",
  },
  twitter: {
    card: "summary_large_image",
    title: "ProjectHQ | Academic Project Support & Progress Tracking",
    description:
      "Academic project requests, research support and progress tracking for university students.",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-NG"><body>{children}</body></html>;
}
