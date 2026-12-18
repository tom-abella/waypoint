import type { Metadata, Viewport } from "next";
import { DM_Mono, Fraunces, Karla } from "next/font/google";
import { PwaRegister } from "@/components/pwa-register";
import { Providers } from "@/app/providers";
import "./globals.css";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["SOFT", "WONK", "opsz"],
  display: "swap",
});

const karla = Karla({
  variable: "--font-karla",
  subsets: ["latin"],
  display: "swap",
});

const dmMono = DM_Mono({
  variable: "--font-dm-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Waypoint — a shared place log for two",
    template: "%s · Waypoint",
  },
  description:
    "Log the places you go, rate them separately, and find out what's worth going back to — together.",
  applicationName: "Waypoint",
  appleWebApp: {
    capable: true,
    title: "Waypoint",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#f2ecdf",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${fraunces.variable} ${karla.variable} ${dmMono.variable} h-full`}
    >
      <body className="min-h-full">
        <Providers>{children}</Providers>
        <PwaRegister />
      </body>
    </html>
  );
}
