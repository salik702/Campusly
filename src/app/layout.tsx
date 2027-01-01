import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/space-grotesk";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { CampusProvider } from "@/components/providers/CampusProvider";
import { BottomNav, Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";

export const metadata: Metadata = {
  title: {
    default: "CAMPUSLY — 3D Smart Campus Navigation · University of South Asia",
    template: "%s · CAMPUSLY",
  },
  description:
    "CAMPUSLY is a premium AI-powered 3D smart campus navigation platform for the University of South Asia, Cantt Campus, Lahore. Explore an interactive 3D campus, search in plain language, and walk with live GPS-guided directions.",
  applicationName: "CAMPUSLY",
  keywords: [
    "University of South Asia",
    "Cantt Campus",
    "campus navigation",
    "3D campus map",
    "Lahore",
    "CAMPUSLY",
  ],
  authors: [{ name: "CAMPUSLY" }],
  openGraph: {
    title: "CAMPUSLY — Your Campus. Your Direction. Your Companion.",
    description:
      "AI-powered 3D smart campus navigation for first-semester students at University of South Asia, Cantt Campus, Lahore.",
    type: "website",
    siteName: "CAMPUSLY",
  },
};

export const viewport: Viewport = {
  themeColor: "#030814",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <a
          href="#main-content"
          className="sr-only z-[100] rounded-lg bg-sky-400 px-4 py-2 text-sm font-semibold text-ink-950 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to main content
        </a>
        <CampusProvider>
          <Navbar />
          <main id="main-content" className="min-h-[70dvh] pb-20 lg:pb-0">
            {children}
          </main>
          <Footer />
          <BottomNav />
        </CampusProvider>
      </body>
    </html>
  );
}
