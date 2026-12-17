// Achievements menu and toasts (achievements.mjs holds the list and rules).
// The menu is a dialog with category tabs, a grid of badge tiles and a detail panel; toasts slide in at the top edge,
// one at a time from a queue, and never take pointer input, so they never block the battle controls.
import { ACHIEVEMENTS, CATEGORIES, TIERS, TOTAL, status, rewardParts, earnedCount, treasureEarned, titlesFor, wornTitle } from "./achievements.mjs";

// Badge glyphs on a 24x24 grid (filled with the badge ink).
const G = {
 star: "M12 2.5l2.8 6 6.5.6-4.9 4.3 1.5 6.4L12 16.5l-5.9 3.3 1.5-6.4-4.9-4.3 6.5-.6z",
 flag: "M5 2.5h2v19H5zM8 3.5h11l-2.6 4.2L19 12H8z",
 leaf: "M20 3.5C9 3.5 4 9 4 15c0 2 .6 3.6 1.4 4.8L3.6 21.6l1.2 1.2 2-2C8 21.6 9.6 22 11 22c6 0 10-6 9-18.5zM8.4 17.2c2.4-4 5.4-6.8 9-8.6-2.8 2.4-5.2 5.4-7.5 9.4z",
 wave: "M2 9c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2v3c-2.5 0-2.5-2-5-2s-2.5 2-5 2-2.5-2-5-2-2.5 2-5 2zm0 7c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2v3c-2.5 0-2.5-2-5-2s-2.5 2-5 2-2.5-2-5-2-2.5 2-5 2z",
 snow: "M11 1.5h2v4.2l2.5-2.5 1.4 1.4-3.9 3.9v2.3l2-1.2 1.4-5.3 1.9.5-.9 3.4 3.6-2.1 1 1.7-3.6 2.1 3.4.9-.5 1.9-5.3-1.4-2 1.2 2 1.2 5.3-1.4.5 1.9-3.4.9 3.6 2.1-1 1.7-3.6-2.1.9 3.4-1.9.5-1.4-5.3-2-1.2v2.3l3.9 3.9-1.4 1.4-2.5-2.5v4.2h-2v-4.2l-2.5 2.5-1.4-1.4 3.9-3.9v-2.3l-2 1.2-1.4 5.3-1.9-.5.9-3.4-3.6 2.1-1-1.7 3.6-2.1-3.4-.9.5-1.9 5.3 1.4 2-1.2-2-1.2-5.3 1.4-.5-1.9 3.4-.9-3.6-2.1 1-1.7 3.6 2.1-.9-3.4 1.9-.5 1.4 5.3 2 1.2V8.5L7.1 4.6l1.4-1.4L11 5.7z",
 mountain: "M1.5 20.5L9 7l3.5 6 2.5-4 7.5 11.5zM9 7l2 3.6-2 1.4-1.6-1.2z",
 flame: "M12 1.5c1 4-4 6.5-4 11.5 0 2.4 1.4 4.3 3 5-.8-1-1-2.2-.6-3.4.6-2 2.4-3 2.6-5.1 2 2.2 2.8 4.3 2.3 6.4-.2.9-.7 1.6-1.3 2.1C17 17.3 19 15 19 12c0-5.5-5-7.5-7-10.5zM6 15c0 4 3 7.5 6 7.5S18 19 18 15c-1 3-3.4 4.6-6 4.6S7 18 6 15z",
 crown: "M2.5 7l5 4.5L12 4l4.5 7.5 5-4.5-2 11.5h-15zM4.8 20h14.4v2H4.8z",
 dice: "M4 3.5h16a.5.5 0 0 1 .5.5v16a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5zM8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm8 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm-4-4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
 shield: "M12 1.8l8.5 3.2v6.3c0 5.4-3.6 9.6-8.5 11-4.9-1.4-8.5-5.6-8.5-11V5zm0 3.2L6.5 7v4.3c0 3.6 2.2 6.6 5.5 7.8z",
 sun: "M12 6.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM11 0h2v4h-2zm0 20h2v4h-2zM0 11h4v2H0zm20 0h4v2h-4zM3.5 4.9l1.4-1.4 2.8 2.8-1.4 1.4zm12.8 12.8l1.4-1.4 2.8 2.8-1.4 1.4zM3.5 19.1l2.8-2.8 1.4 1.4-2.8 2.8zM16.3 6.3l2.8-2.8 1.4 1.4-2.8 2.8z",
 book: "M3 4.5c3-1 6-1 8 .8v15.2c-2-1.6-5-1.6-8-.6zm18 0c-3-1-6-1-8 .8v15.2c2-1.6 5-1.6 8-.6z",
 tower: "M5 2.5h2.5v2H9v-2h2v2h2v-2h2v2h1.5v-2H19v6l-2 2v8.5h2.5v2.5h-15v-2.5H7V10.5l-2-2zm5.5 11v5.5h3v-5.5a1.5 1.5 0 0 0-3 0z",
 gem: "M6.5 3h11l4.5 6-10 12.5L2 9zm1 2L5 8.5h4.2L11 5zm9 0H13l1.8 3.5H19zM8 10.5l4 7.3 4-7.3z",
 sword: "M20.8 2l1.2 1.2-.6 4-9.6 9.6 1.6 1.6-1.4 1.4-1.8-1.8-3.3 3.3a1.6 1.6 0 1 1-2.2-2.2l3.3-3.3-1.8-1.8 1.4-1.4 1.6 1.6 9.6-9.6z",
 scroll: "M6 3h12a3 3 0 0 1 0 6h-1v9.5A2.5 2.5 0 0 1 14.5 21H5a3 3 0 0 1-3-3v-1h11v1a1 1 0 0 0 2 0V6A3 3 0 0 0 6 3zm1 6h7v1.6H7zm0 3.4h7V14H7z",
 bolt: "M13.5 1L4 13.5h6.5L9 23l10-13.5h-6.6z",
 coin: "M12 2.5c5 0 9 2 9 4.5v10c0 2.5-4 4.5-9 4.5s-9-2-9-4.5V7c0-2.5 4-4.5 9-4.5zm0 2c-4 0-6.8 1.4-6.8 2.5S8 9.5 12 9.5s6.8-1.4 6.8-2.5S16 4.5 12 4.5z",
 hourglass: "M5 1.5h14v2h-1.5c0 4-2.5 6-4.3 8.5 1.8 2.5 4.3 4.5 4.3 8.5H19v2H5v-2h1.5c0-4 2.5-6 4.3-8.5C9 9.5 6.5 7.5 6.5 3.5H5zm4 18.9h6c0-1.8-1.2-3.2-3-4.6-1.8 1.4-3 2.8-3 4.6z",
 skull: "M12 1.5c5 0 8.5 3.5 8.5 8.3 0 2.8-1.2 4.6-3 5.8v3.9h-2.3v-2h-1.6v2h-3.2v-2H8.8v2H6.5v-3.9c-1.8-1.2-3-3-3-5.8C3.5 5 7 1.5 12 1.5zM8.3 9a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zm7.4 0a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z",
 wing: "M22.5 3C15 3 9 6.5 6.5 11.5L2 13l3.3 1.4L3.5 20l5-3.5C14 16 20 11 22.5 3zM9.8 12.6c2.3-2.8 5.6-5 9.4-6.4-2.4 2.6-5.4 4.9-9.4 6.4z",
 eye: "M12 4.5c5.5 0 9.5 4.2 11 7.5-1.5 3.3-5.5 7.5-11 7.5S2.5 15.3 1 12c1.5-3.3 5.5-7.5 11-7.5zm0 3a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zm0 2.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4z",
 banner: "M4 1.5h2v21H4zm3 1h13v14.5l-6.5-3.5L7 17z",
 hoof: "M12 2.5c4.4 0 8 3.6 8 8 0 4.6-2.1 9-3.5 11H14v-6.4a2 2 0 0 0-4 0v6.4H7.5C6.1 19.5 4 15.1 4 10.5c0-4.4 3.6-8 8-8z",
 heart: "M12 21.5S2 15.4 2 8.6C2 5.5 4.3 3 7.2 3 9.3 3 11 4.3 12 6c1-1.7 2.7-3 4.8-3C19.7 3 22 5.5 22 8.6c0 6.8-10 12.9-10 12.9z",
 chest: "M3 9.5C3 5.9 6.5 3.5 12 3.5s9 2.4 9 6V11H3zm0 3h18v8.5H3zm7.5 1.5v3.5h3V14z",
 map: "M2 5l6.5-2.5 7 2.5L22 2.5v16.5l-6.5 2.5-7-2.5L2 21.5zm7.5.2v12.6l5 1.8V7z",
 moon: "M15.5 2.5A9.8 9.8 0 1 0 21.5 17 8 8 0 0 1 15.5 2.5z",
 hidden: "M12 2.5a6.5 6.5 0 0 1 6.5 6.5c0 2.7-1.6 4.2-3 5.4-1.1.9-1.9 1.6-1.9 2.6v.8h-3.2V17c0-2.4 1.5-3.6 2.8-4.7 1.2-1 2.1-1.8 2.1-3.3a3.3 3.3 0 0 0-6.6 0H5.5A6.5 6.5 0 0 1 12 2.5zm-1.6 16.8h3.2v3.2h-3.2z"
};
const TIER_RING = { bronze: ["#f0b47c", "#8c5226"], silver: ["#f2f6f8", "#7f8c93"], gold: ["#ffe9a3", "#b07a1c"] };
const CAT_FILL = { campaign: ["#3f7a4c", "#183424"], battle: ["#a04a35", "#3a1912"], commanders: ["#6b4b8f", "#26173a"], challenges: ["#2f6b93", "#112a3c"], modes: ["#2e7c7a", "#0f3131"], secrets: ["#4b4f5c", "#191b22"] };
const COLOR_FILL = { W: ["#c9b98a", "#5c4f2e"], U: ["#3c7fb4", "#122d45"], B: ["#6b5579", "#21182a"], R: ["#b4553a", "#43180e"], G: ["#4d8a46", "#17331a"] };
let uid = 0;
// Medallion: tier-colored rim, category (or mana color) disc, laurel notches and a glyph. Static markup from our own constants.
export function badgeSvg(a, { secret = false } = {}) {
 const id = "ab" + (++uid), [r1, r2] = TIER_RING[a.tier] || TIER_RING.bronze, [f1, f2] = (a.color && COLOR_FILL[a.color]) || CAT_FILL[a.cat] || CAT_FILL.secrets;
 const notches = Array.from({ length: 16 }, (_, i) => { const t = i / 16 * Math.PI * 2, x = 50 + Math.cos(t) * 44, y = 50 + Math.sin(t) * 44; return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.2"/>`; }).join("");
 const glyph = G[secret ? "hidden" : a.icon] || G.star;
 return `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><defs><linearGradient id="${id}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${r1}"/><stop offset="1" stop-color="${r2}"/></linearGradient><radialGradient id="${id}f" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="${f1}"/><stop offset="1" stop-color="${f2}"/></radialGradient></defs>`
  + `<circle cx="50" cy="52" r="47" fill="#0008"/><circle cx="50" cy="50" r="47" fill="url(#${id}r)"/><g fill="${r2}" opacity=".55">${notches}</g><circle cx="50" cy="50" r="37" fill="url(#${id}f)" stroke="${r2}" stroke-width="2"/>`
  + `<path d="M22 36a30 30 0 0 1 56 0" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="3" stroke-linecap="round"/>`
  + `<g transform="translate(26 26) scale(2)"><path d="${glyph}" fill="#00000066" transform="translate(.4 .8)"/><path d="${glyph}" fill="#fff4dc"/></g></svg>`;
}
const LOCK = '<svg class="ach-lock" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7.5a5 5 0 0 1 10 0V10h1.5v12h-13V10zm2.5 0h5V7.5a2.5 2.5 0 0 0-5 0z"/></svg>';
const fmt = n => n.toLocaleString("en-US");
const prettyDate = d => { const t = new Date(d + "T12:00:00"); return isNaN(t) ? d : t.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); };

export function mountAchievements({ doc, dialog, trigger, read, relic, cardArt, onWear, onSeen, beforeOpen, sound = () => {} }) {
 const el = (tag, cls = "", txt = "") => { const n = doc.createElement(tag); if (cls) n.className = cls; if (txt) n.textContent = txt; return n; };
 dialog.classList.add("ach-dialog");
 const head = el("header", "ach-head"), crest = el("span", "ach-crest"), titles = el("div", "ach-titles"), h2 = el("h2", "", "Achievements");
 h2.id = "achTitle"; dialog.setAttribute("aria-labelledby", "achTitle");
 crest.innerHTML = badgeSvg({ tier: "gold", cat: "campaign", icon: "crown" });
 const sum = el("p", "ach-sum"), meter = el("span", "ach-meter"), fill = el("span"); meter.append(fill); meter.setAttribute("aria-hidden", "true");
 const treasure = el("span", "ach-treasure");
 titles.append(h2, sum, meter);
 const close = el("button", "ach-close"); close.type = "button"; close.setAttribute("aria-label", "Close achievements"); close.append(el("span", "ach-close-x", "✕"), el("span", "ach-close-word", "Close")); close.addEventListener("click", () => dialog.close());
 head.append(crest, titles, treasure, close);
 const tabs = el("nav", "ach-tabs"); tabs.setAttribute("role", "tablist"); tabs.setAttribute("aria-label", "Achievement categories");
 const body = el("div", "ach-body"), grid = el("div", "ach-grid"), detail = el("aside", "ach-detail");
 grid.setAttribute("role", "listbox"); grid.setAttribute("aria-label", "Achievements"); grid.tabIndex = -1;
 detail.setAttribute("aria-live", "polite");
 body.append(grid, detail);
 let cat = "all", pick = null, visited = new Set(), tiles = [];
 const SHORT = { battle: "Towers", modes: "Daily", commanders: "Legends", challenges: "Trials" };
 const tabDefs = [{ id: "all", name: "All" }, ...CATEGORIES];
 const tabBtns = tabDefs.map(t => {
  const b = el("button", "ach-tab"); b.type = "button"; b.setAttribute("role", "tab"); b.dataset.cat = t.id;
  b.append(el("span", "ach-tab-name", t.name), el("span", "ach-tab-short", SHORT[t.id] || t.name), el("small", "ach-tab-count"), el("span", "ach-dot"));
  b.addEventListener("click", () => { sound(); show(t.id); });
  tabs.append(b); return b;
 });
 const tabWrap = el("div", "ach-tabwrap"); tabWrap.append(tabs); dialog.replaceChildren(head, tabWrap, body);
 const fades = () => { const max = tabs.scrollWidth - tabs.clientWidth; tabWrap.classList.toggle("more-l", tabs.scrollLeft > 4); tabWrap.classList.toggle("more-r", tabs.scrollLeft < max - 4); };
 tabs.addEventListener("scroll", fades, { passive: true }); new ResizeObserver(fades).observe(tabs);
 tabs.addEventListener("keydown", e => { if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return; const i = tabBtns.indexOf(doc.activeElement); if (i < 0) return; e.preventDefault(); const n = tabBtns[(i + (e.key === "ArrowRight" ? 1 : tabBtns.length - 1)) % tabBtns.length]; n.focus(); n.click(); });
 function listFor(c) { return ACHIEVEMENTS.filter(a => c === "all" || a.cat === c); }
 function show(c) {
  cat = c; visited.add(c);
  const ctx = read();
  for (const b of tabBtns) { const on = b.dataset.cat === c, list = listFor(b.dataset.cat), st = list.map(a => status(a, ctx)); b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; b.querySelector(".ach-tab-count").textContent = st.filter(s => s.earned).length + "/" + list.length; b.querySelector(".ach-dot").hidden = !st.some(s => s.fresh); }
  // Earned (newest first), then the closest to done, then untouched; secrets go last until found.
  const rows = listFor(c).map((a, i) => ({ a, s: status(a, ctx), i }));
  rows.sort((x, y) => (y.s.earned - x.s.earned) || (x.s.earned ? (y.s.fresh - x.s.fresh) || ((y.s.date || "").localeCompare(x.s.date || "")) : 0) || (!x.s.earned && !!x.a.secret) - (!y.s.earned && !!y.a.secret) || (x.s.earned ? 0 : y.s.pct - x.s.pct) || x.i - y.i);
  tiles = rows.map(({ a, s }) => tile(a, s));
  grid.replaceChildren(...tiles);
  const on = tabBtns.find(b => b.dataset.cat === c); on?.scrollIntoView({ block: "nearest", inline: "nearest" }); fades();
  grid.scrollTop = 0;
  const keep = tiles.find(t => t.dataset.id === pick) || tiles[0];
  select(keep, false);
 }
 function tile(a, s) {
  const hide = a.secret && !s.earned, b = el("button", "ach-tile"); b.type = "button"; b.setAttribute("role", "option"); b.dataset.id = a.id;
  b.dataset.state = s.earned ? "earned" : hide ? "secret" : "locked"; b.dataset.tier = a.tier;
  const badge = el("span", "ach-badge"); badge.innerHTML = badgeSvg(a, { secret: hide }) + (s.earned ? "" : LOCK);
  const txt = el("span", "ach-txt"), name = el("strong", "ach-name", hide ? "Secret achievement" : a.name), desc = el("span", "ach-desc", hide ? "Hint: " + a.hint : a.text);
  txt.append(name, desc);
  if (s.earned) txt.append(el("span", "ach-when", "✓ Earned " + prettyDate(s.date)));
  else if (!hide && s.goal > 1) { const pr = el("span", "ach-prog"), bar = el("span", "ach-bar"), f = el("span"); f.style.width = (s.pct * 100).toFixed(1) + "%"; bar.append(f); pr.append(bar, el("span", "ach-count", fmt(s.have) + " / " + fmt(s.goal))); txt.append(pr); }
  else if (!hide) txt.append(el("span", "ach-todo", "Not earned yet"));
  const rw = el("span", "ach-rewards");
  for (const p of rewardParts(a, relic.name)) rw.append(el("span", "ach-chip " + p.kind, hide && p.kind !== "gold" ? "Secret reward" : p.text));
  txt.append(rw);
  b.append(badge, txt);
  if (s.fresh) { b.append(el("span", "ach-new", "New")); b.classList.add("is-new"); }
  b.setAttribute("aria-label", (hide ? "Secret achievement. Hint: " + a.hint : a.name + ". " + a.text) + ". " + (s.earned ? "Earned." : hide ? "Locked." : "Locked, " + s.have + " of " + s.goal + ".") + " Reward: " + rewardParts(a, relic.name).map(p => p.text).join(", "));
  b.addEventListener("click", () => { sound(); select(b, true); });
  return b;
 }
 function select(b, focus) {
  if (!b) { detail.replaceChildren(); return; }
  for (const t of tiles) t.setAttribute("aria-selected", String(t === b));
  pick = b.dataset.id; if (focus) b.focus({ preventScroll: true }); b.scrollIntoView({ block: "nearest" });
  paintDetail(ACHIEVEMENTS.find(a => a.id === pick));
 }
 function paintDetail(a) {
  const ctx = read(), s = status(a, ctx), hide = a.secret && !s.earned;
  const big = el("div", "ach-big"); big.dataset.state = s.earned ? "earned" : "locked"; big.innerHTML = badgeSvg(a, { secret: hide }) + (s.earned ? "" : LOCK);
  const meta = el("p", "ach-meta", TIERS[a.tier] + " · " + CATEGORIES.find(c => c.id === a.cat).name + (hide && a.cat !== "secrets" ? " · Secret" : ""));
  const name = el("h3", "ach-dname", hide ? "Secret achievement" : a.name);
  const desc = el("p", "ach-ddesc", hide ? "This one stays hidden until you earn it. Hint: " + a.hint : a.text);
  const out = [big, meta, name, desc];
  if (s.earned) out.push(el("p", "ach-dwhen", "✓ Earned " + prettyDate(s.date)));
  else if (!hide && s.goal === 1) out.push(el("p", "ach-dwhen todo", "Not earned yet"));
  else if (!hide) { const pr = el("div", "ach-dprog"), bar = el("span", "ach-bar"), f = el("span"); f.style.width = (s.pct * 100).toFixed(1) + "%"; bar.append(f); pr.append(el("span", "", "Progress"), el("strong", "", fmt(s.have) + " / " + fmt(s.goal)), bar); out.push(pr); }
  const rw = el("div", "ach-dreward"); rw.append(el("h4", "", "Reward"));
  for (const p of rewardParts(a, relic.name)) {
   if (hide && p.kind !== "gold") { rw.append(el("p", "ach-rline", "A secret reward.")); continue; }
   if (p.kind === "gold") rw.append(el("p", "ach-rline gold", "◆ " + a.reward.gold + " Treasure, paid into your campaign."));
   else if (p.kind === "title") {
    const row = el("div", "ach-rtitle"), worn = wornTitle(ctx.p) === a.reward.title;
    row.append(el("span", "", "Title: “" + a.reward.title + "”"));
    if (s.earned) { const w = el("button", "ach-wear" + (worn ? " on" : ""), worn ? "Wearing" : "Wear title"); w.type = "button"; w.setAttribute("aria-pressed", String(worn)); w.addEventListener("click", () => { sound(); onWear(worn ? null : a.reward.title); paintDetail(a); }); row.append(w); }
    else row.append(el("small", "", "Shown under your level once earned."));
    rw.append(row);
   } else {
    const card = p.kind === "relic" ? relic.card(a.reward.relic) : relic.omen(a.reward.omen), box = el("div", "ach-rcard"), pic = el("span", "ach-rart"), info = el("div");
    const art = card && cardArt.get(card.name);
    // The achievement badge is the stand-in; card art covers it once the image actually loads.
    pic.innerHTML = badgeSvg(a); pic.classList.add("stand-in");
    if (art) { const img = doc.createElement("img"); img.alt = ""; img.decoding = "async"; img.addEventListener("load", () => pic.classList.add("has-art")); img.addEventListener("error", () => img.remove()); img.src = art.art; pic.append(img); }
    info.append(el("strong", "", (p.kind === "relic" ? "Relic · " : "Omen · ") + (card?.name || "")), el("small", "", card?.text || ""), el("small", "ach-rhow", p.kind === "relic" ? "Opens in campaign shops and packs." : "Turn it on in Gauntlet setup for +25% Treasure."));
    if (art) { const cr = el("small", "ach-credit", "Art: " + art.artist + " · via Scryfall"); info.append(cr); }
    box.append(pic, info); rw.append(box);
   }
  }
  out.push(rw);
  // Closest next: the nearest locked (non-secret) achievement in this tab, as a shortcut.
  const near = listFor(cat).filter(x => x.id !== a.id && !x.secret).map(x => ({ x, s: status(x, ctx) })).filter(r => !r.s.earned).sort((u, v) => v.s.pct - u.s.pct)[0];
  if (near) {
   const box = el("div", "ach-next"), go = el("button", "ach-next-btn"), bdg = el("span", "ach-badge"), t = el("span", "ach-next-txt"), bar = el("span", "ach-bar"), f = el("span");
   go.type = "button"; bdg.innerHTML = badgeSvg(near.x) + LOCK; f.style.width = (near.s.pct * 100).toFixed(1) + "%"; bar.append(f);
   t.append(el("strong", "", near.x.name), el("small", "", near.s.goal > 1 ? fmt(near.s.have) + " / " + fmt(near.s.goal) : near.x.text)); if (near.s.goal > 1) t.append(bar);
   go.append(bdg, t); go.addEventListener("click", () => { sound(); select(tiles.find(tl => tl.dataset.id === near.x.id), true); });
   box.append(el("h4", "", "Closest next"), go); out.push(box);
  }
  detail.replaceChildren(...out); detail.scrollTop = 0;
 }
 // Arrow keys move through the grid (columns worked out from the layout), Home/End jump.
 grid.addEventListener("keydown", e => {
  const i = tiles.findIndex(t => t.dataset.id === pick); if (i < 0) return;
  const top = tiles[0].offsetTop, cols = Math.max(1, tiles.filter(t => t.offsetTop === top).length);
  const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
  let n = step != null ? i + step : e.key === "Home" ? 0 : e.key === "End" ? tiles.length - 1 : -1;
  if (n < 0 || n >= tiles.length || n === i) return; e.preventDefault(); select(tiles[n], true);
 });
 function header() {
  const ctx = read(), got = earnedCount(ctx.p), pct = Math.round(got / TOTAL * 100);
  sum.textContent = got + " of " + TOTAL + " earned · " + pct + "%";
  fill.style.width = (got / TOTAL * 100).toFixed(1) + "%";
  const t = wornTitle(ctx.p);
  treasure.textContent = "◆ " + treasureEarned(ctx.p) + " Treasure earned" + (t ? " · “" + t + "”" : "");
 }
 function updateBadge() {
  const ctx = read(), got = earnedCount(ctx.p), fresh = (ctx.p.achNew || []).length, small = trigger.querySelector("small");
  if (small) small.textContent = fresh ? fresh + " new" : got + " / " + TOTAL;
  trigger.classList.toggle("has-new", fresh > 0);
  trigger.setAttribute("aria-label", "Achievements, " + got + " of " + TOTAL + " earned" + (fresh ? ", " + fresh + " new" : ""));
 }
 // Anything shown in a tab the player opened counts as seen when the menu closes.
 dialog.addEventListener("close", () => { const ids = ACHIEVEMENTS.filter(a => visited.has("all") || visited.has(a.cat)).map(a => a.id); onSeen(ids); visited = new Set(); updateBadge(); });
 function open(c = "all") { beforeOpen?.(); header(); pick = null; show(c); if (!dialog.open) dialog.showModal(); tabBtns.find(b => b.dataset.cat === c)?.focus(); }
 function refresh() { if (dialog.open) { header(); const keep = pick; show(cat); if (keep) select(tiles.find(t => t.dataset.id === keep), false); } updateBadge(); }
 trigger.addEventListener("click", () => open());
 updateBadge();
 return { open, refresh, updateBadge, artUpdated: () => { if (dialog.open && pick) paintDetail(ACHIEVEMENTS.find(a => a.id === pick)); } };
}

// Toasts: a small card slides down from the top edge for each achievement, one at a time; extra ones wait in a queue.
export function createToasts(doc, { relicName = id => id, sound = () => {}, reduced = () => false, avoid = null, corner = null } = {}) {
 const host = doc.createElement("div"); host.className = "ach-toasts"; host.setAttribute("role", "status"); host.setAttribute("aria-live", "polite");
 doc.body.append(host);
 const queue = []; let busy = false;
 // Sit below the game's own notice pill while it shows, so the two never overlap.
 function place() { host.classList.toggle("corner", !!corner?.()); const n = avoid?.(); const r = n && n.classList.contains("show") && getComputedStyle(n).opacity !== "0" ? n.getBoundingClientRect() : null; host.style.top = r && r.height ? Math.round(r.bottom + 6) + "px" : ""; }
 function next() {
  const item = queue.shift(); if (!item) { busy = false; return; } busy = true;
  const a = item.note ? item.badge : item;
  const t = doc.createElement("div"); t.className = "ach-toast" + (item.note ? " note" : ""); t.dataset.tier = a.tier;
  const badge = doc.createElement("span"); badge.className = "ach-badge"; badge.innerHTML = badgeSvg(a);
  const txt = doc.createElement("span"); txt.className = "ach-ttxt";
  const k = doc.createElement("small"); k.textContent = item.note ? item.kicker : a.secret ? "Secret achievement unlocked" : "Achievement unlocked";
  const n = doc.createElement("strong"); n.textContent = item.note ? item.title : a.name;
  const r = doc.createElement("span"); r.className = "ach-treward"; r.textContent = item.note ? item.line : rewardParts(a, relicName).map(p => p.text).join(" · ");
  txt.append(k, n, r); t.append(badge, txt);
  if (queue.length) { const more = doc.createElement("span"); more.className = "ach-more"; more.textContent = "+" + queue.length; t.append(more); }
  host.replaceChildren(t); sound(a); place();
  const hold = item.note ? 5200 : reduced() ? 3600 : 3200;
  requestAnimationFrame(() => t.classList.add("in"));
  const follow = setInterval(place, 150);
  setTimeout(() => { clearInterval(follow); t.classList.remove("in"); t.classList.add("out"); setTimeout(() => { t.remove(); next(); }, reduced() ? 60 : 240); }, hold);
 }
 return { push(list) { queue.push(...list); if (!busy) next(); },
  // Drop any one-off notes still waiting or showing (the menu they point to was just opened).
  clearNotes() { for (let i = queue.length - 1; i >= 0; i--) if (queue[i].note) queue.splice(i, 1); const t = host.querySelector(".ach-toast.note"); if (t) t.classList.remove("in"), t.classList.add("out"); },
  // A one-off card in the same style (for example the back-fill summary on first load).
  note(kicker, title, line) { queue.push({ note: true, kicker, title, line, badge: { tier: "gold", cat: "campaign", icon: "crown", reward: {} } }); if (!busy) next(); }, get pending() { return queue.length + (busy ? 1 : 0); } };
}
