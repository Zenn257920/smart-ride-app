import type { Metadata } from "next";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import "./sharedride.css";
import Nav from "@/components/Nav";
import AdminShell from "@/components/AdminShell";
import BottomNav from "@/components/BottomNav";
import Footer from "@/components/Footer";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import { LanguageProvider } from "@/lib/i18n";

export const viewport = { themeColor: "#09694b" };

export const metadata: Metadata = {
  title: "Innovix SharedRide Myanmar",
  description:
    "လမ်းကြောင်းနဲ့ အချိန်တူ ခရီးသည်တွေနဲ့ ချိတ်ဆက်ပေးတဲ့ Carpooling — ရန်ကုန်မြို့",
  manifest: "/manifest.webmanifest",

  appleWebApp: { capable: true, title: "SharedRide" },
  icons: { icon: "/brand.svg", apple: "/icon-180.png" },
};

const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("smartride_theme")||"light";document.documentElement.setAttribute("data-theme",t);}catch(e){document.documentElement.setAttribute("data-theme","light");}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="antialiased min-h-screen flex flex-col">
        <ServiceWorkerRegister />
        <LanguageProvider>
          <Nav />
          <AdminShell />
          <main className="flex-1 min-w-0">{children}</main>
          <Footer />
          <BottomNav />
        </LanguageProvider>
      </body>
    </html>
  );
}
