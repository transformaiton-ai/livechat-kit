<!-- Last updated: 2026-12-07 14:12 — Live Chat kit: what it is, in plain words. -->

# Live Chat kit

A chat bubble for any client website. It answers customers with AI, books meetings and event seats, and
collects leads. Each client sets it up in their own **Live Chat** admin section; nothing is fixed to one business.

## How to add it to a client's website

Open Claude Code in the client's website folder and type:

> **Install the live chat from https://github.com/transformaiton-ai/livechat-kit (follow its AGENTS.md)**

Claude Code adds the bubble and the admin section, then tells you where to click.
(Doing it by hand? See [INSTALL.md](INSTALL.md).)

## What the owner sets up in Admin → Live Chat

| Tab | What it's for |
|---|---|
| **Look** | name, colours, logo, greeting, left or right |
| **Website** | scans the site so the chat knows what's on it |
| **Training** | the AI suggests questions customers will ask; the owner answers them and adds facts. Questions the chat couldn't answer show up here too |
| **Rules & tone** | friendly or formal, short or detailed, what it must always and never say, when to hand over to a person, the quick buttons |
| **Booking** | meetings (built-in times, or a Cal.com/Calendly link), events with seats, and the email that gets new leads |
| **AI** | the Claude key, the model (cheapest by default), and monthly and daily spend caps |
| **Email** | how confirmations are sent (the hosting's mailbox, or Resend) |
| **Install** | the code for other websites, and which websites may use the chat |
| **Chats / Bookings** | every conversation and booking |

Keys and passwords are typed into the admin screen only. They are saved locked (encrypted) and never shown again.
If the AI has no key, is paused or hits the cap, the chat keeps going with the owner's written answers.

## Try the demo (a made-up coffee shop)

1. Open **Git Bash**.
2. Type:
   ```bash
   cd /c/livechat-kit/examples/coffee-shop
   npm.cmd install
   npm.cmd run dev
   ```
3. Open **http://localhost:3010**. The bubble is bottom right. Try "Book a class".
4. Open **http://localhost:3010/admin/live-chat**. The password is in `examples/coffee-shop/.env.local`, on the line
   `LIVECHAT_ADMIN_PASSWORD=`. (No `.env.local` yet? Run `node ../../install.mjs .` in that folder once and it makes one.)
5. To stop the demo, press **Ctrl+C** in Git Bash.

## What's inside

- `kit/` — the chat itself (copied into each website by the installer)
- `install.mjs` — the installer
- `AGENTS.md` — instructions for Claude Code and other AI assistants
- `INSTALL.md` — the same, step by step for people
- `supabase/livechat.sql` — only for websites that save in Supabase
- `examples/coffee-shop` — the demo

## Good to know

- The chat's own texts (buttons, forms) are in English for now.
- Claude is the only AI for now.
- Booking times are shown in the visitor's own time zone.
