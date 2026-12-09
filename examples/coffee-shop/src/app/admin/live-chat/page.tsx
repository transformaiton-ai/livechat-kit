// Last updated: 2026-12-09 13:21 — Live Chat kit: Admin → Live Chat (written by the kit's install.mjs; don't edit, re-run it to update).
import { LiveChatAdmin } from "../../../livechat/admin/LiveChatAdmin";

export const metadata = { title: "Live Chat · Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function LiveChatAdminPage() {
  return <LiveChatAdmin />;
}
