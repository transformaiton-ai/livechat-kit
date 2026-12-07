<!-- Last updated: 2026-12-07 14:12 — Live Chat kit: step-by-step install, by hand. -->

# Installing the Live Chat kit by hand

Usually you just tell Claude Code: **"Install the live chat from https://github.com/transformaiton-ai/livechat-kit"**.
It follows [AGENTS.md](AGENTS.md). This page is the same thing step by step, for checking or doing it yourself.

## Part A — Next.js website (App Router)

You need Node.js 20+ and Git Bash (on Windows, PowerShell blocks `npm`: use Git Bash, or type `npm.cmd`).

1. Open Git Bash in the folder **above** the website, for example `C:\sites`.
2. Get the kit:
   ```bash
   git clone https://github.com/transformaiton-ai/livechat-kit
   ```
3. Go into the website folder and run the installer:
   ```bash
   cd my-website
   node ../livechat-kit/install.mjs .
   ```
   It prints what it did and what's left.
4. Install the new packages:
   ```bash
   npm install
   ```
5. Start the site:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`. A chat bubble appears bottom right.
6. Open `http://localhost:3000/admin/live-chat`. The password is in the file `.env.local`
   (line `LIVECHAT_ADMIN_PASSWORD=`).
7. In the admin, top to bottom:
   - **AI**: paste the Claude key (from console.anthropic.com → API keys), keep the cheapest model, and set the monthly cap.
   - **Website**: type the site address and press **Scan**.
   - **Training**: press **Suggest questions**, answer the ones that matter, and add facts.
   - **Rules & tone**: decide what the chat may and may not say, and when it hands over to a person.
   - **Booking**: meetings (built-in times or your Cal.com/Calendly link), events with seats, and the email for new leads.
   - **Email**: how booking confirmations are sent (SMTP from the hosting's mailbox, or Resend).
   - **Look**: the name, colours, logo, greeting and bubble position.
8. When putting the site online, add `LIVECHAT_SECRET` and `LIVECHAT_ADMIN_PASSWORD` to the hosting's environment
   variables (copy them from `.env.local`). **Never change `LIVECHAT_SECRET` later**: saved keys would stop working.

**Hosting without a lasting disk (Vercel, Netlify)?** Use Supabase:
- run `supabase/livechat.sql` in Supabase → SQL Editor;
- set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the hosting settings.

**Updating later:**
```bash
git -C ../livechat-kit pull
node ../livechat-kit/install.mjs .
```
Your settings, chats and `config.ts` stay.

## Part B — any other website (WordPress, Wix, Squarespace, Shopify, plain HTML)

The bubble is one line of code, but the chat's "brain" (API and admin) must run on a small Next.js site:
the **kit host**.

1. Make the kit host: copy the folder `examples/coffee-shop`, remove its pages, run Part A on it, and put it online.
   A subdomain of the client works well, for example `chat.client.com`.
2. In the kit host's admin → **Install**, add the client website's address (`https://www.client.com`) under
   **Websites allowed to use this chat**, and press Save.
3. Copy the script tag shown there. It looks like this:
   ```html
   <script src="https://chat.client.com/livechat/widget.js" defer></script>
   ```
4. Paste it into the client website, before `</body>`:
   - **WordPress**: a "header and footer scripts" plugin → Footer.
   - **Wix**: Settings → Custom code → Body – end.
   - **Squarespace**: Settings → Advanced → Code injection → Footer.
   - **Shopify**: Online Store → Themes → Edit code → `theme.liquid`, before `</body>`.
   - **Plain HTML**: in every page.
5. Reload the client website: the bubble is there.

## Buttons on the page that open the chat

- A link to `#chat` opens the chat.
- `data-livechat="meeting"` on a button opens "book a meeting".
- `data-livechat="event"` opens the events list.
- `data-livechat="person"` opens "talk to a person".

Example:
```html
<a href="#chat">Ask us anything</a>
<button data-livechat="event">Book a class</button>
```
