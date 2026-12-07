// Last updated: 2026-12-07 14:05 — Live Chat kit: put <LiveChat /> once in the root layout and the chat button shows on every page.
import Script from "next/script";
import { KIT_VERSION } from "./version";

/** Loads the chat (public/livechat/widget.js) after the page is ready. Hidden on the admin pages by itself. */
export function LiveChat() {
  return <Script src={`/livechat/widget.js?v=${KIT_VERSION}`} strategy="afterInteractive" />;
}
