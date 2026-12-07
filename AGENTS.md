<!-- Last updated: 2026-12-07 14:10 — Live Chat kit: instructions for AI coding assistants (Claude Code, Codex, Cursor…). -->

# Live Chat kit — instructions for AI coding assistants

The website owner said something like **"Install the live chat from https://github.com/transformaiton-ai/livechat-kit"**.
Follow these steps in order. The owner is not a developer: do the work yourself, then tell them in plain words
where to click. **Never ask them to paste keys or passwords into the chat**: they type those into the admin screen
or the hosting settings themselves.

## What the kit is

- A chat bubble (`public/livechat/widget.js`, vanilla JS in a shadow DOM, no build step).
- One API route, `/api/livechat/[...path]`, Node.js runtime (`src/livechat/server/*`).
- An admin section, **Live Chat** (`/admin/live-chat` by default), where the owner sets up everything:
  look, website scan, training, rules and tone, booking (meetings, events, leads), AI (key, model, spend caps),
  email sending, install snippets. **Nothing about the business is hard-coded; it all lives in the admin.**
- Saved data: small JSON files in `.livechat-data/` by default, or one Supabase table when Supabase is set up.
- AI: Claude via `@anthropic-ai/sdk`. The default is the cheapest model (Haiku). The key is entered in the admin and stored
  encrypted (AES-256-GCM with `LIVECHAT_SECRET`). Without a key, or when a cap is reached, the chat still answers
  from the owner's written answers ("fixed answers").

## A. The website is Next.js with the App Router (`app/` or `src/app/`)

1. Get the kit next to the site, not inside it:
   ```bash
   git clone https://github.com/transformaiton-ai/livechat-kit ../livechat-kit
   ```
   (Already cloned? Run `git -C ../livechat-kit pull` instead.)
2. Run the installer from anywhere:
   ```bash
   node ../livechat-kit/install.mjs .            # or: --admin-path /admin/chat   --no-layout
   ```
   It:
   - copies the kit to `src/livechat/` (or `livechat/` when there is no `src/`), keeping `config.ts` if it exists;
   - copies the bubble to `public/livechat/`;
   - writes `app/api/livechat/[...path]/route.ts` and the admin page `app/admin/live-chat/page.tsx`;
   - adds `<LiveChat />` before `</body>` in the root layout;
   - adds packages to `package.json`: `@anthropic-ai/sdk`, `nodemailer`, and dev `@types/nodemailer`;
   - adds `.livechat-data/` to `.gitignore` and the variables to `.env.example`;
   - creates `.env.local` with a random `LIVECHAT_SECRET` and `LIVECHAT_ADMIN_PASSWORD` when they are missing.
3. Install packages with the site's package manager (`npm install`, `pnpm install`…). On Windows PowerShell, `npm`
   may be blocked: use `npm.cmd install`.
4. Check it compiles: `npx tsc --noEmit` (or the site's own lint/build).
5. **If the site already has an admin area:**
   - add a menu link to the admin path (default `/admin/live-chat`) where the other admin links are;
   - if the site has its own admin sign-in, fill in `isSiteAdmin` in `src/livechat/config.ts`, so the owner isn't asked
     for a second password. Example: `isSiteAdmin: async (h) => verifyAdmin(h.get("cookie") ?? "")`. Use whatever the
     site already uses to check its admin cookie. The kit's own password still works as a fallback.
   - If the site's admin pages live under a different path, use `--admin-path`; the installer also writes it into `config.ts`.
6. **If the root layout is unusual** (several root layouts, or `--no-layout` was used): import
   `{ LiveChat }` from the kit folder's `LiveChat` and render `<LiveChat />` once inside `<body>`.
7. **Hosting settings.** The site needs these environment variables where it runs (for example SiteGround → Node.js → Environment
   variables, Vercel → Settings → Environment Variables). Tell the owner where to paste them; give them the values only by
   pointing to their local `.env.local`. Never print a secret in the chat.
   - `LIVECHAT_SECRET` — 32+ random characters. **Keep it forever**: changing it makes saved keys unreadable.
   - `LIVECHAT_ADMIN_PASSWORD` — the admin password (optional when `isSiteAdmin` is used).
   - Optional: `LIVECHAT_DATA_DIR` (where files go), or Supabase (below).
8. **Where is the data saved?**
   - Files (default) need a host with a lasting disk (a VPS, SiteGround Node.js, Render with a disk…).
   - On serverless hosts (Vercel, Netlify) files don't last: use Supabase. Run `supabase/livechat.sql` once in the
     Supabase SQL editor, then set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. The kit also accepts
     `NEXT_PUBLIC_SUPABASE_URL`, and picks Supabase automatically when the URL and key are set. To force a choice, set
     `LIVECHAT_STORAGE=files` or `supabase`.
   - Admin → Install shows which one is in use.
9. Start the site, open the admin page, sign in, and check the checklist at the top. Then tell the owner the next
   steps in the admin, in this order: AI tab (paste the Claude key) → Website (scan) → Training → Booking → Email.

### Updating the kit later

`git -C ../livechat-kit pull`, then run `node ../livechat-kit/install.mjs .` again. It replaces the kit files, keeps
`config.ts`, the data and `.env.local`, and doesn't add `<LiveChat />` twice. The `?v=` on the widget changes with
`version.ts`, so browsers fetch the new bubble.

## B. The website is not Next.js (WordPress, Wix, Squarespace, plain HTML, Shopify…)

The bubble is one script tag. It needs a **kit host**, a small Next.js site that runs the API and the admin:

1. Make the host, preferably on the client's own domain (e.g. `chat.client.com`):
   - copy `examples/coffee-shop` and delete its pages, or use any small Next.js App Router site;
   - run the installer on it;
   - deploy it.
2. In the host's admin → **Install**, add the client website's address (e.g. `https://www.client.com`) to
   **Websites allowed to use this chat**. Without it, the browser blocks the chat (CORS).
3. Put this before `</body>` on every page of the client website, or use the platform's "custom code / footer
   scripts" box:
   ```html
   <script src="https://chat.client.com/livechat/widget.js" defer></script>
   ```
   The bubble talks to the host it was loaded from. To point it elsewhere, add
   `data-api="https://host/api/livechat"`.
4. Admin → Install shows the exact tag with a Copy button.

## Opening the chat from the page

- Any link to `#chat` opens the bubble.
- `data-livechat="meeting"`, `"event"` or `"person"` on any element opens that flow (book a meeting, see events,
  talk to a person).
- Or call `window.LiveChatKit.open("meeting")` from JavaScript.

## Rules for you (the assistant)

- Don't edit files inside the kit folder of the site (`src/livechat/` except `config.ts`, `public/livechat/`): they are
  replaced on update. Fix the kit in the kit repo instead, then re-run the installer.
- Don't hard-code anything about the business (name, hours, prices, texts): the owner sets it in the admin.
- Don't commit `.env.local` or `.livechat-data/`.
- Every API answer sends `Cache-Control: no-store`, so proxy caches (e.g. SiteGround) don't serve stale chats.
  Keep it that way.

## Map of the kit

| File | What it does |
|---|---|
| `install.mjs` | the installer (step A2) |
| `kit/livechat/config.ts` | the site's own glue: admin path, `isSiteAdmin` (kept on update) |
| `kit/livechat/LiveChat.tsx` | `<LiveChat />`: the script tag for the bubble |
| `kit/livechat/server/router.ts` | every API endpoint (public: config, chat, slots, events, book, cancel, lead; admin: …) |
| `kit/livechat/server/chat.ts` | chat answers, streaming, fixed answers, leads, unanswered questions |
| `kit/livechat/server/ai.ts` | Claude calls, AI status, spend caps, usage |
| `kit/livechat/server/prompt.ts` | the AI's instructions built from the admin settings |
| `kit/livechat/server/booking.ts` | meeting times, event seats, booking, cancelling, emails |
| `kit/livechat/server/scan.ts` | website scan |
| `kit/livechat/server/store.ts` | files or Supabase |
| `kit/livechat/server/secrets.ts` | encrypted keys |
| `kit/livechat/admin/*` | the admin screens |
| `kit/public/livechat/widget.js` | the bubble |
| `supabase/livechat.sql` | the one Supabase table |
| `examples/coffee-shop` | a working demo site with the kit installed |
