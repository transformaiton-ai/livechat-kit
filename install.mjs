#!/usr/bin/env node
// Last updated: 2026-12-07 14:05 — Live Chat kit installer: copies the kit into a Next.js (App Router) website, or updates it.
/**
 * Usage (from anywhere):
 *   node <kit folder>/install.mjs <website folder> [--admin-path /admin/live-chat] [--no-layout]
 *
 * What it does (safe to run again to update the kit):
 *   1. copies kit/livechat/          → <site>/src/livechat/  (or <site>/livechat/ when there is no src/ folder)
 *      (config.ts is kept if it is already there: it is the site's own file)
 *   2. copies kit/public/livechat/   → <site>/public/livechat/   (the chat bubble script)
 *   3. writes the API route          → <app>/api/livechat/[...path]/route.ts
 *      and the admin page            → <app>/admin/live-chat/page.tsx (or --admin-path)
 *   4. adds <LiveChat /> to the root layout, just before </body> (skip with --no-layout)
 *   5. adds the packages it needs to package.json (@anthropic-ai/sdk, nodemailer)
 *   6. adds .livechat-data/ to .gitignore, the settings to .env.example, and a local LIVECHAT_SECRET and
 *      LIVECHAT_ADMIN_PASSWORD to .env.local (only if they are missing; .env.local is never committed)
 * Then: npm install, npm run dev, open the admin page.
 */
import { randomBytes } from "crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, copyFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const KIT = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const target = path.resolve(args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--admin-path") ?? ".");
const adminPath = "/" + opt("--admin-path", "/admin/live-chat").replace(/^\/+|\/+$/g, "");

const say = (s) => console.log(s);
const fail = (s) => {
  console.error(`\n✗ ${s}\n`);
  process.exit(1);
};
const rel = (from, to) => {
  let r = path.relative(from, to).split(path.sep).join("/");
  if (!r.startsWith(".")) r = `./${r}`;
  return r;
};
const stamp = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/* ---------- 0. is it a Next.js App Router site? ---------- */

if (!existsSync(path.join(target, "package.json"))) fail(`No package.json in ${target}. Give the website's folder.`);
const pkg = JSON.parse(readFileSync(path.join(target, "package.json"), "utf8"));
const nextVer = pkg.dependencies?.next ?? pkg.devDependencies?.next;
if (!nextVer) fail("This isn't a Next.js website (no \"next\" in package.json). Use the script tag instead: see INSTALL.md, part B.");
const appDir = ["src/app", "app"].map((d) => path.join(target, d)).find((d) => existsSync(d));
if (!appDir) fail("No app/ or src/app/ folder: the kit needs the Next.js App Router. (A Pages Router site can add an app/ folder next to pages/.)");
const srcDir = existsSync(path.join(target, "src")) && appDir.includes(`${path.sep}src${path.sep}`) ? path.join(target, "src") : target;
const libDir = path.join(srcDir, "livechat");
say(`\nInstalling the Live Chat kit into ${target}`);
say(`  Next.js ${nextVer}, app folder: ${rel(target, appDir)}, kit folder: ${rel(target, libDir)}, admin page: ${adminPath}\n`);

/* ---------- 1–2. copy the kit ---------- */

function copyDir(from, to, keep = []) {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) {
    const a = path.join(from, name);
    const b = path.join(to, name);
    if (statSync(a).isDirectory()) copyDir(a, b, keep);
    else if (keep.includes(path.relative(libDir, b).split(path.sep).join("/")) && existsSync(b)) say(`  kept   ${rel(target, b)} (the site's own settings)`);
    else copyFileSync(a, b);
  }
}
copyDir(path.join(KIT, "kit", "livechat"), libDir, ["config.ts"]);
say(`  copied ${rel(target, libDir)}/`);
copyDir(path.join(KIT, "kit", "public", "livechat"), path.join(target, "public", "livechat"));
say("  copied public/livechat/widget.js");

// The admin path lives in config.ts (kept on updates): set it on a first install.
const cfgFile = path.join(libDir, "config.ts");
const cfg = readFileSync(cfgFile, "utf8");
if (cfg.includes('adminPath: "/admin/live-chat"') && adminPath !== "/admin/live-chat") writeFileSync(cfgFile, cfg.replace('adminPath: "/admin/live-chat"', `adminPath: "${adminPath}"`));

/* ---------- 3. the API route and the admin page ---------- */

const write = (file, text, what) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  say(`  wrote  ${rel(target, file)}  (${what})`);
};
const routeFile = path.join(appDir, "api", "livechat", "[...path]", "route.ts");
write(
  routeFile,
  `// Last updated: ${stamp()} — Live Chat kit: every /api/livechat/... request (written by the kit's install.mjs; don't edit, re-run it to update).
export { GET, POST, OPTIONS } from "${rel(path.dirname(routeFile), path.join(libDir, "server", "router"))}";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
`,
  "the chat's API",
);
const pageFile = path.join(appDir, ...adminPath.slice(1).split("/"), "page.tsx");
write(
  pageFile,
  `// Last updated: ${stamp()} — Live Chat kit: Admin → Live Chat (written by the kit's install.mjs; don't edit, re-run it to update).
import { LiveChatAdmin } from "${rel(path.dirname(pageFile), path.join(libDir, "admin", "LiveChatAdmin"))}";

export const metadata = { title: "Live Chat · Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function LiveChatAdminPage() {
  return <LiveChatAdmin />;
}
`,
  "the admin section",
);

/* ---------- 4. <LiveChat /> in the root layout ---------- */

const layout = ["layout.tsx", "layout.jsx", "layout.js"].map((f) => path.join(appDir, f)).find((f) => existsSync(f));
if (flag("--no-layout")) say("  skipped the layout (--no-layout): add <LiveChat /> yourself, see INSTALL.md");
else if (!layout) say("  ! no root layout found: add <LiveChat /> to it yourself, see INSTALL.md");
else {
  let text = readFileSync(layout, "utf8");
  if (/<LiveChat\s*\/>/.test(text)) say(`  ok     ${rel(target, layout)} already has <LiveChat />`);
  else if ((text.match(/<\/body>/g) ?? []).length !== 1) say(`  ! couldn't place <LiveChat /> in ${rel(target, layout)}: add it just before </body> yourself`);
  else {
    const imp = `import { LiveChat } from "${rel(path.dirname(layout), path.join(libDir, "LiveChat"))}";\n`;
    const lines = text.split("\n");
    // put the import after the last line of the import block (one-line imports, or the "} from ..." line that ends one)
    let end = -1;
    for (let i = 0; i < lines.length; i++) if (/^import\s[\s\S]*?from\s+["'][^"']+["'];?\s*$/.test(lines[i]) || /^\}\s*from\s+["'][^"']+["'];?\s*$/.test(lines[i]) || /^import\s+["'][^"']+["'];?\s*$/.test(lines[i])) end = i;
    lines.splice(end + 1, 0, imp.trimEnd());
    text = lines.join("\n").replace(/(\n?)(\s*)<\/body>/, (m, nl, sp) => `${nl}${sp}  <LiveChat />${nl}${sp}</body>`);
    writeFileSync(layout, text);
    say(`  added  <LiveChat /> to ${rel(target, layout)}`);
  }
}

/* ---------- 5. packages ---------- */

const NEED = { dependencies: { "@anthropic-ai/sdk": "^1.8.0", nodemailer: "^10.5.0" }, devDependencies: { "@types/nodemailer": "^8.0.2" } };
let addedPkgs = [];
for (const [sec, list] of Object.entries(NEED)) {
  for (const [name, ver] of Object.entries(list)) {
    if (pkg.dependencies?.[name] || pkg.devDependencies?.[name]) continue;
    pkg[sec] = { ...(pkg[sec] ?? {}), [name]: ver };
    addedPkgs.push(name);
  }
}
if (addedPkgs.length) {
  for (const sec of ["dependencies", "devDependencies"]) if (pkg[sec]) pkg[sec] = Object.fromEntries(Object.entries(pkg[sec]).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(path.join(target, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
  say(`  added  ${addedPkgs.join(", ")} to package.json (run npm install)`);
}

/* ---------- 6. .gitignore, .env.example, .env.local ---------- */

const append = (file, lines, test) => {
  const p = path.join(target, file);
  const text = existsSync(p) ? readFileSync(p, "utf8") : "";
  if (test(text)) return false;
  writeFileSync(p, `${text}${text && !text.endsWith("\n") ? "\n" : ""}${lines}\n`);
  return true;
};
if (append(".gitignore", "\n# Live Chat kit: the chat's saved data (settings, chats, bookings, encrypted keys)\n.livechat-data/", (t) => t.includes(".livechat-data"))) say("  added  .livechat-data/ to .gitignore");
if (
  append(
    ".env.example",
    `
# Live Chat kit (set these in the hosting settings; never commit real values)
LIVECHAT_SECRET=            # a long random text, 32+ characters: locks the saved keys and signs the admin sign-in
LIVECHAT_ADMIN_PASSWORD=    # the password for ${adminPath} (not needed if config.ts → isSiteAdmin uses the site's own admin sign-in)
# LIVECHAT_DATA_DIR=        # optional: where the chat's files are saved (default .livechat-data/)
# SUPABASE_URL=             # optional: save in Supabase instead of files (run supabase/livechat.sql from the kit first)
# SUPABASE_SERVICE_ROLE_KEY=`,
    (t) => t.includes("LIVECHAT_SECRET"),
  )
)
  say("  added  the Live Chat settings to .env.example");

const envLocal = path.join(target, ".env.local");
const local = existsSync(envLocal) ? readFileSync(envLocal, "utf8") : "";
const gitignore = existsSync(path.join(target, ".gitignore")) ? readFileSync(path.join(target, ".gitignore"), "utf8") : "";
const localIgnored = /^\.env\*?(\.local)?$|^\.env\*$|^\.env\.local$|^\.env\*\.local$/m.test(gitignore) || gitignore.includes(".env.local") || gitignore.includes(".env*");
if (!localIgnored) append(".gitignore", ".env.local", (t) => t.includes(".env.local"));
let madePassword = false;
const add = [];
if (!/^LIVECHAT_SECRET=\S{16,}/m.test(local)) add.push(`LIVECHAT_SECRET=${randomBytes(32).toString("base64url")}`);
if (!/^LIVECHAT_ADMIN_PASSWORD=\S{8,}/m.test(local)) {
  add.push(`LIVECHAT_ADMIN_PASSWORD=${randomBytes(9).toString("base64url")}`);
  madePassword = true;
}
if (add.length) {
  writeFileSync(envLocal, `${local}${local && !local.endsWith("\n") ? "\n" : ""}\n# Live Chat kit, for this computer only (the live site gets its own values in the hosting settings)\n${add.join("\n")}\n`);
  say(`  added  ${add.map((l) => l.split("=")[0]).join(" and ")} to .env.local (this computer only)`);
}

/* ---------- done ---------- */

say(`
✓ Live Chat kit installed.

Next:
  1. Install the packages:   npm install        (Windows PowerShell: npm.cmd install)
  2. Start the site:         npm run dev
  3. Open the admin:         http://localhost:3000${adminPath}
     ${madePassword ? "The local admin password is in .env.local (LIVECHAT_ADMIN_PASSWORD)." : "Sign in with LIVECHAT_ADMIN_PASSWORD from .env.local."}
  4. On the live site, add LIVECHAT_SECRET and LIVECHAT_ADMIN_PASSWORD in the hosting settings (new values, not these).
  5. If the site has an admin menu, add a link to ${adminPath} called "Live Chat".
`);
