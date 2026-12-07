// Last updated: 2026-12-07 14:05 — Example site: a made-up coffee shop, used to show and test the Live Chat kit.
import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { LiveChat } from "../livechat/LiveChat";

export const metadata: Metadata = {
  title: "Bean & Bloom Coffee · Brighton",
  description: "Small-batch coffee roasted in Brighton. Espresso bar, pastries, latte art classes and cupping evenings.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-head">
          <Link href="/" className="brand">Bean &amp; Bloom</Link>
          <nav>
            <Link href="/menu">Menu</Link>
            <Link href="/events">Events</Link>
            <Link href="/visit">Visit us</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer className="site-foot">
          <div>
            <b>Bean &amp; Bloom Coffee</b>
            <p>14 Market Lane, Brighton BN1 1AA</p>
            <p>01273 555 014 · hello@beanandbloom.example</p>
          </div>
          <div>
            <b>Opening hours</b>
            <p>Monday to Friday 7:00 to 18:00</p>
            <p>Saturday 8:00 to 17:00 · Sunday 9:00 to 15:00</p>
          </div>
        </footer>
        <LiveChat />
      </body>
    </html>
  );
}
