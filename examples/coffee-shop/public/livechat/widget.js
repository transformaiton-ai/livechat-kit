/* Last updated: 2026-12-09 13:27 — Live Chat kit: the chat bubble. One file, no build step, works on any website.
 *
 * On the website that runs the kit (Next.js), the <LiveChat /> component loads it. On any other website
 * (WordPress, Wix, plain HTML...), add one line before </body>:
 *   <script src="https://THE-KIT-SITE/livechat/widget.js" async></script>
 * and add that website's address in Admin → Live Chat → Install.
 *
 * Open it from your own buttons: link to #chat, or add data-livechat (="meeting", "event" or "person" to jump straight
 * there), or call window.LiveChatKit.open("event").
 * It draws inside a shadow root, so the website's styles can't break it and it can't break the website.
 */
(function () {
  "use strict";
  if (window.LiveChatKit) return;
  var me = document.currentScript;
  var src;
  try { src = new URL(me && me.src ? me.src : "/livechat/widget.js", location.href); } catch (e) { return; }
  var API = (me && me.getAttribute("data-api")) || src.origin + "/api/livechat";
  var SID_KEY = "livechat_sid";

  var cfg = null;
  var host, root, els = {};
  var st = { open: false, started: false, busy: false, sid: "", lead: null, bookings: [], abort: null };

  /* ---------- small helpers ---------- */

  function uuid() {
    try { return crypto.randomUUID(); } catch (e) {
      return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) { var r = (Math.random() * 16) | 0; return (c === "x" ? r : (r & 3) | 8).toString(16); });
    }
  }
  function sid(fresh) {
    try {
      var s = fresh ? "" : localStorage.getItem(SID_KEY);
      if (s) return s;
      s = uuid();
      localStorage.setItem(SID_KEY, s);
      return s;
    } catch (e) { return st.sid || uuid(); }
  }
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    (kids || []).forEach(function (c) { if (c != null) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }
  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.body ? "POST" : "GET", headers: opts.body ? { "Content-Type": "application/json" } : {}, cache: "no-store", signal: opts.signal };
    if (opts.body) init.body = JSON.stringify(opts.body);
    return fetch(API + "/" + path + (init.method === "GET" ? (path.indexOf("?") < 0 ? "?" : "&") + "_=" + Date.now() : ""), init);
  }
  function getJson(path, body) {
    return api(path, { body: body }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.__status = r.status; return j; }); });
  }
  /** Text with web addresses turned into links (never HTML from the server). */
  function linkify(el, text) {
    el.textContent = "";
    var re = /(https?:\/\/[^\s<>"')]+[^\s<>"').,!?;:])/g, last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) el.appendChild(document.createTextNode(text.slice(last, m.index)));
      el.appendChild(h("a", { href: m[1], target: "_blank", rel: "noopener noreferrer", text: m[1] }));
      last = m.index + m[1].length;
    }
    if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
  }
  function contrast(hex) {
    var n = parseInt((hex || "#2563eb").slice(1), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return (r * 299 + g * 587 + b * 114) / 1000 > 160 ? "#111" : "#fff";
  }
  var tzLocal = (function () { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ""; } })();
  function fmtDay(iso) { return new Date(iso).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }); }
  function fmtTime(iso) { return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); }
  function fmtWhen(iso) { return fmtDay(iso) + ", " + fmtTime(iso); }
  function hidden() {
    var p = location.pathname;
    return (cfg.hideOn || []).some(function (x) { return x.slice(-1) === "*" ? p.indexOf(x.slice(0, -1)) === 0 : p === x; });
  }

  /* ---------- drawing ---------- */

  var CSS = [
    ":host{all:initial}",
    "*{box-sizing:border-box;font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif}",
    ".lc{position:fixed;bottom:20px;z-index:2147483000;color:#111827;font-size:15px;line-height:1.45}",
    ".lc[data-pos=right]{right:20px}.lc[data-pos=left]{left:20px}",
    ".launcher{display:flex;align-items:center;gap:10px;height:56px;padding:0 20px 0 8px;border:0;border-radius:999px;background:var(--c);color:var(--ct);font-weight:700;font-size:15px;cursor:pointer;box-shadow:0 12px 32px rgba(0,0,0,.22);transition:transform .2s}",
    ".launcher:hover{transform:translateY(-2px)}.launcher.round{width:56px;padding:0;justify-content:center}",
    ".launcher .logo{width:40px;height:40px}.launcher.round .logo{display:none}",
    ".logo{display:grid;place-items:center;flex:none;width:36px;height:36px;border-radius:50%;background:#fff;color:var(--c);font-weight:800;overflow:hidden}",
    ".logo img{width:100%;height:100%;object-fit:cover}",
    ".panel{position:absolute;bottom:72px;width:380px;height:min(620px,calc(100vh - 120px));display:flex;flex-direction:column;background:#fff;border-radius:22px;overflow:hidden;box-shadow:0 30px 90px rgba(0,0,0,.28);transform-origin:bottom right;animation:pop .22s ease}",
    ".panel[hidden]{display:none}",
    ".lc[data-pos=right] .panel{right:0}.lc[data-pos=left] .panel{left:0;transform-origin:bottom left}",
    "@keyframes pop{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}",
    "header{display:flex;align-items:center;gap:10px;padding:12px 14px;background:var(--c);color:var(--ct)}",
    "header .t{flex:1;min-width:0}header b{display:block;font-size:15px}header small{display:block;font-size:12px;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".x{width:34px;height:34px;border:0;border-radius:50%;background:transparent;color:inherit;font-size:22px;cursor:pointer}.x:hover{background:rgba(255,255,255,.18)}",
    ".body{flex:1;overflow-y:auto;padding:16px 14px;background:#f8fafc;scroll-behavior:smooth}",
    ".m{max-width:86%;margin:0 0 10px;padding:10px 13px;border-radius:18px;white-space:pre-wrap;word-wrap:break-word;animation:up .25s ease}",
    "@keyframes up{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}",
    ".m.ai{background:#fff;border:1px solid #e5e7eb;border-top-left-radius:6px}",
    ".m.me{margin-left:auto;background:var(--c);color:var(--ct);border-top-right-radius:6px;width:fit-content}",
    ".m a{color:inherit;text-decoration:underline}",
    ".typing span{display:inline-block;width:6px;height:6px;margin:0 2px;border-radius:50%;background:#9ca3af;animation:b 1s infinite}",
    ".typing span:nth-child(2){animation-delay:.15s}.typing span:nth-child(3){animation-delay:.3s}",
    "@keyframes b{0%,80%,100%{opacity:.3}40%{opacity:1}}",
    ".chips{display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 12px}",
    ".chip{border:1px solid var(--c);background:#fff;color:var(--c);border-radius:999px;padding:7px 13px;font-size:14px;font-weight:600;cursor:pointer;text-align:left}",
    ".chip:hover,.chip.on{background:var(--c);color:var(--ct)}.chip:disabled{opacity:.4;cursor:default;background:#fff;color:var(--c)}",
    ".card{margin:2px 0 12px;padding:14px;background:#fff;border:1px solid #e5e7eb;border-radius:18px;animation:up .25s ease}",
    ".card h3{margin:0 0 4px;font-size:16px}.card p{margin:0 0 10px;color:#4b5563;font-size:13.5px}",
    ".days{display:flex;gap:6px;overflow-x:auto;padding-bottom:6px;margin-bottom:6px;scrollbar-width:thin}",
    ".days .chip{flex:none}",
    ".times{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;max-height:150px;overflow-y:auto;margin-bottom:10px}",
    ".times .chip{text-align:center;border-radius:12px;padding:8px 4px}",
    ".ev{display:block;width:100%;margin:0 0 6px;padding:10px 12px;border:1px solid #e5e7eb;border-radius:14px;background:#fff;text-align:left;cursor:pointer;font-size:14px}",
    ".ev:hover{border-color:var(--c)}.ev b{display:block}.ev small{color:#6b7280}.ev:disabled{opacity:.5;cursor:default}",
    "label{display:block;margin:0 0 8px;font-size:13px;font-weight:600;color:#374151}",
    "input,textarea{width:100%;margin-top:3px;padding:9px 11px;border:1px solid #d1d5db;border-radius:11px;font-size:15px;color:#111827;background:#fff;outline:none}",
    "input:focus,textarea:focus{border-color:var(--c);box-shadow:0 0 0 3px rgba(0,0,0,.06)}",
    "textarea{resize:none}",
    ".btn{display:block;width:100%;margin-top:4px;padding:11px;border:0;border-radius:12px;background:var(--c);color:var(--ct);font-weight:700;font-size:15px;cursor:pointer}",
    ".btn:disabled{opacity:.45;cursor:default}",
    ".link{display:block;margin:8px auto 0;border:0;background:none;color:#6b7280;font-size:13px;text-decoration:underline;cursor:pointer}",
    ".err{color:#b91c1c;font-size:13px;margin:6px 0 0}",
    ".done{text-align:center}.done .tick{display:grid;place-items:center;width:44px;height:44px;margin:0 auto 8px;border-radius:50%;background:var(--c);color:var(--ct);font-size:22px}",
    "form.in{display:flex;gap:8px;padding:10px;border-top:1px solid #e5e7eb;background:#fff}",
    "form.in input{margin:0;border-radius:999px;padding:10px 15px}",
    "form.in button{flex:none;border:0;border-radius:999px;padding:0 16px;background:var(--c);color:var(--ct);font-weight:700;cursor:pointer}",
    "form.in button:disabled{opacity:.45;cursor:default}",
    ".foot{padding:0 10px 8px;background:#fff;text-align:center;font-size:11px;color:#9ca3af}",
    ".foot button{border:0;background:none;color:inherit;font-size:11px;text-decoration:underline;cursor:pointer}",
    "@media (max-width:640px){.panel{position:fixed;inset:0;width:auto;height:auto;border-radius:0}.lc.open .launcher{display:none}}",
  ].join("\n");

  function logoEl() {
    var b = cfg.brand;
    var el = h("span", { class: "logo", "aria-hidden": "true" });
    if (b.logo) el.appendChild(h("img", { src: b.logo, alt: "" }));
    else el.textContent = (b.business || b.assistant || "?").trim().charAt(0).toUpperCase();
    return el;
  }

  function build() {
    host = h("div", { id: "livechat-kit" });
    root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
    var b = cfg.brand;
    host.style.setProperty("--c", b.color);
    host.style.setProperty("--ct", contrast(b.color));
    root.appendChild(h("style", { text: CSS + "\n:host{--c:" + b.color + ";--ct:" + contrast(b.color) + "}" }));
    els.launcher = h("button", { class: "launcher", type: "button", "aria-label": b.launcher, onclick: function () { st.open ? close() : open(); } }, [logoEl(), h("span", { class: "lbl", text: b.launcher })]);
    els.body = h("div", { class: "body", "aria-live": "polite" });
    els.input = h("input", { type: "text", maxlength: "800", placeholder: "Type your message", "aria-label": "Your message" });
    els.send = h("button", { type: "submit", text: "Send" });
    els.form = h("form", { class: "in", onsubmit: function (e) { e.preventDefault(); typed(); } }, [els.input, els.send]);
    var sub = [b.business, cfg.live ? "AI assistant" : ""].filter(Boolean).join(" · "); // nothing under the name when both are empty
    els.panel = h("div", { class: "panel", role: "dialog", "aria-label": b.assistant, hidden: true }, [
      h("header", null, [logoEl(), h("div", { class: "t" }, [h("b", { text: b.assistant }), sub ? h("small", { text: sub }) : null]), h("button", { class: "x", type: "button", "aria-label": "Close chat", text: "×", onclick: close })]),
      els.body,
      els.form,
      h("div", { class: "foot" }, [cfg.live ? "AI answers can be wrong · " : "", h("button", { type: "button", text: "Start over", onclick: restart })]),
    ]);
    els.wrap = h("div", { class: "lc", "data-pos": b.position === "left" ? "left" : "right" }, [els.panel, els.launcher]);
    root.appendChild(els.wrap);
    document.body.appendChild(host);
    root.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
  }

  function scroll() { requestAnimationFrame(function () { els.body.scrollTop = els.body.scrollHeight; }); }
  function clearExtras() { var x = els.body.querySelectorAll(".chips,.card,.typing"); for (var i = 0; i < x.length; i++) x[i].remove(); }
  function bubble(from, text) {
    var el = h("div", { class: "m " + from });
    linkify(el, text || "");
    els.body.appendChild(el);
    scroll();
    return el;
  }
  function typing() {
    var el = h("div", { class: "m ai typing", "aria-label": "Typing" }, [h("span"), h("span"), h("span")]);
    els.body.appendChild(el);
    scroll();
    return el;
  }
  function chips(list) {
    if (!list.length) return;
    els.body.appendChild(h("div", { class: "chips" }, list.map(function (c) { return h("button", { class: "chip", type: "button", text: c.label, onclick: function () { if (!st.busy) c.run(); } }); })));
    scroll();
  }
  function card(kids) {
    clearExtras();
    var el = h("div", { class: "card" }, kids);
    els.body.appendChild(el);
    scroll();
    return el;
  }
  function setBusy(v) { st.busy = v; els.send.disabled = v; }

  /* ---------- actions (buttons the owner set up, or the AI offered) ---------- */

  function actionChip(a) {
    var m = cfg.meetings;
    if (a === "meeting" && m.mode === "link") return { label: "📅 Pick a time", run: function () { window.open(m.link, "_blank", "noopener"); } };
    if (a === "meeting" && m.mode === "builtin") return { label: "📅 Book a " + m.title.toLowerCase(), run: function () { startMeeting(); } };
    if (a === "event" && cfg.events) return { label: "🎟️ See upcoming events", run: function () { startEvents(); } };
    if (a === "person") return { label: "💬 Talk to a person", run: function () { startPerson(); } };
    return null;
  }
  function actionChips(actions) { chips((actions || []).map(actionChip).filter(Boolean)); }

  function runButton(b) {
    if (b.action === "ask") return send(b.value || b.label);
    if (b.action === "link") return void (b.value && window.open(b.value, b.value.charAt(0) === "/" ? "_self" : "_blank", "noopener"));
    var c = actionChip(b.action);
    if (c) { bubble("me", b.label); c.run(); }
  }
  function starters() {
    chips(cfg.buttons.map(function (b) { return { label: b.label, run: function () { clearExtras(); runButton(b); } }; }));
  }

  /* ---------- starting, restoring, start over ---------- */

  function start(fresh) {
    st.started = true;
    st.sid = sid(fresh);
    els.body.textContent = "";
    if (fresh) { bubble("ai", cfg.brand.greeting); starters(); return Promise.resolve(); }
    var t = typing();
    return getJson("session?id=" + encodeURIComponent(st.sid)).then(function (j) {
      t.remove();
      var c = j && j.chat;
      if (c && c.turns && c.turns.some(function (x) { return x.from === "me"; })) {
        c.turns.forEach(function (x) { bubble(x.from, x.text); });
        st.lead = c.lead || null;
        st.bookings = c.bookings || [];
        var last = c.turns[c.turns.length - 1];
        if (last && last.from === "ai" && last.actions) actionChips(last.actions);
        if (st.bookings.length) chips(st.bookings.map(function (b) { return { label: "Your booking: " + b.title + ", " + fmtWhen(b.start), run: function () { doneCard(b, false); } }; }));
      } else { bubble("ai", cfg.brand.greeting); starters(); }
    }).catch(function () { t.remove(); bubble("ai", cfg.brand.greeting); starters(); });
  }
  function restart() {
    if (st.abort) st.abort.abort();
    setBusy(false);
    st.lead = null; st.bookings = [];
    start(true);
    els.input.focus();
  }

  /* ---------- talking to the AI ---------- */

  function typed() {
    var text = els.input.value.trim();
    if (!text || st.busy) return;
    els.input.value = "";
    send(text);
  }

  function send(text) {
    clearExtras();
    bubble("me", text);
    setBusy(true);
    var t = typing(), out = null, actions = [];
    st.abort = typeof AbortController !== "undefined" ? new AbortController() : null;
    var show = function (v) { if (t) { t.remove(); t = null; } if (!out) out = bubble("ai", ""); linkify(out, v); scroll(); };
    return api("chat", { body: { session: st.sid, text: text, page: location.href.slice(0, 280) }, signal: st.abort && st.abort.signal }).then(function (r) {
      var type = r.headers.get("content-type") || "";
      if (type.indexOf("ndjson") < 0) {
        return r.json().catch(function () { return {}; }).then(function (j) { show(j.message || "Sorry, something went wrong. Please try again."); actions = j.actions || []; });
      }
      var reader = r.body.getReader(), dec = new TextDecoder(), buf = "";
      function pump() {
        return reader.read().then(function (x) {
          if (x.done) return;
          buf += dec.decode(x.value, { stream: true });
          var nl;
          while ((nl = buf.indexOf("\n")) >= 0) {
            var line = buf.slice(0, nl); buf = buf.slice(nl + 1);
            if (!line) continue;
            var e; try { e = JSON.parse(line); } catch (err) { continue; }
            if (e.t === "text") show(e.v);
            else if (e.t === "end") { if (e.text) show(e.text); actions = e.actions || []; }
          }
          return pump();
        });
      }
      return pump();
    }).catch(function (err) {
      if (err && err.name === "AbortError") return;
      show("I couldn't connect just now. Please try again in a moment.");
    }).then(function () {
      if (t) t.remove();
      setBusy(false);
      actionChips(actions);
    });
  }

  /* ---------- contact details (shared by booking and "talk to a person") ---------- */

  function field(label, type, key, opts) {
    opts = opts || {};
    var input = h(type === "textarea" ? "textarea" : "input", { type: type === "textarea" ? null : type, rows: type === "textarea" ? "3" : null, autocomplete: opts.auto || null, maxlength: opts.max || "200" });
    input.value = (st.lead && st.lead[key]) || "";
    return { key: key, el: h("label", null, [label, input]), input: input };
  }
  function detailsForm(opts) {
    var fs = [field("Your name", "text", "name", { auto: "name", max: "100" }), field("Email", "email", "email", { auto: "email" })];
    if (opts.phone) fs.push(field(opts.phoneRequired ? "Phone" : "Phone (optional)", "tel", "phone", { auto: "tel", max: "40" }));
    if (opts.message) fs.push(field(opts.message, "textarea", "message", { max: "1500" }));
    var err = h("p", { class: "err", role: "alert" });
    var btn = h("button", { class: "btn", type: "submit", text: opts.submit });
    var form = h("form", { onsubmit: function (e) {
      e.preventDefault();
      var v = {};
      fs.forEach(function (f) { v[f.key] = f.input.value.trim(); });
      if (!v.name) return void (err.textContent = "Please add your name.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) return void (err.textContent = "Please check your email address.");
      if (opts.phoneRequired && !v.phone) return void (err.textContent = "Please add your phone number.");
      err.textContent = "";
      btn.disabled = true;
      st.lead = { name: v.name, email: v.email, phone: v.phone || "" };
      Promise.resolve(opts.onSubmit(v)).then(function (msg) { if (msg) { err.textContent = msg; btn.disabled = false; } }, function () { err.textContent = "Couldn't send. Please try again."; btn.disabled = false; });
    } }, fs.map(function (f) { return f.el; }).concat([btn, err]));
    return form;
  }

  /* ---------- talk to a person ---------- */

  function startPerson() {
    card([
      h("h3", { text: "Talk to a person" }),
      h("p", { text: "Leave your details and a message. " + (cfg.brand.business || "The team") + " will reply by email." }),
      detailsForm({ phone: true, message: "Your message", submit: "Send message", onSubmit: function (v) {
        return getJson("lead", { session: st.sid, name: v.name, email: v.email, phone: v.phone, message: v.message, page: location.href.slice(0, 280) }).then(function (j) {
          if (!j.ok) return j.message || "Couldn't send. Please try again.";
          clearExtras();
          bubble("ai", j.text);
        });
      } }),
      h("button", { class: "link", type: "button", text: "Never mind", onclick: clearExtras }),
    ]);
  }

  /* ---------- book a meeting (built-in times) ---------- */

  function startMeeting() {
    var m = cfg.meetings;
    var box = card([h("h3", { text: "Book a " + m.title.toLowerCase() }), h("p", { text: m.minutes + " minutes" + (m.where ? " · " + m.where : "") }), typing()]);
    api("slots?tz=" + encodeURIComponent(tzLocal)).then(function (r) { return r.json(); }).then(function (j) {
      var days = (j && j.days) || [];
      box.lastChild.remove();
      if (!days.length) {
        box.appendChild(h("p", { text: "There are no open times in the next few days." }));
        box.appendChild(h("button", { class: "btn", type: "button", text: "Leave a message instead", onclick: startPerson }));
        return;
      }
      var di = 0, pick = "";
      var dayRow = h("div", { class: "days" });
      var grid = h("div", { class: "times" });
      var next = h("button", { class: "btn", type: "button", text: "Choose a time", disabled: true, onclick: function () { meetingDetails(pick); } });
      function draw() {
        dayRow.textContent = ""; grid.textContent = "";
        days.forEach(function (d, i) { dayRow.appendChild(h("button", { class: "chip" + (i === di ? " on" : ""), type: "button", text: fmtDay(d.times[0]), onclick: function () { di = i; pick = ""; draw(); } })); });
        days[di].times.forEach(function (t) { grid.appendChild(h("button", { class: "chip" + (t === pick ? " on" : ""), type: "button", text: fmtTime(t), onclick: function () { pick = t; draw(); } })); });
        next.disabled = !pick;
        next.textContent = pick ? "Continue: " + fmtWhen(pick) : "Choose a time";
      }
      draw();
      box.appendChild(h("p", { text: "Times in your time zone." }));
      box.appendChild(dayRow); box.appendChild(grid); box.appendChild(next);
      scroll();
    }).catch(function () {
      box.lastChild.remove();
      box.appendChild(h("p", { class: "err", text: "Couldn't load the times. Please try again." }));
    });
  }

  function meetingDetails(start) {
    var m = cfg.meetings;
    card([
      h("h3", { text: m.title + ": " + fmtWhen(start) }),
      h("p", { text: "Who is it for? We'll send the confirmation by email." }),
      detailsForm({ phone: true, phoneRequired: cfg.askPhone, message: "Anything we should know? (optional)", submit: "Confirm booking", onSubmit: function (v) {
        return getJson("book", { session: st.sid, type: "meeting", start: start, name: v.name, email: v.email, phone: v.phone, note: v.message }).then(function (j) {
          if (!j.ok) { if (j.taken) { startMeeting(); bubble("ai", j.message); return; } return j.message || "Couldn't book. Please try again."; }
          st.bookings.push(j.booking);
          doneCard(j.booking, j.emailed);
        });
      } }),
      h("button", { class: "link", type: "button", text: "Pick another time", onclick: startMeeting }),
    ]);
  }

  /* ---------- seats at an event ---------- */

  function startEvents() {
    var box = card([h("h3", { text: "Upcoming events" }), typing()]);
    api("events").then(function (r) { return r.json(); }).then(function (j) {
      var list = (j && j.events) || [];
      box.lastChild.remove();
      if (!list.length) { box.appendChild(h("p", { text: "No events are open for booking right now." })); return; }
      list.forEach(function (e) {
        box.appendChild(h("button", { class: "ev", type: "button", disabled: e.left <= 0, onclick: function () { eventSeats(e); } }, [
          h("b", { text: e.title }),
          h("small", { text: fmtWhen(e.start) + (e.price ? " · " + e.price : "") + " · " + (e.left > 0 ? e.left + " seat" + (e.left === 1 ? "" : "s") + " left" : "Full") }),
        ]));
      });
      scroll();
    }).catch(function () { box.lastChild.remove(); box.appendChild(h("p", { class: "err", text: "Couldn't load the events. Please try again." })); });
  }

  function eventSeats(e) {
    var max = Math.min(6, e.left), n = 1;
    var row = h("div", { class: "chips" });
    function draw() {
      row.textContent = "";
      for (var i = 1; i <= max; i++) (function (i) { row.appendChild(h("button", { class: "chip" + (i === n ? " on" : ""), type: "button", text: String(i), onclick: function () { n = i; draw(); } })); })(i);
    }
    draw();
    card([
      h("h3", { text: e.title }),
      h("p", { text: fmtWhen(e.start) + (e.price ? " · " + e.price : "") }),
      e.about ? h("p", { text: e.about }) : null,
      h("label", { text: "How many seats?" }),
      row,
      detailsForm({ phone: true, phoneRequired: cfg.askPhone, submit: "Book my seats", onSubmit: function (v) {
        return getJson("book", { session: st.sid, type: "event", eventId: e.id, seats: n, name: v.name, email: v.email, phone: v.phone }).then(function (j) {
          if (!j.ok) return j.message || "Couldn't book. Please try again.";
          st.bookings.push(j.booking);
          doneCard(j.booking, j.emailed);
        });
      } }),
      h("button", { class: "link", type: "button", text: "Back to the events", onclick: startEvents }),
    ]);
  }

  /* ---------- booked ---------- */

  function doneCard(b, emailed) {
    var cancelBox = h("div");
    function askCancel() {
      cancelBox.textContent = "";
      cancelBox.appendChild(h("p", { text: "Cancel this booking?" }));
      cancelBox.appendChild(h("button", { class: "btn", type: "button", text: "Yes, cancel it", onclick: function (ev) {
        ev.target.disabled = true;
        getJson("cancel", { session: st.sid, id: b.id }).then(function (j) {
          if (!j.ok) { ev.target.disabled = false; cancelBox.appendChild(h("p", { class: "err", text: j.message || "Couldn't cancel. Please try again." })); return; }
          st.bookings = st.bookings.filter(function (x) { return x.id !== b.id; });
          clearExtras();
          bubble("ai", "Your booking is cancelled. You're welcome to book again any time.");
        });
      } }));
      cancelBox.appendChild(h("button", { class: "link", type: "button", text: "Keep it", onclick: function () { cancelBox.textContent = ""; cancelBox.appendChild(cancelLink); } }));
    }
    var cancelLink = h("button", { class: "link", type: "button", text: "Cancel booking", onclick: askCancel });
    cancelBox.appendChild(cancelLink);
    var c = card([
      h("div", { class: "done" }, [
        h("div", { class: "tick", text: "✓" }),
        h("h3", { text: "You're booked!" }),
        h("p", { text: b.title + (b.seats ? " · " + b.seats + " seat" + (b.seats === 1 ? "" : "s") : "") }),
        h("p", { text: fmtWhen(b.start) }),
        emailed ? h("p", { text: "A confirmation is on its way to " + ((st.lead && st.lead.email) || "your inbox") + "." }) : null,
      ]),
      cancelBox,
    ]);
    c.classList.add("booked");
  }

  /* ---------- open / close ---------- */

  function open(action) {
    if (!cfg) return;
    st.open = true;
    els.panel.hidden = false;
    els.wrap.classList.add("open");
    els.launcher.classList.add("round");
    els.launcher.setAttribute("aria-label", "Close chat");
    els.launcher.querySelector(".lbl").textContent = "×";
    var ready = st.started ? Promise.resolve() : start(false);
    ready.then(function () {
      if (action === "meeting" || action === "event" || action === "person") { var c = actionChip(action); if (c) c.run(); }
      if (window.innerWidth > 640) els.input.focus();
    });
  }
  function close() {
    if (!cfg) return;
    st.open = false;
    els.panel.hidden = true;
    els.wrap.classList.remove("open");
    els.launcher.classList.remove("round");
    els.launcher.setAttribute("aria-label", cfg.brand.launcher);
    els.launcher.querySelector(".lbl").textContent = cfg.brand.launcher;
  }

  window.LiveChatKit = { open: open, close: close };

  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest('a[href="#chat"], [data-livechat]') : null;
    if (!t || !cfg) return;
    e.preventDefault();
    open(t.getAttribute("data-livechat") || "");
  });

  function init() {
    fetch(API + "/config?_=" + Date.now(), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("status " + r.status);
      return r.json();
    }).then(function (c) {
      cfg = c;
      build();
      var last = "";
      var check = function () { if (location.pathname !== last) { last = location.pathname; host.style.display = hidden() ? "none" : ""; if (hidden() && st.open) close(); } };
      check();
      setInterval(check, 700); // pages that change without reloading (Next.js, React)
      if (location.hash === "#chat") open("");
    }).catch(function (err) {
      console.warn("[Live Chat] couldn't load the chat settings from " + API + ". If this website isn't the one running the kit, add it in Admin → Live Chat → Install.", err);
    });
  }
  if (document.body) init(); else document.addEventListener("DOMContentLoaded", init);
})();
