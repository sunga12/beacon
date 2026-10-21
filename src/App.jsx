import React, { useState, useEffect, useRef } from "react";
import {
  Plus, X, ChevronUp, ChevronDown, ArrowRight, Trash2,
  Inbox, Star, Compass, Circle, CheckCircle2, MoreHorizontal, Calendar,
  RotateCcw, Archive, ChevronLeft, ChevronRight, CalendarDays, Flame, TrendingUp, Clock,
  Pencil, Palette, Eraser, Search, Flag, Target, Check,
} from "lucide-react";

// ---- static config -------------------------------------------------------

const QUADS = [
  { id: "q1", eyebrow: "URGENT · IMPORTANT",      verb: "Do now",   hint: "Crises and deadlines. Clear these today.",          v: "--q1", tint: "--q1-tint" },
  { id: "q2", eyebrow: "IMPORTANT · NOT URGENT",  verb: "Invest",   hint: "Where your visions get built. Protect this time.",   v: "--q2", tint: "--q2-tint", hero: true },
  { id: "q3", eyebrow: "URGENT · NOT IMPORTANT",  verb: "Delegate", hint: "Necessary noise. Hand off or batch it.",             v: "--q3", tint: "--q3-tint" },
  { id: "q4", eyebrow: "NOT URGENT · NOT IMPT.",  verb: "Drop",     hint: "Probably not worth doing. Defer or delete.",         v: "--q4", tint: "--q4-tint" },
];
const ZONE_LABEL = { q1: "Do now", q2: "Invest", q3: "Delegate", q4: "Drop", inbox: "Inbox" };
const ZONE_ORDER = { q1: 0, q2: 1, inbox: 2, q3: 3, q4: 4 };

// week planner: periods, not clock times. A slot is "done" when its tasks are done,
// whatever the hour was. Ranges exist only to work out which slot is live now.
// Night runs 19:00 to 03:00: past midnight you're still in tonight, not tomorrow.
const PERIODS = [
  { id: "early",     label: "Early morning", short: "Early",     from: 3,  to: 7,  optional: true },
  { id: "morning",   label: "Morning",       short: "Morning",   from: 7,  to: 12 },
  { id: "afternoon", label: "Afternoon",     short: "Afternoon", from: 12, to: 16 },
  { id: "evening",   label: "Evening",       short: "Evening",   from: 16, to: 19 },
  { id: "night",     label: "Night",         short: "Night",     from: 19, to: 27 },
];
const hh = (h) => String(h % 24).padStart(2, "0");
const rangeLabel = (p) => `${hh(p.from)}–${hh(p.to)}`;

// which slot is live right now
const liveSlot = () => {
  const now = new Date();
  const h = now.getHours() + now.getMinutes() / 60;
  for (const p of PERIODS) {
    if (p.to > 24) {
      if (h >= p.from) return { period: p.id, dayOffset: 0 };
      if (h < p.to - 24) return { period: p.id, dayOffset: -1 }; // still last night
    } else if (h >= p.from && h < p.to) {
      return { period: p.id, dayOffset: 0 };
    }
  }
  return null;
};

const SLOT_CAP = 3;
const VISION_PALETTE = ["#1F9D6B", "#E0533B", "#7A5AF0", "#D98A1F", "#3B6FE0", "#D6457F", "#0E9AA8"];
const CATEGORY_PALETTE = ["#3B6FE0", "#8B5CF6", "#EA7A1F", "#DB2777", "#0891B2", "#64748B", "#92623A", "#65A30D"];

// ---- date helpers --------------------------------------------------------

const pad2 = (n) => String(n).padStart(2, "0");
const toISO = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const fromISO = (iso) => new Date(iso + "T00:00:00");
const addDaysISO = (iso, n) => { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
const addYearsISO = (iso, n) => { const d = fromISO(iso); d.setFullYear(d.getFullYear() + n); return toISO(d); };
const fmtDate = (v) => (typeof v === "number" ? new Date(v) : fromISO(v)).toLocaleDateString("en-GB"); // DD/MM/YYYY

const mondayOf = (date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};
const weekDays = (monday) =>
  Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    return { iso: toISO(d), dow: d.toLocaleDateString("en-GB", { weekday: "short" }), num: d.getDate(), isToday: toISO(d) === toISO(new Date()) };
  });
const weekLabel = (monday) => {
  const end = new Date(monday);
  end.setDate(end.getDate() + 6);
  const sameMonth = monday.getMonth() === end.getMonth();
  const a = monday.toLocaleDateString("en-GB", { day: "numeric", month: sameMonth ? undefined : "short" });
  const b = end.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `${a} – ${b}`;
};

const dayKey = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
const dayLabel = (ts) => {
  const diff = Math.round((dayKey(Date.now()) - dayKey(ts)) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return new Date(ts).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
};

// "3 years 2 months", "5 months", "12 days"
const durationText = (ms) => {
  const days = Math.round(ms / 864e5);
  if (days < 1) return "under a day";
  if (days < 45) return `${days} day${days === 1 ? "" : "s"}`;
  const months = Math.round(days / 30.44);
  if (months < 24) return `${months} month${months === 1 ? "" : "s"}`;
  const y = Math.floor(months / 12);
  const m = months % 12;
  return m ? `${y}y ${m}m` : `${y} years`;
};
const agoText = (days) => (days < 60 ? `${Math.round(days / 7)} weeks ago` : `${Math.round(days / 30.44)} months ago`);

// ---- due dates -----------------------------------------------------------

function dueMeta(due) {
  if (!due) return null;
  const d = fromISO(due);
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  const days = Math.round((d - t) / 86400000);
  if (days < 0) return { days, tone: "over", label: days === -1 ? "1d overdue" : `${-days}d overdue` };
  if (days === 0) return { days, tone: "today", label: "Today" };
  if (days === 1) return { days, tone: "soon", label: "Tomorrow" };
  if (days <= 6) return { days, tone: "soon", label: `${days} days` };
  return { days, tone: "later", label: d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) };
}

// dated tasks rank by due date (soonest / overdue first); undated keep their order
const byUrgency = (list) => [
  ...list.filter((t) => t.due).sort((a, b) => a.due.localeCompare(b.due)),
  ...list.filter((t) => !t.due),
];

// ---- numbers -------------------------------------------------------------

// accepts "20m", "1.5k", "$20,000,000", "28.5", "20 million"
const parseAmount = (s) => {
  if (s == null) return null;
  const str = String(s).trim().toLowerCase()
    .replace(/[,\s_]/g, "")
    .replace(/^[^\d.\-]+/, "")
    .replace(/[^\dkmb.]+$/, "");
  const m = str.match(/^(-?\d*\.?\d+)([kmb])?$/);
  if (!m) return null;
  const mult = m[2] === "k" ? 1e3 : m[2] === "m" ? 1e6 : m[2] === "b" ? 1e9 : 1;
  const n = parseFloat(m[1]) * mult;
  return Number.isFinite(n) ? n : null;
};
const fmtNum = (n) => {
  if (n == null || !Number.isFinite(n)) return "?";
  const abs = Math.abs(n);
  if (abs >= 10000) return new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: abs >= 1e6 ? 2 : 1 }).format(n);
  return new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(n);
};
// single symbols and short codes like "$", "£", "K", "US$" go in front; words go after
const isPrefixUnit = (u) => !!u && (u.length === 1 || !/[a-z0-9]/i.test(u) || /\$$/.test(u));
const fmtVal = (n, unit) => {
  const s = fmtNum(n);
  if (!unit) return s;
  return isPrefixUnit(unit) ? `${unit}${s}` : `${s} ${unit}`;
};
const fmtEditable = (n) => (n == null || !Number.isFinite(n) ? "" : n.toLocaleString("en-GB", { maximumFractionDigits: 6 }));

// ---- colour --------------------------------------------------------------

const rgbOf = (hex) => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const tint = (hex, a) => { const [r, g, b] = rgbOf(hex); return `rgba(${r}, ${g}, ${b}, ${a})`; };
const shade = (hex, f) => { const [r, g, b] = rgbOf(hex).map((c) => Math.round(c * (1 - f))); return `rgb(${r}, ${g}, ${b})`; };

// ---- vision progress -----------------------------------------------------

const numCurrent = (m) => (m.log && m.log.length ? m.log[m.log.length - 1].value : Number(m.start));
const valueAt = (m, ms) => {
  let v = Number(m.start);
  for (const e of m.log || []) if (e.at <= ms) v = e.value;
  return v;
};

function progressInfo(m) {
  if (!m || !m.kind || m.kind === "none") return { kind: "none", p: null };
  if (m.kind === "number") {
    const start = Number(m.start);
    const target = Number(m.target);
    if (m.start == null || m.target == null || !Number.isFinite(start) || !Number.isFinite(target) || start === target) {
      return { kind: "number", p: null };
    }
    const cur = numCurrent(m);
    const p = Math.min(1, Math.max(0, (cur - start) / (target - start)));
    return { kind: "number", p, cur, start, target, up: target > start };
  }
  if (m.kind === "milestones") {
    const items = m.items || [];
    if (!items.length) return { kind: "milestones", p: null, done: 0, total: 0, next: null };
    const done = items.filter((i) => i.done).length;
    return { kind: "milestones", p: done / items.length, done, total: items.length, next: items.find((i) => !i.done) || null };
  }
  return { kind: "none", p: null };
}

function timeInfo(tf, nowMs) {
  if (!tf || !tf.start || !tf.end) return null;
  const s = fromISO(tf.start).getTime();
  const e = fromISO(tf.end).getTime();
  if (!(e > s)) return null;
  return {
    s, e,
    t: Math.min(1, Math.max(0, (nowMs - s) / (e - s))),
    notStarted: nowMs < s,
    overdue: nowMs > e,
    label: tf.years ? `${tf.years}-year vision · by ${fmtDate(tf.end)}` : `By ${fmtDate(tf.end)}`,
  };
}

// compares how far you've got with how much of the time has gone
function statusFor(pr, ti) {
  if (pr.p != null && pr.p >= 1) return { label: "Achieved", tone: "peak" };
  if (!ti) return null;
  if (ti.overdue) return { label: "Past deadline", tone: "low" };
  if (pr.p == null) return null;
  if (ti.notStarted) return { label: "Not started yet", tone: "neutral" };
  if (pr.p === 0 && ti.t < 0.05) return { label: "Just started", tone: "neutral" };
  const diff = pr.p - ti.t;
  if (diff >= 0.08) return { label: "Ahead", tone: "high" };
  if (diff >= -0.08) return { label: "On track", tone: "mid" };
  return { label: "Behind pace", tone: "low" };
}

// ---- sample data ---------------------------------------------------------

const _today = new Date();
_today.setHours(0, 0, 0, 0);
const isoIn = (n) => { const d = new Date(_today); d.setDate(d.getDate() + n); return toISO(d); };
const monthsAgoISO = (m) => { const d = new Date(_today); d.setMonth(d.getMonth() - m); return toISO(d); };
const _now = Date.now();
const agoMs = (days) => _now - days * 86400000 - 36e5;

const SEED_VISIONS = [
  {
    id: "v1", name: "Financial freedom", color: "#1F9D6B",
    timeframe: { start: monthsAgoISO(14), end: addYearsISO(monthsAgoISO(14), 5), years: 5 },
    measure: {
      kind: "number", what: "Money made", unit: "$", start: 0, target: 20000000, since: agoMs(420),
      log: [
        { at: agoMs(300), value: 600000 },
        { at: agoMs(190), value: 1200000 },
        { at: agoMs(95), value: 2100000 },
        { at: agoMs(24), value: 2800000 },
      ],
    },
  },
  {
    id: "v2", name: "Strength & health", color: "#E0533B",
    timeframe: { start: monthsAgoISO(4), end: addYearsISO(monthsAgoISO(4), 1), years: 1 },
    measure: {
      kind: "number", what: "5k run time", unit: "min", start: 32, target: 25, since: agoMs(120),
      log: [
        { at: agoMs(90), value: 31 },
        { at: agoMs(45), value: 29.5 },
        { at: agoMs(9), value: 28.5 },
      ],
    },
  },
  {
    id: "v3", name: "Master my craft", color: "#7A5AF0",
    timeframe: { start: monthsAgoISO(18), end: addYearsISO(monthsAgoISO(18), 3), years: 3 },
    measure: {
      kind: "milestones",
      items: [
        { id: "m1", title: "Finish the React course", done: true, doneAt: agoMs(200) },
        { id: "m2", title: "Ship my portfolio site", done: true, doneAt: agoMs(60) },
        { id: "m3", title: "Land a first paid client", done: false },
        { id: "m4", title: "Speak at a meetup", done: false },
      ],
    },
  },
  { id: "v4", name: "Family & home", color: "#D98A1F", timeframe: null, measure: { kind: "none" } },
];

const SEED_TASKS = [
  { id: "t1",  title: "Finish investor deck",             quadrant: "q1", visionId: "v1", done: false, due: isoIn(2), slot: { date: isoIn(0), period: "morning" } },
  { id: "t2",  title: "Reply to landlord about the lease", quadrant: "q1", visionId: "v4", done: false, due: isoIn(0), slot: { date: isoIn(0), period: "morning" } },
  { id: "t3",  title: "Build a 3-month emergency fund",   quadrant: "q2", visionId: "v1", done: false, due: null, slot: { date: isoIn(2), period: "evening" } },
  { id: "t4",  title: "Lock in a 3×/week training plan",  quadrant: "q2", visionId: "v2", done: false, due: null, slot: { date: isoIn(1), period: "morning" } },
  { id: "t5",  title: "Publish the portfolio case study", quadrant: "q2", visionId: "v3", done: false, due: isoIn(10), slot: { date: isoIn(3), period: "afternoon" } },
  { id: "t6",  title: "Send the event RSVP",              quadrant: "q3", visionId: null, done: false, due: isoIn(1) },
  { id: "t7",  title: "Renew the domain name",            quadrant: "q3", visionId: "v3", done: false, due: isoIn(-2) },
  { id: "t8",  title: "Reorganise browser bookmarks",     quadrant: "q4", visionId: null, done: false, due: null },
  { id: "t9",  title: "Compare mechanical keyboards",     quadrant: "q4", visionId: null, done: false, due: null },
  { id: "t10", title: "Draft 2026 goals review",          quadrant: "inbox", visionId: "v1", done: false, due: null },
  { id: "t11", title: "Book a dentist appointment",       quadrant: "inbox", visionId: "v2", done: false, due: isoIn(5) },
  { id: "t12", title: "Call mentor about my next move",   quadrant: "inbox", visionId: "v3", done: false, due: null, slot: { date: isoIn(1), period: "afternoon" } },
  { id: "c1", title: "Reviewed the monthly budget",       quadrant: "q2", visionId: "v1", done: true, due: null, completedAt: agoMs(0) },
  { id: "c2", title: "Morning run, 5km",                  quadrant: "q2", visionId: "v2", done: true, due: null, completedAt: agoMs(0), slot: { date: isoIn(0), period: "early" } },
  { id: "c3", title: "Opened the business account",       quadrant: "q1", visionId: "v1", done: true, due: null, completedAt: agoMs(1) },
  { id: "c4", title: "Finished the React course module",  quadrant: "q2", visionId: "v3", done: true, due: null, completedAt: agoMs(1), slot: { date: isoIn(-1), period: "evening" } },
  { id: "c5", title: "Cleared the email backlog",         quadrant: "q3", visionId: null, done: true, due: null, completedAt: agoMs(1) },
  { id: "c6", title: "Planned a date night",              quadrant: "q2", visionId: "v4", done: true, due: null, completedAt: agoMs(2) },
  { id: "c7", title: "Read a leadership chapter",         quadrant: "q2", visionId: "v3", done: true, due: null, completedAt: agoMs(2) },
  { id: "c8", title: "Negotiated a pay rise",             quadrant: "q1", visionId: "v1", done: true, due: null, completedAt: agoMs(3) },
  { id: "c9", title: "Meal-prepped for the week",         quadrant: "q2", visionId: "v2", done: true, due: null, completedAt: agoMs(3) },
];

const SEED_CATEGORIES = [
  { id: "k1", name: "Work",          color: "#3B6FE0" },
  { id: "k2", name: "Getting ready", color: "#EA7A1F" },
  { id: "k3", name: "Study",         color: "#8B5CF6" },
  { id: "k4", name: "Family",        color: "#DB2777" },
  { id: "k5", name: "Training",      color: "#0891B2" },
];
// pattern keys are "weekday|period" with weekday 0=Mon..6=Sun; it repeats every week
const SEED_PATTERN = (() => {
  const p = {};
  for (let d = 0; d < 5; d++) { p[`${d}|early`] = "k2"; p[`${d}|morning`] = "k1"; p[`${d}|afternoon`] = "k1"; }
  p["1|night"] = "k3"; p["3|night"] = "k3";
  p["0|evening"] = "k5"; p["2|evening"] = "k5"; p["4|evening"] = "k5";
  p["5|afternoon"] = "k4"; p["5|evening"] = "k4"; p["6|morning"] = "k4"; p["6|afternoon"] = "k4";
  return p;
})();

const nid = () => Math.random().toString(36).slice(2, 9);

// ---- persistence ---------------------------------------------------------
// In the Claude preview the artifact's built-in storage is used. The localStorage
// branch is what runs once hosted: data stays on the visitor's device, no sign-up.
const STORE_KEY = "beacon:v1";
const hasCloud = () => typeof window !== "undefined" && window.storage && typeof window.storage.get === "function";

async function loadState() {
  try {
    if (hasCloud()) {
      const r = await window.storage.get(STORE_KEY);
      return r && r.value ? JSON.parse(r.value) : null;
    }
    const raw = window.localStorage.getItem(STORE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
async function saveState(data) {
  const json = JSON.stringify(data);
  try {
    if (hasCloud()) { await window.storage.set(STORE_KEY, json); return; }
    window.localStorage.setItem(STORE_KEY, json);
  } catch { /* storage unavailable: keep working in memory */ }
}
async function clearState() {
  try {
    if (hasCloud()) { await window.storage.delete(STORE_KEY); return; }
    window.localStorage.removeItem(STORE_KEY);
  } catch { /* ignore */ }
}

// ---- small module-level components ----------------------------------------
// (kept outside the main component so React doesn't remount them on every render)

function VisionDot({ color, size = 11 }) {
  return (
    <span
      className={"ld-dot" + (color ? "" : " ld-dot-empty")}
      style={color ? { background: color, width: size, height: size } : { width: size, height: size }}
    />
  );
}

// number field that accepts shorthand (20m, 1.5k) and commits on blur or Enter
function AmountInput({ value, onCommit, placeholder }) {
  const [draft, setDraft] = useState(fmtEditable(value));
  useEffect(() => { setDraft(fmtEditable(value)); }, [value]);
  const commit = () => {
    if (!draft.trim()) { onCommit(null); return; }
    const n = parseAmount(draft);
    if (n == null) setDraft(fmtEditable(value));
    else onCommit(n);
  };
  return (
    <input
      className="ld-field-in" inputMode="decimal" placeholder={placeholder} value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
    />
  );
}

// "where are you now?" entry for number visions
function LogInput({ unit, onLog, onCancel, autoFocus }) {
  const [draft, setDraft] = useState("");
  const n = parseAmount(draft);
  const submit = () => { if (n == null) return; onLog(n); setDraft(""); };
  return (
    <span className="ld-loginput">
      <input
        className="ld-field-in" inputMode="decimal" autoFocus={autoFocus}
        placeholder={unit ? `Now at (${unit})` : "Now at"} value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") submit(); if (e.key === "Escape" && onCancel) onCancel(); }}
      />
      <button className="ld-btn ld-btn-dark ld-btn-sm" onClick={submit} disabled={n == null}>Log</button>
      {onCancel && <button className="ld-btn ld-btn-sm" onClick={onCancel}>Cancel</button>}
    </span>
  );
}

// progress line over time; it rises as you get closer, whichever way the number moves
function Sparkline({ measure, timeframe, color, nowMs }) {
  const pr = progressInfo(measure);
  const log = measure.log || [];
  if (pr.kind !== "number" || pr.p == null || !log.length) return null;
  const frac = (v) => Math.min(1, Math.max(0, (v - pr.start) / (pr.target - pr.start)));
  const tfS = timeframe ? fromISO(timeframe.start).getTime() : null;
  const tfE = timeframe ? fromISO(timeframe.end).getTime() : null;
  const x0 = Math.min(tfS ?? Infinity, measure.since ?? Infinity, log[0].at);
  const x1 = Math.max(tfE ?? 0, nowMs);
  const span = Math.max(1, x1 - x0);
  const X = (ms) => (((Math.min(Math.max(ms, x0), x1) - x0) / span) * 100).toFixed(2);
  const Y = (f) => (37 - f * 33).toFixed(2);
  const pts = [[x0, pr.start], ...log.map((l) => [l.at, l.value]), [nowMs, pr.cur]];
  const poly = pts.map(([t, v]) => `${X(t)},${Y(frac(v))}`).join(" ");
  return (
    <svg className="ld-spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" y1={Y(1)} x2="100" y2={Y(1)} className="ld-spark-goal" />
      {timeframe && <line x1={X(tfS)} y1={Y(0)} x2={X(tfE)} y2={Y(1)} className="ld-spark-pace" />}
      <polyline points={poly} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

// ---- component -----------------------------------------------------------

export default function Beacon() {
  const [visions, setVisions] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pattern, setPattern] = useState({});
  const [activeVision, setActiveVision] = useState(null);

  const [draft, setDraft] = useState("");
  const [draftVision, setDraftVision] = useState(null);
  const [draftDue, setDraftDue] = useState("");

  const [addingVision, setAddingVision] = useState(false);
  const [visionDraft, setVisionDraft] = useState("");

  const [editing, setEditing] = useState(null);     // taskId being renamed
  const [editText, setEditText] = useState("");

  const [draggedId, setDraggedId] = useState(null);
  const [overZone, setOverZone] = useState(null);
  const [openMenu, setOpenMenu] = useState(null);   // { type:'task'|'vision'|'date', taskId, rect }
  const [view, setView] = useState("board");
  const [loaded, setLoaded] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  // week planner
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const [showEarly, setShowEarly] = useState(false);
  const [slotPicker, setSlotPicker] = useState(null); // { date, period }
  const [pickerQuery, setPickerQuery] = useState("");
  const [overSlot, setOverSlot] = useState(null);     // "date|period"
  const [now, setNow] = useState(() => Date.now());

  // week categories ("paint mode")
  const [paintMode, setPaintMode] = useState(false);
  const [paintCat, setPaintCat] = useState(null);     // category id, "erase" or null
  const [catAdding, setCatAdding] = useState(false);
  const [catDraft, setCatDraft] = useState("");
  const [catColor, setCatColor] = useState(CATEGORY_PALETTE[0]);
  const [catConfirmDel, setCatConfirmDel] = useState(null);
  const paintingRef = useRef(null);                   // "paint" | "erase" while the mouse is held
  const pointerTypeRef = useRef("mouse");

  // visions
  const [visionEditor, setVisionEditor] = useState(null);
  const [confirmDelVision, setConfirmDelVision] = useState(false);
  const [quickLog, setQuickLog] = useState(null);
  const [msDraft, setMsDraft] = useState("");

  // keep the "live now" highlight and time bars accurate as time passes
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);

  // load once on mount
  useEffect(() => {
    let alive = true;
    (async () => {
      const data = await loadState();
      if (alive && data) {
        if (Array.isArray(data.tasks)) setTasks(data.tasks);
        if (Array.isArray(data.visions)) setVisions(data.visions);
        if (Array.isArray(data.categories)) setCategories(data.categories);
        if (data.pattern && typeof data.pattern === "object") setPattern(data.pattern);
        if (typeof data.showEarly === "boolean") setShowEarly(data.showEarly);
      }
      if (alive) setLoaded(true);
    })();
    return () => { alive = false; };
  }, []);

  // save on change (debounced), once loaded
  useEffect(() => {
    if (!loaded) return;
    const id = setTimeout(() => saveState({ tasks, visions, categories, pattern, showEarly }), 400);
    return () => clearTimeout(id);
  }, [tasks, visions, categories, pattern, showEarly, loaded]);

  // window-level housekeeping: tidy up after drags, end mouse painting, Escape closes panels
  useEffect(() => {
    const clearDrag = () => { setDraggedId(null); setOverZone(null); setOverSlot(null); };
    const endPaint = () => { paintingRef.current = null; };
    const onKey = (e) => { if (e.key === "Escape") { setOpenMenu(null); setSlotPicker(null); setVisionEditor(null); } };
    const onResize = () => setOpenMenu(null);
    window.addEventListener("dragend", clearDrag);
    window.addEventListener("drop", clearDrag);
    window.addEventListener("pointerup", endPaint);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("dragend", clearDrag);
      window.removeEventListener("drop", clearDrag);
      window.removeEventListener("pointerup", endPaint);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  // when the vision editor closes, never leave a vision without a name
  useEffect(() => {
    setConfirmDelVision(false);
    setMsDraft("");
    if (visionEditor === null) {
      setVisions((vs) => (vs.some((v) => !String(v.name || "").trim()) ? vs.map((v) => (String(v.name || "").trim() ? v : { ...v, name: "Untitled vision" })) : vs));
    }
  }, [visionEditor]);

  useEffect(() => { setPickerQuery(""); }, [slotPicker]);

  // on narrow screens the week scrolls sideways: bring today's column into view
  const gridWrapRef = useRef(null);
  useEffect(() => {
    if (view !== "week") return;
    const wrap = gridWrapRef.current;
    if (!wrap || wrap.scrollWidth <= wrap.clientWidth) return;
    const todayHead = wrap.querySelector(".ld-ghead.is-today");
    if (!todayHead) { wrap.scrollLeft = 0; return; }
    const corner = wrap.querySelector(".ld-gcorner");
    const labelW = corner ? corner.getBoundingClientRect().width + 6 : 0;
    wrap.scrollLeft += todayHead.getBoundingClientRect().left - wrap.getBoundingClientRect().left - labelW;
  }, [view, weekStart, loaded]);

  const resetAll = async () => {
    await clearState();
    setTasks([]);
    setVisions([]);
    setCategories([]);
    setPattern({});
    setActiveVision(null);
    setPaintMode(false);
    setView("board");
    setConfirmReset(false);
  };
  const loadSample = () => {
    setTasks(SEED_TASKS);
    setVisions(SEED_VISIONS);
    setCategories(SEED_CATEGORIES);
    setPattern(SEED_PATTERN);
  };

  const visionById = (id) => visions.find((v) => v.id === id) || null;
  const categoryById = (id) => categories.find((c) => c.id === id) || null;
  const narrow = typeof window !== "undefined" && window.innerWidth < 640;

  // do-order runs across q1 then q2 (computed on the full set so numbers
  // stay stable even while a vision filter is applied)
  const lane = [
    ...byUrgency(tasks.filter((t) => t.quadrant === "q1" && !t.done)),
    ...byUrgency(tasks.filter((t) => t.quadrant === "q2" && !t.done)),
  ];
  const priorityOf = (id) => {
    const i = lane.findIndex((t) => t.id === id);
    return i < 0 ? null : i + 1;
  };
  const nextTask = lane[0] || null;
  const visible = (t) => activeVision === null || t.visionId === activeVision;

  // done history
  const archived = tasks.filter((t) => t.done);
  const archivedCount = archived.length;
  const unalignedDone = archived.filter((t) => !t.visionId).length;
  const visibleArchived = archived.filter(visible).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  const archDays = [];
  for (const t of visibleArchived) {
    const key = dayKey(t.completedAt || Date.now());
    let g = archDays.find((x) => x.key === key);
    if (!g) { g = { key, label: dayLabel(t.completedAt || Date.now()), items: [] }; archDays.push(g); }
    g.items.push(t);
  }

  // ---- task mutations ----
  const addTask = () => {
    const title = draft.trim();
    if (!title) return;
    setTasks((ts) => [...ts, { id: nid(), title, quadrant: "inbox", visionId: draftVision, done: false, due: draftDue || null }]);
    setDraft("");
    setDraftDue("");
  };
  const moveTask = (id, zone) => {
    setTasks((ts) => {
      const t = ts.find((x) => x.id === id);
      if (!t) return ts;
      return [...ts.filter((x) => x.id !== id), { ...t, quadrant: zone }];
    });
    setOpenMenu(null);
  };
  const reorder = (id, dir) => {
    setTasks((ts) => {
      const t = ts.find((x) => x.id === id);
      if (!t) return ts;
      const sibs = ts.filter((x) => x.quadrant === t.quadrant && !x.done && !x.due).map((x) => x.id);
      const pos = sibs.indexOf(id);
      const swap = dir === "up" ? pos - 1 : pos + 1;
      if (swap < 0 || swap >= sibs.length) return ts;
      const arr = [...ts];
      const i = arr.findIndex((x) => x.id === id);
      const j = arr.findIndex((x) => x.id === sibs[swap]);
      [arr[i], arr[j]] = [arr[j], arr[i]];
      return arr;
    });
  };
  const toggleDone = (id) =>
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, done: !t.done, completedAt: !t.done ? Date.now() : null } : t)));
  const removeTask = (id) => setTasks((ts) => ts.filter((t) => t.id !== id));
  const scheduleTask = (id, date, period) => {
    setTasks((ts) => {
      const occupants = ts.filter((t) => t.slot && t.slot.date === date && t.slot.period === period && t.id !== id);
      if (occupants.length >= SLOT_CAP) return ts;   // slot full
      return ts.map((t) => (t.id === id ? { ...t, slot: { date, period } } : t));
    });
    setSlotPicker(null);
    setOpenMenu(null);
  };
  const unschedule = (id) => setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, slot: null } : t)));
  const setVision = (id, visionId) => {
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, visionId } : t)));
    setOpenMenu(null);
  };
  const setDue = (id, due) => setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, due: due || null } : t)));
  const commitEdit = () => {
    const v = editText.trim();
    if (v && editing) setTasks((ts) => ts.map((t) => (t.id === editing ? { ...t, title: v } : t)));
    setEditing(null);
  };

  // ---- vision mutations ----
  const addVision = () => {
    const name = visionDraft.trim();
    if (!name) return;
    const color = VISION_PALETTE[visions.length % VISION_PALETTE.length];
    const id = nid();
    setVisions((vs) => [...vs, { id, name, color, createdAt: Date.now(), timeframe: null, measure: { kind: "none" } }]);
    setVisionDraft("");
    setAddingVision(false);
    setVisionEditor(id); // straight into setting a timeframe and a measure (optional)
  };
  const deleteVision = (vid) => {
    setVisions((vs) => vs.filter((v) => v.id !== vid));
    setTasks((ts) => ts.map((t) => (t.visionId === vid ? { ...t, visionId: null } : t)));
    if (activeVision === vid) setActiveVision(null);
    if (draftVision === vid) setDraftVision(null);
    setVisionEditor(null);
  };
  const updateVision = (id, patch) => setVisions((vs) => vs.map((v) => (v.id === id ? { ...v, ...patch } : v)));
  const mapMeasure = (id, fn) => setVisions((vs) => vs.map((v) => (v.id === id ? { ...v, measure: fn(v.measure || { kind: "none" }) } : v)));
  const updateMeasure = (id, patch) => mapMeasure(id, (m) => ({ ...m, ...patch }));
  const setMeasureKind = (id, kind) =>
    mapMeasure(id, (m) => ({
      ...m, kind,
      since: m.since || Date.now(),
      start: m.start ?? (kind === "number" ? 0 : m.start),
      log: m.log || [],
      items: m.items || [],
    }));
  const chooseTimeframe = (id, mode) =>
    setVisions((vs) => vs.map((v) => {
      if (v.id !== id) return v;
      if (mode === "open") return { ...v, timeframe: null };
      const start = v.timeframe?.start || toISO(new Date());
      if (mode === "date") {
        const end = v.timeframe?.end && v.timeframe.end > start ? v.timeframe.end : addYearsISO(start, 1);
        return { ...v, timeframe: { start, end, years: null } };
      }
      const years = parseInt(mode.slice(1), 10);
      return { ...v, timeframe: { start, end: addYearsISO(start, years), years } };
    }));
  const setTimeframeStart = (id, start) =>
    setVisions((vs) => vs.map((v) => {
      if (v.id !== id || !v.timeframe) return v;
      const tf = v.timeframe;
      if (tf.years) return { ...v, timeframe: { ...tf, start, end: addYearsISO(start, tf.years) } };
      return { ...v, timeframe: { ...tf, start, end: tf.end > start ? tf.end : addYearsISO(start, 1) } };
    }));
  const logValue = (id, value) => mapMeasure(id, (m) => ({ ...m, log: [...(m.log || []), { at: Date.now(), value }] }));
  const removeLog = (id, idx) => mapMeasure(id, (m) => ({ ...m, log: (m.log || []).filter((_, i) => i !== idx) }));
  const addMilestone = (id) => {
    const title = msDraft.trim();
    if (!title) return;
    mapMeasure(id, (m) => ({ ...m, items: [...(m.items || []), { id: nid(), title, done: false }] }));
    setMsDraft("");
  };
  const toggleMilestone = (id, mid) =>
    mapMeasure(id, (m) => ({ ...m, items: (m.items || []).map((it) => (it.id === mid ? { ...it, done: !it.done, doneAt: !it.done ? Date.now() : null } : it)) }));
  const removeMilestone = (id, mid) => mapMeasure(id, (m) => ({ ...m, items: (m.items || []).filter((it) => it.id !== mid) }));

  // ---- category mutations ----
  const nextFreeColour = () => CATEGORY_PALETTE.find((c) => !categories.some((k) => k.color === c)) || CATEGORY_PALETTE[categories.length % CATEGORY_PALETTE.length];
  const startAddCategory = () => { setCatColor(nextFreeColour()); setCatDraft(""); setCatAdding(true); };
  const addCategory = () => {
    const name = catDraft.trim();
    if (!name) return;
    const id = nid();
    setCategories((cs) => [...cs, { id, name, color: catColor }]);
    setCatDraft("");
    setCatAdding(false);
    setPaintCat(id);
  };
  const deleteCategory = (id) => {
    setCategories((cs) => cs.filter((c) => c.id !== id));
    setPattern((p) => { const n = {}; for (const k of Object.keys(p)) if (p[k] !== id) n[k] = p[k]; return n; });
    if (paintCat === id) setPaintCat(null);
    setCatConfirmDel(null);
  };
  const applyPaint = (keys, mode) => {
    if (mode !== "erase" && (!paintCat || paintCat === "erase")) return;
    setPattern((p) => {
      const n = { ...p };
      for (const k of keys) { if (mode === "erase") delete n[k]; else n[k] = paintCat; }
      return n;
    });
  };
  // tapping something already painted with the chosen category clears it
  const paintGroup = (keys) => {
    if (!paintCat) return;
    if (paintCat === "erase") { applyPaint(keys, "erase"); return; }
    applyPaint(keys, keys.every((k) => pattern[k] === paintCat) ? "erase" : "paint");
  };
  const enterPaint = () => {
    setPaintMode(true);
    setSlotPicker(null);
    setOpenMenu(null);
    if (!categories.length) startAddCategory();
    else if (!paintCat || (paintCat !== "erase" && !categoryById(paintCat))) setPaintCat(categories[0].id);
  };
  const exitPaint = () => { setPaintMode(false); setCatAdding(false); setCatConfirmDel(null); paintingRef.current = null; };

  // ---- drag and drop (board, inbox and week slots) ----
  const dropProps = (zone) => ({
    onDragOver: (e) => { e.preventDefault(); if (overZone !== zone) setOverZone(zone); },
    onDragLeave: (e) => { if (e.currentTarget === e.target) setOverZone(null); },
    onDrop: (e) => { e.preventDefault(); if (draggedId) moveTask(draggedId, zone); setOverZone(null); setDraggedId(null); },
  });

  // ---- week planner data ----
  const days = weekDays(weekStart);
  const periodRows = PERIODS.filter((p) => !p.optional || showEarly);
  const today = toISO(new Date());
  const thisMonday = toISO(mondayOf(new Date()));
  const thisSunday = addDaysISO(thisMonday, 6);
  const tasksInSlot = (iso, period) => tasks.filter((t) => t.slot && t.slot.date === iso && t.slot.period === period);

  // a slot counts once, and only when every task in it is done
  const weekSlots = [];
  for (const d of days) for (const p of periodRows) {
    const items = tasksInSlot(d.iso, p.id);
    if (items.length) weekSlots.push({ date: d.iso, done: items.every((t) => t.done) });
  }
  const slotsPlanned = weekSlots.length;
  const slotsDone = weekSlots.filter((s) => s.done).length;
  const rate = slotsPlanned ? slotsDone / slotsPlanned : 0;
  const isFutureWeek = days[0].iso > today;

  // the slot happening right now (night after midnight belongs to the previous day)
  const live = (() => {
    void now; // recompute on the minute tick
    const s = liveSlot();
    if (!s) return null;
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + s.dayOffset);
    return { date: toISO(d), period: s.period };
  })();
  const livePeriod = PERIODS.find((p) => p.id === live?.period) || null;
  const liveTasks = live ? tasksInSlot(live.date, live.period) : [];
  const missedCutoff = live && live.date < today ? live.date : today;
  const isMissed = (t) => !t.done && t.slot && t.slot.date < missedCutoff;

  // tasks that can go into a slot: unplanned, or planned earlier and missed
  const pickable = tasks
    .filter((t) => !t.done && (!t.slot || isMissed(t)))
    .sort((a, b) => (ZONE_ORDER[a.quadrant] ?? 9) - (ZONE_ORDER[b.quadrant] ?? 9) || (a.due || "9999").localeCompare(b.due || "9999"));

  // momentum: rewards finishing what you planned, not sheer volume
  const momentum = (() => {
    if (isFutureWeek) return { label: "Planned ahead", note: `${slotsPlanned} slot${slotsPlanned === 1 ? "" : "s"} lined up for this week.`, tone: "neutral" };
    if (slotsPlanned === 0) return { label: "Nothing planned", note: "Drop a task into a slot to start the week.", tone: "neutral" };
    if (slotsDone === 0) return { label: "Not started", note: "Pick one slot and start there. Momentum builds from one.", tone: "low" };
    if (slotsDone >= 20 || (slotsDone >= 12 && rate >= 0.85)) return { label: "On fire", note: "Outstanding week. You're really doing it.", tone: "peak" };
    if (slotsDone >= 12 || (slotsDone >= 7 && rate >= 0.8)) return { label: "Strong week", note: "Real progress. Keep this rhythm going.", tone: "high" };
    if (rate >= 0.8) return { label: "Fully delivered", note: "A focused week, and you finished what you set. That counts.", tone: "high" };
    if (slotsDone >= 5) return { label: "Steady", note: "Solid and consistent. Keep it up.", tone: "mid" };
    if (rate < 0.4 && slotsPlanned >= 10) return { label: "Over-planned", note: "More slots than the week could hold. Try planning fewer next week.", tone: "low" };
    return { label: "Finding your rhythm", note: "Early days this week. One more slot moves the needle.", tone: "low" };
  })();

  const inboxTasks = tasks.filter((t) => t.quadrant === "inbox");
  const inboxOpen = byUrgency(inboxTasks.filter((t) => !t.done));
  const inboxShown = inboxOpen.filter(visible);
  const isFresh = tasks.length === 0 && visions.length === 0;

  // ---- menus (rendered at the root so they never get clipped by a scroll area) ----
  const openTaskMenu = (e, type, taskId) => {
    const r = e.currentTarget.getBoundingClientRect();
    setOpenMenu({ type, taskId, rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right } });
  };
  const closeMenus = () => setOpenMenu(null);
  const menuStyle = (rect, width = 236) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.min(Math.max(8, rect.right - width), vw - width - 8);
    const below = vh - rect.bottom - 12;
    const above = rect.top - 12;
    if (below >= 300 || below >= above) return { left, top: rect.bottom + 4, maxHeight: Math.max(160, below) };
    return { left, bottom: vh - rect.top + 4, maxHeight: Math.max(160, above) };
  };

  const slotChipText = (slot) => {
    const d = fromISO(slot.date);
    const p = PERIODS.find((x) => x.id === slot.period);
    const day = slot.date >= thisMonday && slot.date <= thisSunday
      ? d.toLocaleDateString("en-GB", { weekday: "short" })
      : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    return { text: `${day} · ${p ? p.short : ""}`, title: p ? `Planned: ${p.label} (${rangeLabel(p)}), ${fmtDate(slot.date)}` : "" };
  };

  // ---- task card (a plain render function, not a component, so it never remounts mid-drag) ----
  const renderCard = (task, zone) => {
    const vis = visionById(task.visionId);
    const prio = priorityOf(task.id);
    const isEditing = editing === task.id;
    const due = task.due ? dueMeta(task.due) : null;
    const slot = task.slot ? slotChipText(task.slot) : null;
    const missed = isMissed(task);
    const prioColour = `var(${zone === "q1" ? "--q1" : "--q2"})`;
    return (
      <div
        key={task.id}
        className={"ld-card" + (task.done ? " is-done" : "") + (draggedId === task.id ? " is-dragging" : "")}
        draggable={!isEditing}
        onDragStart={(e) => { setDraggedId(task.id); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", task.id); } catch { /* ignore */ } }}
        onDragEnd={() => { setDraggedId(null); setOverZone(null); setOverSlot(null); }}
      >
        <button className="ld-check" aria-label={task.done ? "Mark as not done" : "Mark as done"} onClick={() => toggleDone(task.id)}>
          {task.done ? <CheckCircle2 size={18} /> : <Circle size={18} />}
        </button>

        {prio != null && !task.done && (
          <span className="ld-prio" style={{ color: prioColour, borderColor: prioColour }}>{prio}</span>
        )}

        <div className="ld-card-main">
          <div className="ld-card-line">
            <button className="ld-vis" aria-label="Change vision" title={vis ? vis.name : "No vision"} onClick={(e) => openTaskMenu(e, "vision", task.id)}>
              <VisionDot color={vis?.color} />
            </button>
            {isEditing ? (
              <input
                className="ld-edit"
                autoFocus
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                onBlur={commitEdit}
                onKeyDown={(e) => { if (e.key === "Enter") commitEdit(); if (e.key === "Escape") setEditing(null); }}
              />
            ) : (
              <span className="ld-title" title={task.title} onDoubleClick={() => { setEditing(task.id); setEditText(task.title); }}>
                {task.title}
              </span>
            )}
          </div>
          {!isEditing && (slot || due) && (
            <div className="ld-card-meta">
              {slot && (
                <span className={"ld-slotchip" + (missed ? " is-missed" : "")} title={slot.title}>
                  <CalendarDays size={10} /> {missed ? "Missed · " : ""}{slot.text}
                </span>
              )}
              {due && (
                <button className={"ld-due " + due.tone} onClick={(e) => openTaskMenu(e, "date", task.id)} aria-label="Change due date">
                  <Calendar size={10} /> {due.label}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="ld-card-tools">
          {zone !== "inbox" && !task.done && !task.due && (
            <span className="ld-reorder">
              <button aria-label="Move up" onClick={() => reorder(task.id, "up")}><ChevronUp size={14} /></button>
              <button aria-label="Move down" onClick={() => reorder(task.id, "down")}><ChevronDown size={14} /></button>
            </span>
          )}
          <button className="ld-more" aria-label="Task options" onClick={(e) => openTaskMenu(e, "task", task.id)}><MoreHorizontal size={16} /></button>
        </div>
      </div>
    );
  };

  const renderMenu = () => {
    if (!openMenu) return null;
    const task = tasks.find((t) => t.id === openMenu.taskId);
    if (!task) return null;
    let body = null;
    if (openMenu.type === "task") {
      body = (
        <>
          <div className="ld-menu-title" title={task.title}>{task.title}</div>
          <div className="ld-pop-h">MOVE TO</div>
          <div className="ld-menu-moves">
            {["q1", "q2", "q3", "q4", "inbox"].filter((z) => z !== task.quadrant).map((z) => (
              <button key={z} className="ld-pop-i" onClick={() => moveTask(task.id, z)}>{ZONE_LABEL[z]}</button>
            ))}
          </div>
          <div className="ld-pop-sep" />
          {task.slot ? (
            <button className="ld-pop-i" onClick={() => { unschedule(task.id); closeMenus(); }}><X size={14} /> Remove from week</button>
          ) : (
            <button className="ld-pop-i" onClick={() => { closeMenus(); setView("week"); }}><CalendarDays size={14} /> Plan into week</button>
          )}
          <button className="ld-pop-i" onClick={() => setOpenMenu({ ...openMenu, type: "date" })}><Calendar size={14} /> {task.due ? "Change due date" : "Add due date"}</button>
          <button className="ld-pop-i" onClick={() => setOpenMenu({ ...openMenu, type: "vision" })}><Target size={14} /> Change vision</button>
          <button className="ld-pop-i" onClick={() => { setEditing(task.id); setEditText(task.title); closeMenus(); }}><Pencil size={14} /> Rename</button>
          <div className="ld-pop-sep" />
          <button className="ld-pop-i is-danger" onClick={() => { removeTask(task.id); closeMenus(); }}><Trash2 size={14} /> Delete task</button>
        </>
      );
    } else if (openMenu.type === "vision") {
      body = (
        <>
          <div className="ld-pop-h">POINT AT A VISION</div>
          {visions.map((v) => (
            <button key={v.id} className={"ld-pop-i" + (task.visionId === v.id ? " is-on" : "")} onClick={() => setVision(task.id, v.id)}>
              <VisionDot color={v.color} /> <span className="ld-pop-i-t">{v.name}</span>
              {task.visionId === v.id && <Check size={14} className="ld-pop-tick" />}
            </button>
          ))}
          <button className={"ld-pop-i" + (!task.visionId ? " is-on" : "")} onClick={() => setVision(task.id, null)}>
            <VisionDot /> <span className="ld-pop-i-t">No vision</span>
            {!task.visionId && <Check size={14} className="ld-pop-tick" />}
          </button>
        </>
      );
    } else if (openMenu.type === "date") {
      body = (
        <>
          <div className="ld-pop-h">DUE DATE</div>
          <div className="ld-menu-pad">
            <input
              className="ld-date-in ld-date-wide" type="date" autoFocus={!narrow} value={task.due || ""}
              onChange={(e) => { setDue(task.id, e.target.value); closeMenus(); }}
            />
          </div>
          {task.due && (
            <button className="ld-pop-i" onClick={() => { setDue(task.id, null); closeMenus(); }}><X size={14} /> Clear date</button>
          )}
        </>
      );
    }
    return (
      <div className={"ld-overlay" + (narrow ? " is-sheet" : "")} onClick={closeMenus}>
        <div className={"ld-menu" + (narrow ? " is-sheet" : "")} style={narrow ? undefined : menuStyle(openMenu.rect)} onClick={(e) => e.stopPropagation()} role="menu">
          {body}
        </div>
      </div>
    );
  };

  // ---- week grid pieces ----
  const renderSlot = (d, di, p) => {
    const items = tasksInSlot(d.iso, p.id);
    const key = `${d.iso}|${p.id}`;
    const pkey = `${di}|${p.id}`;
    const cat = categoryById(pattern[pkey]);
    const allDone = items.length > 0 && items.every((t) => t.done);
    const someDone = items.some((t) => t.done) && !allDone;
    const dim = items.length > 0 && activeVision && items.every((t) => t.visionId !== activeVision);
    const full = items.length >= SLOT_CAP;
    const isLive = live && live.date === d.iso && live.period === p.id;
    const style = cat ? { "--cat": cat.color, "--cat-bg": tint(cat.color, 0.11), "--cat-line": tint(cat.color, 0.32), "--cat-ink": shade(cat.color, 0.3) } : undefined;
    const handlers = paintMode
      ? {
          onPointerDown: (e) => {
            pointerTypeRef.current = e.pointerType || "mouse";
            if (e.pointerType !== "mouse" || !paintCat) return;
            e.preventDefault();
            const mode = paintCat === "erase" || pattern[pkey] === paintCat ? "erase" : "paint";
            paintingRef.current = mode;
            applyPaint([pkey], mode);
          },
          onPointerEnter: () => { if (paintingRef.current) applyPaint([pkey], paintingRef.current); },
          onClick: () => { if (pointerTypeRef.current === "mouse") return; paintGroup([pkey]); },
        }
      : {
          onDragOver: (e) => { if (draggedId && !full) { e.preventDefault(); if (overSlot !== key) setOverSlot(key); } },
          onDragLeave: (e) => { if (e.currentTarget === e.target) setOverSlot(null); },
          onDrop: (e) => { e.preventDefault(); if (draggedId) scheduleTask(draggedId, d.iso, p.id); setOverSlot(null); setDraggedId(null); },
        };
    return (
      <div
        key={key}
        className={"ld-gcell ld-slot" + (d.isToday ? " is-today" : "") + (cat ? " has-cat" : "") + (isLive && !paintMode ? " is-live" : "") + (items.length ? " has-task" : "") + (allDone ? " is-done" : "") + (someDone ? " is-part" : "") + (dim ? " is-dim" : "") + (overSlot === key ? " is-over" : "")}
        style={style}
        {...handlers}
      >
        {isLive && !paintMode && <span className="ld-now-badge">NOW</span>}
        {cat && <span className="ld-slot-cat">{cat.name}</span>}
        {items.length > 0 ? (
          <div className="ld-slot-stack">
            {items.map((t, i) => (
              <div key={t.id} className={"ld-slot-task" + (i === 0 ? " is-anchor" : "") + (t.done ? " is-done" : "")}>
                <button className="ld-slot-check" aria-label={t.done ? "Mark as not done" : "Mark as done"} onClick={() => toggleDone(t.id)}>
                  {t.done ? <CheckCircle2 size={i === 0 ? 15 : 13} /> : <Circle size={i === 0 ? 15 : 13} />}
                </button>
                <span className="ld-slot-body">
                  <VisionDot color={visionById(t.visionId)?.color} size={7} />
                  <span className="ld-slot-title" title={t.title}>{t.title}</span>
                </span>
                <button className="ld-slot-x" aria-label="Remove from this slot" onClick={() => unschedule(t.id)}><X size={11} /></button>
              </div>
            ))}
            {!full && !paintMode && (
              <button className="ld-slot-more" aria-label={`Add another task to ${p.label} on ${d.dow}`} onClick={() => setSlotPicker({ date: d.iso, period: p.id })}>
                <Plus size={11} /> add
              </button>
            )}
          </div>
        ) : (
          !paintMode && (
            <button className="ld-slot-add" aria-label={`Plan ${p.label} on ${d.dow}`} onClick={() => setSlotPicker({ date: d.iso, period: p.id })}>
              <Plus size={14} />
            </button>
          )
        )}
      </div>
    );
  };

  const renderCatBar = () => (
    <div className="ld-catbar">
      <div className="ld-catbar-head">
        <div className="ld-catbar-text">
          <div className="ld-catbar-title"><Palette size={14} /> Set up your week</div>
          <div className="ld-catbar-hint">
            Pick a category, then tap slots to paint them. Tap a row name to paint that time across the whole week, or a day to paint the whole day. Tap again to clear. This pattern repeats every week.
          </div>
        </div>
        <button className="ld-btn ld-btn-dark" onClick={exitPaint}><Check size={14} /> Done</button>
      </div>
      <div className="ld-catbar-chips">
        {categories.map((c) => (
          <span key={c.id} className={"ld-catchip" + (paintCat === c.id ? " on" : "")} style={{ "--cat": c.color, "--cat-bg": tint(c.color, 0.16) }}>
            <button className="ld-catchip-main" onClick={() => setPaintCat(c.id)}>
              <span className="ld-catswatch" /> {c.name}
            </button>
            {catConfirmDel === c.id ? (
              <span className="ld-catchip-confirm">
                Delete?
                <button className="ld-reset-yes" onClick={() => deleteCategory(c.id)}>Yes</button>
                <button className="ld-reset-no" onClick={() => setCatConfirmDel(null)}>No</button>
              </span>
            ) : (
              <button className="ld-catchip-x" aria-label={`Delete ${c.name}`} onClick={() => setCatConfirmDel(c.id)}><X size={11} /></button>
            )}
          </span>
        ))}
        {categories.length > 0 && (
          <button className={"ld-btnchip" + (paintCat === "erase" ? " on" : "")} onClick={() => setPaintCat("erase")}>
            <Eraser size={13} /> Clear
          </button>
        )}
        {catAdding ? (
          <span className="ld-catnew">
            <input
              className="ld-field-in ld-catnew-in" autoFocus placeholder="e.g. Work, Ministry, Study"
              value={catDraft} maxLength={24}
              onChange={(e) => setCatDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") addCategory(); if (e.key === "Escape") setCatAdding(false); }}
            />
            <span className="ld-catcolours">
              {CATEGORY_PALETTE.map((col) => (
                <button key={col} className={"ld-swatch" + (catColor === col ? " on" : "")} style={{ background: col }} aria-label="Category colour" onClick={() => setCatColor(col)} />
              ))}
            </span>
            <button className="ld-btn ld-btn-dark ld-btn-sm" onClick={addCategory} disabled={!catDraft.trim()}>Add</button>
            {categories.length > 0 && <button className="ld-btn ld-btn-sm" onClick={() => setCatAdding(false)}>Cancel</button>}
          </span>
        ) : (
          <button className="ld-btnchip" onClick={startAddCategory}><Plus size={13} /> New category</button>
        )}
      </div>
    </div>
  );

  const renderSlotPicker = () => {
    if (!slotPicker) return null;
    const d = fromISO(slotPicker.date);
    const di = (d.getDay() + 6) % 7;
    const p = PERIODS.find((x) => x.id === slotPicker.period);
    if (!p) return null;
    const occupants = tasksInSlot(slotPicker.date, slotPicker.period);
    const full = occupants.length >= SLOT_CAP;
    const cat = categoryById(pattern[`${di}|${p.id}`]);
    const q = pickerQuery.trim().toLowerCase();
    const list = pickable.filter((t) => !q || t.title.toLowerCase().includes(q));
    const exact = list.some((t) => t.title.trim().toLowerCase() === q);
    const close = () => setSlotPicker(null);
    const pick = (id) => scheduleTask(id, slotPicker.date, slotPicker.period);
    const createHere = () => {
      const title = pickerQuery.trim();
      if (!title || full) return;
      setTasks((ts) => [...ts, { id: nid(), title, quadrant: "inbox", visionId: activeVision || null, done: false, due: null, slot: { date: slotPicker.date, period: slotPicker.period } }]);
      close();
    };
    return (
      <div className={"ld-overlay is-dim" + (narrow ? " is-sheet" : "")} onClick={close}>
        <div className={"ld-modal" + (narrow ? " is-sheet" : "")} role="dialog" aria-modal="true" aria-label={`Plan ${p.label}`} onClick={(e) => e.stopPropagation()}>
          <div className="ld-modal-head">
            <div className="ld-modal-headtext">
              <div className="ld-modal-eyebrow">{d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</div>
              <div className="ld-modal-title">{p.label} <span className="ld-modal-range">{rangeLabel(p)}</span></div>
            </div>
            <button className="ld-modal-x" aria-label="Close" onClick={close}><X size={16} /></button>
          </div>
          <div className="ld-modal-meta">
            {cat && <span className="ld-catpill" style={{ "--cat": cat.color, "--cat-bg": tint(cat.color, 0.14) }}>{cat.name} time</span>}
            <span className="ld-modal-count">{occupants.length} OF {SLOT_CAP} PLANNED</span>
          </div>
          {occupants.length > 0 && (
            <div className="ld-modal-occ">
              {occupants.map((t) => (
                <span key={t.id} className={"ld-occ" + (t.done ? " is-done" : "")}>
                  <VisionDot color={visionById(t.visionId)?.color} size={8} /> {t.title}
                </span>
              ))}
            </div>
          )}
          {full ? (
            <div className="ld-pop-empty">This slot is full. Remove a task from it to add another.</div>
          ) : (
            <>
              <div className="ld-search">
                <Search size={15} />
                <input
                  autoFocus={!narrow} placeholder="Find a task, or type a new one" value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    if (list.length === 1 && q) pick(list[0].id);
                    else if (q && !list.length) createHere();
                  }}
                />
              </div>
              <div className="ld-modal-list">
                {list.map((t) => {
                  const due = t.due ? dueMeta(t.due) : null;
                  const missed = isMissed(t);
                  return (
                    <button key={t.id} className="ld-pick" onClick={() => pick(t.id)}>
                      <VisionDot color={visionById(t.visionId)?.color} />
                      <span className="ld-pick-title">{t.title}</span>
                      <span className={"ld-pick-meta" + (missed ? " is-missed" : "")}>
                        {missed ? `Missed ${fmtDate(t.slot.date)}` : ZONE_LABEL[t.quadrant] || ""}
                        {due && !missed ? ` · ${due.label}` : ""}
                      </span>
                    </button>
                  );
                })}
                {q && !exact && (
                  <button className="ld-pick ld-pick-new" onClick={createHere}>
                    <Plus size={14} /> <span className="ld-pick-title">Add “{pickerQuery.trim()}” as a new task</span>
                  </button>
                )}
                {!list.length && !q && (
                  <div className="ld-pop-empty">No unplanned tasks right now. Type above to add one straight into this slot.</div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  // ---- vision progress cards ----
  const renderVisionCard = (v) => {
    const ti = timeInfo(v.timeframe, now);
    const m = v.measure || { kind: "none" };
    const pr = progressInfo(m);
    const st = statusFor(pr, ti);
    const doneTasks = archived.filter((t) => t.visionId === v.id);
    const monthAgo = now - 30 * 864e5;
    const recent = doneTasks.filter((t) => (t.completedAt || 0) >= monthAgo).length;
    const pct = pr.p != null ? Math.round(pr.p * 100) : null;
    const lastAt = m.log && m.log.length ? m.log[m.log.length - 1].at : m.since || null;
    const staleDays = pr.kind === "number" && pr.p != null && pr.p < 1 && lastAt ? Math.floor((now - lastAt) / 864e5) : 0;
    const moved = pr.kind === "number" && pr.p != null && pr.cur !== valueAt(m, monthAgo);
    const nudge = pr.kind === "number" && pr.p != null && pr.p < 1 && recent >= 5 && !moved;
    let progressText = null;
    if (pr.kind === "number") {
      progressText = pr.p == null ? "Set a start and a target"
        : `${pct}% · ${pr.up ? `${fmtVal(pr.cur, m.unit)} of ${fmtVal(pr.target, m.unit)}` : `${fmtVal(pr.cur, m.unit)}, aiming for ${fmtVal(pr.target, m.unit)}`}`;
    } else if (pr.kind === "milestones") {
      progressText = pr.p == null ? "Add your milestones" : `${pr.done} of ${pr.total} milestones`;
    }
    const timeText = !ti ? null
      : ti.overdue ? `Deadline was ${fmtDate(v.timeframe.end)}`
      : ti.notStarted ? `Starts ${fmtDate(v.timeframe.start)}`
      : `${Math.round(ti.t * 100)}% gone · ${durationText(ti.e - now)} left`;
    const unset = pr.kind === "none" && !ti;
    return (
      <div key={v.id} className="ld-vcard" style={{ "--vc": v.color }}>
        <div className="ld-vcard-head">
          <span className="ld-vcard-name"><VisionDot color={v.color} /> <span className="ld-vcard-nm">{v.name}</span></span>
          {st && <span className={"ld-vstatus tone-" + st.tone}>{st.label}</span>}
        </div>
        <div className="ld-vcard-sub">
          {ti ? ti.label : "No deadline"}
          {pr.kind === "number" && m.what ? ` · ${m.what}` : ""}
        </div>

        {pr.kind !== "none" && (
          <div className="ld-vbar">
            <div className="ld-vbar-top"><span className="ld-vbar-k">PROGRESS</span><span className="ld-vbar-v">{progressText}</span></div>
            <div className="ld-track"><span className="ld-fill" style={{ width: `${pct ?? 0}%`, background: v.color }} /></div>
          </div>
        )}
        {ti && (
          <div className="ld-vbar">
            <div className="ld-vbar-top"><span className="ld-vbar-k">TIME</span><span className="ld-vbar-v">{timeText}</span></div>
            <div className="ld-track"><span className="ld-fill is-time" style={{ width: `${Math.round(ti.t * 100)}%` }} /></div>
          </div>
        )}

        {pr.kind === "number" && pr.p != null && m.log && m.log.length > 0 && (
          <div className="ld-sparkwrap">
            <Sparkline measure={m} timeframe={ti ? v.timeframe : null} color={v.color} nowMs={now} />
            {ti && <span className="ld-spark-cap">Dashed line: the pace that hits your target on time</span>}
          </div>
        )}
        {pr.kind === "milestones" && pr.next && (
          <div className="ld-vnext"><Flag size={13} /> Next: {pr.next.title}</div>
        )}

        <div className="ld-veffort"><CheckCircle2 size={13} /> {doneTasks.length} task{doneTasks.length === 1 ? "" : "s"} done · {recent} in the last 30 days</div>

        {staleDays >= 30 && <div className="ld-vnote">Last updated {agoText(staleDays)}. Worth logging where you are now.</div>}
        {nudge && <div className="ld-vnote">Plenty of tasks done this month, but the number hasn't moved. Are these the right tasks?</div>}
        {unset && <div className="ld-vnote is-soft">Add a timeframe or a way to measure it to see real progress, not just activity.</div>}

        <div className="ld-vcard-actions">
          {pr.kind === "number" && pr.p != null && (
            quickLog === v.id
              ? <LogInput unit={m.unit} autoFocus onLog={(n) => { logValue(v.id, n); setQuickLog(null); }} onCancel={() => setQuickLog(null)} />
              : <button className="ld-btn ld-btn-sm ld-btn-dark" onClick={() => setQuickLog(v.id)}><TrendingUp size={13} /> Update number</button>
          )}
          {pr.kind === "milestones" && pr.next && (
            <button className="ld-btn ld-btn-sm ld-btn-dark" onClick={() => toggleMilestone(v.id, pr.next.id)}><Check size={13} /> Tick off next</button>
          )}
          {quickLog !== v.id && (
            <button className="ld-btn ld-btn-sm" onClick={() => setVisionEditor(v.id)}><Pencil size={13} /> {unset ? "Set it up" : "Edit"}</button>
          )}
        </div>
      </div>
    );
  };

  // ---- vision editor ----
  const renderVisionEditor = () => {
    const v = visionById(visionEditor);
    if (!v) return null;
    const tf = v.timeframe || null;
    const m = v.measure || { kind: "none" };
    const tfMode = !tf ? "open" : tf.years ? `y${tf.years}` : "date";
    const close = () => setVisionEditor(null);
    const logIndexed = (m.log || []).map((e, i) => ({ ...e, i })).reverse().slice(0, 6);
    return (
      <div className={"ld-overlay is-dim" + (narrow ? " is-sheet" : "")} onClick={close}>
        <div className={"ld-modal ld-vmodal" + (narrow ? " is-sheet" : "")} role="dialog" aria-modal="true" aria-label="Edit vision" onClick={(e) => e.stopPropagation()}>
          <div className="ld-modal-head">
            <div className="ld-modal-headtext">
              <div className="ld-modal-eyebrow">VISION</div>
              <input className="ld-vname-in" value={v.name} placeholder="Name your vision" onChange={(e) => updateVision(v.id, { name: e.target.value })} />
            </div>
            <button className="ld-modal-x" aria-label="Close" onClick={close}><X size={16} /></button>
          </div>
          <div className="ld-vcolours">
            {VISION_PALETTE.map((c) => (
              <button key={c} className={"ld-swatch" + (v.color === c ? " on" : "")} style={{ background: c }} aria-label="Vision colour" onClick={() => updateVision(v.id, { color: c })} />
            ))}
          </div>

          <div className="ld-vsec">
            <div className="ld-vsec-h"><Clock size={14} /> When do you want to get there?</div>
            <div className="ld-seg">
              {[["open", "No deadline"], ["y1", "1 year"], ["y3", "3 years"], ["y5", "5 years"], ["y10", "10 years"], ["date", "Pick a date"]].map(([k, l]) => (
                <button key={k} className={"ld-seg-b" + (tfMode === k ? " on" : "")} onClick={() => chooseTimeframe(v.id, k)}>{l}</button>
              ))}
            </div>
            {tf && (
              <div className="ld-vrow2">
                <label className="ld-field">
                  <span>FROM</span>
                  <input type="date" className="ld-date-in" value={tf.start} onChange={(e) => e.target.value && setTimeframeStart(v.id, e.target.value)} />
                </label>
                {tf.years ? (
                  <div className="ld-field"><span>TARGET DATE</span><div className="ld-field-static">{fmtDate(tf.end)}</div></div>
                ) : (
                  <label className="ld-field">
                    <span>TARGET DATE</span>
                    <input type="date" className="ld-date-in" value={tf.end} min={addDaysISO(tf.start, 1)} onChange={(e) => e.target.value && e.target.value > tf.start && updateVision(v.id, { timeframe: { ...tf, end: e.target.value } })} />
                  </label>
                )}
              </div>
            )}
          </div>

          <div className="ld-vsec">
            <div className="ld-vsec-h"><Target size={14} /> How will you measure it?</div>
            <div className="ld-seg">
              {[["none", "Just track tasks"], ["number", "A number"], ["milestones", "Milestones"]].map(([k, l]) => (
                <button key={k} className={"ld-seg-b" + (m.kind === k || (k === "none" && !m.kind) ? " on" : "")} onClick={() => setMeasureKind(v.id, k)}>{l}</button>
              ))}
            </div>

            {(m.kind === "none" || !m.kind) && (
              <p className="ld-vhelp">Best for visions that don't reduce to a number. You'll see the tasks you've done towards it.</p>
            )}

            {m.kind === "number" && (
              <>
                <div className="ld-vrow2 ld-vrow3">
                  <label className="ld-field">
                    <span>WHAT ARE YOU MEASURING?</span>
                    <input className="ld-field-in" placeholder="e.g. Money made, 5k time, clients" value={m.what || ""} onChange={(e) => updateMeasure(v.id, { what: e.target.value })} />
                  </label>
                  <label className="ld-field">
                    <span>UNIT</span>
                    <input className="ld-field-in" placeholder="$, £, K, km" maxLength={8} value={m.unit || ""} onChange={(e) => updateMeasure(v.id, { unit: e.target.value })} />
                  </label>
                </div>
                <div className="ld-vrow2">
                  <label className="ld-field"><span>STARTING FROM</span><AmountInput value={m.start} placeholder="0" onCommit={(n) => updateMeasure(v.id, { start: n })} /></label>
                  <label className="ld-field"><span>TARGET</span><AmountInput value={m.target} placeholder="e.g. 20m" onCommit={(n) => updateMeasure(v.id, { target: n })} /></label>
                </div>
                <p className="ld-vhelp">Shorthand works: 20m, 1.5k. Going down works too, like 32 to 25 minutes for a faster run.</p>
                <div className="ld-field">
                  <span>WHERE YOU ARE NOW</span>
                  <LogInput unit={m.unit} onLog={(n) => logValue(v.id, n)} />
                </div>
                {logIndexed.length > 0 && (
                  <div className="ld-loglist">
                    {logIndexed.map((e) => (
                      <div key={`${e.at}-${e.i}`} className="ld-logrow">
                        <span className="ld-logdate">{fmtDate(e.at)}</span>
                        <span className="ld-logval">{fmtVal(e.value, m.unit)}</span>
                        <button className="ld-logx" aria-label="Delete this update" onClick={() => removeLog(v.id, e.i)}><X size={12} /></button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {m.kind === "milestones" && (
              <>
                {(m.items || []).length > 0 && (
                  <div className="ld-mslist">
                    {(m.items || []).map((it) => (
                      <div key={it.id} className={"ld-ms" + (it.done ? " is-done" : "")}>
                        <button className="ld-ms-check" aria-label={it.done ? "Mark as not reached" : "Mark as reached"} onClick={() => toggleMilestone(v.id, it.id)}>
                          {it.done ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                        </button>
                        <span className="ld-ms-title">{it.title}</span>
                        <button className="ld-logx" aria-label="Delete milestone" onClick={() => removeMilestone(v.id, it.id)}><X size={12} /></button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="ld-capture-row">
                  <input
                    className="ld-capture-in" placeholder="Add a milestone, e.g. First client" value={msDraft}
                    onChange={(e) => setMsDraft(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") addMilestone(v.id); }}
                  />
                  <button className="ld-add" aria-label="Add milestone" onClick={() => addMilestone(v.id)}><Plus size={16} /></button>
                </div>
                <p className="ld-vhelp">List the big stages in order. Progress is how many you've ticked off.</p>
              </>
            )}
          </div>

          <div className="ld-modal-foot">
            {confirmDelVision ? (
              <span className="ld-reset-confirm">
                Delete this vision? Its tasks stay, just unlinked.
                <button className="ld-reset-yes" onClick={() => deleteVision(v.id)}>Delete</button>
                <button className="ld-reset-no" onClick={() => setConfirmDelVision(false)}>Cancel</button>
              </span>
            ) : (
              <button className="ld-reset" onClick={() => setConfirmDelVision(true)}><Trash2 size={12} /> Delete vision</button>
            )}
            <button className="ld-btn ld-btn-dark" onClick={close}>Done</button>
          </div>
        </div>
      </div>
    );
  };

  // ---- render ----
  if (!loaded) {
    return (
      <div className="beacon">
        <style>{CSS}</style>
        <div className="ld-loading">
          <span className="ld-mark"><Compass size={20} /></span>
          <span>Loading your board…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="beacon">
      <style>{CSS}</style>

      <div className="ld-shell">
        {/* ---------------- rail ---------------- */}
        <aside className="ld-rail">
          <div className="ld-brand">
            <span className="ld-mark"><Compass size={18} /></span>
            <div>
              <div className="ld-wordmark">Beacon</div>
              <div className="ld-tag">Know what to do — and why.</div>
            </div>
          </div>

          <div className="ld-capture">
            <div className="ld-capture-row">
              <input
                className="ld-capture-in"
                placeholder="Capture a task…"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addTask()}
              />
              <button className="ld-add" aria-label="Add task" onClick={addTask}><Plus size={16} /></button>
            </div>
            <label className="ld-due-field">
              <Calendar size={13} />
              <span>Due</span>
              <input className="ld-date-in" type="date" value={draftDue} onChange={(e) => setDraftDue(e.target.value)} />
              {draftDue && <button className="ld-due-clear" onClick={() => setDraftDue("")} aria-label="Clear due date"><X size={12} /></button>}
            </label>
            <div className="ld-capture-vis">
              <button className={"ld-chip" + (draftVision === null ? " on" : "")} onClick={() => setDraftVision(null)}>
                <VisionDot /> none
              </button>
              {visions.map((v) => (
                <button key={v.id} className={"ld-chip" + (draftVision === v.id ? " on" : "")} onClick={() => setDraftVision(v.id)}>
                  <VisionDot color={v.color} /> {v.name}
                </button>
              ))}
            </div>
          </div>

          <div className="ld-section">
            <div className="ld-sec-head">
              <span><Star size={12} /> VISIONS</span>
              <button className="ld-mini" onClick={() => setAddingVision((s) => !s)} aria-label="Add vision"><Plus size={13} /></button>
            </div>

            {addingVision && (
              <div className="ld-capture-row" style={{ marginBottom: 8 }}>
                <input
                  className="ld-capture-in" autoFocus placeholder="Name a vision…"
                  value={visionDraft}
                  onChange={(e) => setVisionDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") addVision(); if (e.key === "Escape") setAddingVision(false); }}
                />
                <button className="ld-add" onClick={addVision} aria-label="Save vision"><Plus size={16} /></button>
              </div>
            )}

            <div className={"ld-vrow" + (activeVision === null ? " on" : "")}>
              <button className="ld-vrow-main" onClick={() => setActiveVision(null)}>
                <VisionDot color="#9AA3B0" /> <span className="ld-vrow-name">All visions</span>
              </button>
            </div>
            {visions.map((v) => {
              const pr = progressInfo(v.measure);
              const pct = pr.p != null ? Math.round(pr.p * 100) : null;
              const on = activeVision === v.id;
              return (
                <div key={v.id} className={"ld-vrow" + (on ? " on" : "")} style={on ? { boxShadow: `inset 3px 0 0 ${v.color}` } : undefined}>
                  <button className="ld-vrow-main" onClick={() => setActiveVision(on ? null : v.id)} title={on ? "Show all visions" : `Show only ${v.name}`}>
                    <VisionDot color={v.color} /> <span className="ld-vrow-name">{v.name}</span>
                    {pct != null && <span className="ld-vrow-pct">{pct}%</span>}
                  </button>
                  <button className="ld-vrow-edit" aria-label={`Edit ${v.name}`} title="Timeframe and progress" onClick={() => setVisionEditor(v.id)}>
                    <Pencil size={12} />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="ld-section ld-inbox" {...dropProps("inbox")} style={overZone === "inbox" ? { boxShadow: "inset 0 0 0 2px var(--accent)" } : undefined}>
            <div className="ld-sec-head"><span><Inbox size={12} /> INBOX · {inboxOpen.length}</span></div>
            {inboxShown.length === 0 ? (
              <div className="ld-empty">{inboxOpen.length && activeVision ? "Nothing in the inbox for this vision." : "Inbox zero. Capture anything above."}</div>
            ) : (
              inboxShown.map((t) => renderCard(t, "inbox"))
            )}
          </div>

          <div className="ld-railfoot">
            <span className="ld-saved"><span className="ld-saved-dot" /> Saved automatically</span>
            {confirmReset ? (
              <span className="ld-reset-confirm">
                Reset everything?
                <button className="ld-reset-yes" onClick={resetAll}>Yes</button>
                <button className="ld-reset-no" onClick={() => setConfirmReset(false)}>No</button>
              </span>
            ) : (
              <button className="ld-reset" onClick={() => setConfirmReset(true)}><RotateCcw size={12} /> Reset</button>
            )}
          </div>
        </aside>

        {/* ---------------- main ---------------- */}
        <main className={"ld-main" + (!isFresh && view !== "board" ? " is-scroll" : "")}>
          {isFresh ? (
            <div className="ld-welcome">
              <span className="ld-mark ld-welcome-mark"><Compass size={22} /></span>
              <div className="ld-welcome-brand">Beacon</div>
              <h1 className="ld-welcome-title">Know what to do — and why.</h1>
              <p className="ld-welcome-text">The to-do list that knows where you're headed. Sort your tasks by what's urgent against what truly matters, point each one at a bigger goal, and watch real progress build. Start by naming a vision you're working towards.</p>
              <div className="ld-welcome-row">
                <input
                  className="ld-capture-in" autoFocus placeholder="e.g. Financial freedom"
                  value={visionDraft}
                  onChange={(e) => setVisionDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addVision()}
                />
                <button className="ld-add" aria-label="Add vision" onClick={addVision}><Plus size={16} /></button>
              </div>
              <button className="ld-welcome-sample" onClick={loadSample}>or explore with a sample board</button>
            </div>
          ) : (
            <>
              <div className="ld-topbar">
                <div className="ld-tabs">
                  <button className={"ld-tab" + (view === "board" ? " on" : "")} onClick={() => setView("board")}>Board</button>
                  <button className={"ld-tab" + (view === "week" ? " on" : "")} onClick={() => setView("week")}>Week</button>
                  <button className={"ld-tab" + (view === "progress" ? " on" : "")} onClick={() => setView("progress")}>Progress</button>
                </div>
                {activeVision && (
                  <button className="ld-filter" onClick={() => setActiveVision(null)}>
                    <VisionDot color={visionById(activeVision)?.color} /> {visionById(activeVision)?.name}
                    <X size={12} />
                  </button>
                )}
              </div>

              {view === "board" && (
                <>
                  <header className="ld-beacon">
                    <div className="ld-beacon-l">
                      <span className="ld-beacon-tag"><ArrowRight size={13} /> NEXT</span>
                      {nextTask ? (
                        <span className="ld-beacon-task">
                          <VisionDot color={visionById(nextTask.visionId)?.color} size={12} />
                          <span className="ld-beacon-text">{nextTask.title}</span>
                        </span>
                      ) : (
                        <span className="ld-beacon-empty">Nothing queued. Add tasks to Do now or Invest.</span>
                      )}
                    </div>
                    <span className="ld-beacon-cap">ordered across Do now → Invest</span>
                  </header>

                  <section className="ld-board">
                    {QUADS.map((q) => {
                      const all = tasks.filter((t) => t.quadrant === q.id);
                      const ordered = byUrgency(all.filter((t) => !t.done)).filter(visible);
                      return (
                        <div
                          key={q.id}
                          className={"ld-quad" + (q.hero ? " is-hero" : "")}
                          style={{ "--qc": `var(${q.v})`, "--qt": `var(${q.tint})`, ...(overZone === q.id ? { boxShadow: `inset 0 0 0 2px var(${q.v})` } : {}) }}
                          {...dropProps(q.id)}
                        >
                          <div className="ld-quad-head">
                            <div>
                              <div className="ld-quad-eyebrow">{q.eyebrow}</div>
                              <div className="ld-quad-verb">
                                {q.verb}
                                {q.hero && <Star size={13} className="ld-hero-star" />}
                              </div>
                            </div>
                            <span className="ld-quad-count">{ordered.length}</span>
                          </div>
                          <div className="ld-quad-hint">{q.hint}</div>
                          <div className="ld-quad-body">
                            {ordered.length === 0 ? (
                              <div className="ld-empty">{activeVision ? "No tasks for this vision here." : "Drag a task here."}</div>
                            ) : (
                              ordered.map((t) => renderCard(t, q.id))
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </section>
                </>
              )}

              {view === "week" && (
                <section className={"ld-week" + (paintMode ? " is-paint" : "")}>
                  <div className="ld-week-bar">
                    <div className="ld-week-nav">
                      <button className="ld-wk-btn" aria-label="Previous week" onClick={() => setWeekStart((d) => { const n = new Date(d); n.setDate(n.getDate() - 7); return n; })}><ChevronLeft size={15} /></button>
                      <span className="ld-week-label">{weekLabel(weekStart)}</span>
                      <button className="ld-wk-btn" aria-label="Next week" onClick={() => setWeekStart((d) => { const n = new Date(d); n.setDate(n.getDate() + 7); return n; })}><ChevronRight size={15} /></button>
                      <button className="ld-wk-today" onClick={() => setWeekStart(mondayOf(new Date()))}>This week</button>
                    </div>
                    <div className="ld-week-right">
                      {!paintMode && <span className="ld-week-score">{slotsDone}/{slotsPlanned} slots done</span>}
                      <button className={"ld-wk-toggle" + (showEarly ? " on" : "")} onClick={() => setShowEarly((s) => !s)}>
                        {showEarly ? "Hide" : "Show"} early morning
                      </button>
                      {!paintMode && (
                        <button className="ld-wk-toggle ld-wk-cat" onClick={enterPaint}><Palette size={13} /> Categories</button>
                      )}
                    </div>
                  </div>

                  {paintMode ? renderCatBar() : (
                    <>
                      {categories.length > 0 && (
                        <div className="ld-legend">
                          {categories.map((c) => (
                            <span key={c.id} className="ld-legend-i">
                              <span className="ld-legend-sw" style={{ background: tint(c.color, 0.18), boxShadow: `inset 3px 0 0 ${c.color}` }} />
                              {c.name}
                            </span>
                          ))}
                        </div>
                      )}

                      {live && !isFutureWeek && livePeriod && (
                        <div className="ld-livebar">
                          <span className="ld-live-tag"><Clock size={12} /> RIGHT NOW</span>
                          <span className="ld-live-period">{livePeriod.label} · {rangeLabel(livePeriod)}</span>
                          {liveTasks.length > 0 ? (
                            <span className="ld-live-tasks">
                              {liveTasks.map((t) => (
                                <button key={t.id} className={"ld-live-task" + (t.done ? " is-done" : "")} onClick={() => toggleDone(t.id)}>
                                  {t.done ? <CheckCircle2 size={13} /> : <Circle size={13} />}
                                  <VisionDot color={visionById(t.visionId)?.color} size={8} />
                                  {t.title}
                                </button>
                              ))}
                            </span>
                          ) : (
                            <span className="ld-live-empty">Nothing planned for this slot.</span>
                          )}
                        </div>
                      )}

                      <div className={"ld-mo tone-" + momentum.tone}>
                        <span className="ld-mo-icon">
                          {momentum.tone === "peak" ? <Flame size={16} />
                            : momentum.tone === "high" ? <TrendingUp size={16} />
                            : momentum.tone === "mid" ? <CheckCircle2 size={16} />
                            : <Compass size={16} />}
                        </span>
                        <span className="ld-mo-text">
                          <span className="ld-mo-label">{momentum.label}</span>
                          <span className="ld-mo-note">{momentum.note}</span>
                        </span>
                        {slotsPlanned > 0 && !isFutureWeek && (
                          <span className="ld-mo-meter" aria-label={`${Math.round(rate * 100)} per cent of planned slots completed`}>
                            <span className="ld-mo-fill" style={{ width: `${Math.max(rate * 100, 2)}%` }} />
                          </span>
                        )}
                      </div>
                    </>
                  )}

                  <div className="ld-grid-wrap" ref={gridWrapRef}>
                    <div className="ld-grid">
                      <div className="ld-gcell ld-gcorner" />
                      {days.map((d, di) => (
                        <div
                          key={d.iso}
                          className={"ld-gcell ld-ghead" + (d.isToday ? " is-today" : "") + (paintMode ? " is-paintable" : "")}
                          role={paintMode ? "button" : undefined}
                          tabIndex={paintMode ? 0 : undefined}
                          title={paintMode ? `Paint all of ${d.dow}` : undefined}
                          onClick={paintMode ? () => paintGroup(periodRows.map((pp) => `${di}|${pp.id}`)) : undefined}
                          onKeyDown={paintMode ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); paintGroup(periodRows.map((pp) => `${di}|${pp.id}`)); } } : undefined}
                        >
                          <span className="ld-ghead-dow">{d.dow}</span>
                          <span className="ld-ghead-num">{d.num}</span>
                        </div>
                      ))}

                      {periodRows.map((p) => (
                        <React.Fragment key={p.id}>
                          <div
                            className={"ld-gcell ld-grow-label" + (live?.period === p.id && !paintMode ? " is-live" : "") + (paintMode ? " is-paintable" : "")}
                            role={paintMode ? "button" : undefined}
                            tabIndex={paintMode ? 0 : undefined}
                            title={paintMode ? `Paint every ${p.label.toLowerCase()}` : undefined}
                            onClick={paintMode ? () => paintGroup(days.map((_, i) => `${i}|${p.id}`)) : undefined}
                            onKeyDown={paintMode ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); paintGroup(days.map((_, i) => `${i}|${p.id}`)); } } : undefined}
                          >
                            <span className="ld-grow-name">{p.short}</span>
                            <span className="ld-grow-time">{rangeLabel(p)}</span>
                          </div>
                          {days.map((d, di) => renderSlot(d, di, p))}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  <p className="ld-week-note">
                    {paintMode
                      ? "Categories are a guide, not a rule. Any task can still go in any slot."
                      : "Times are a guide, not a deadline. A slot is a win the moment its tasks are done, whatever the clock says. One task per slot works best (up to three if things cluster), and empty slots are perfectly fine."}
                  </p>
                </section>
              )}

              {view === "progress" && (
                <section className="ld-progress-view">
                  <div className="ld-arch-head">
                    <h2 className="ld-arch-title">Visions</h2>
                    <span className="ld-arch-sub">PROGRESS MADE, NOT JUST TASKS DONE</span>
                  </div>

                  {visions.length === 0 ? (
                    <div className="ld-arch-empty">
                      <Target size={22} />
                      <p>No visions yet. Add one in the left panel to start tracking real progress.</p>
                    </div>
                  ) : (
                    <div className="ld-vgrid">{visions.map((v) => renderVisionCard(v))}</div>
                  )}
                  {unalignedDone > 0 && (
                    <p className="ld-unaligned">{unalignedDone} done task{unalignedDone === 1 ? "" : "s"} not linked to any vision.</p>
                  )}

                  <div className="ld-arch-head ld-arch-gap">
                    <h2 className="ld-arch-title">Recently done</h2>
                    <span className="ld-arch-sub">{activeVision ? `FILTERED TO ${String(visionById(activeVision)?.name || "").toUpperCase()}` : `${archivedCount} COMPLETED`}</span>
                  </div>

                  {visibleArchived.length === 0 ? (
                    <div className="ld-arch-empty">
                      <Archive size={22} />
                      <p>Nothing done yet. Tick a task off on the board and it lands here, filed under its vision.</p>
                    </div>
                  ) : (
                    archDays.map((day) => (
                      <div key={day.key} className="ld-arch-day">
                        <div className="ld-arch-daylabel">{day.label}</div>
                        {day.items.map((t) => (
                          <div key={t.id} className="ld-arow">
                            <CheckCircle2 size={16} className="ld-arow-check" />
                            <VisionDot color={visionById(t.visionId)?.color} />
                            <span className="ld-arow-title" title={t.title}>{t.title}</span>
                            <button className="ld-arow-btn" aria-label="Restore to board" onClick={() => toggleDone(t.id)}><RotateCcw size={14} /></button>
                            <button className="ld-arow-btn ld-del" aria-label="Delete permanently" onClick={() => removeTask(t.id)}><Trash2 size={14} /></button>
                          </div>
                        ))}
                      </div>
                    ))
                  )}
                </section>
              )}
            </>
          )}
        </main>
      </div>

      {renderMenu()}
      {renderSlotPicker()}
      {renderVisionEditor()}
    </div>
  );
}

// ---- styles --------------------------------------------------------------

const CSS = `
.beacon{
  --bg:#EBEEF3; --panel:#FFFFFF; --panel-2:#F6F8FA;
  --ink:#19212E; --ink-soft:#586272; --ink-faint:#97A0AD;
  --line:#E3E7ED; --line-2:#D3D9E1;
  --q1:#D8453B; --q1-tint:#FBEDEC;
  --q2:#0E8C7F; --q2-tint:#E6F4F1;
  --q3:#BE801C; --q3-tint:#FAF1DC;
  --q4:#8B94A2; --q4-tint:#EFF1F4;
  --accent:#0E8C7F;
  --radius:13px;
  --mono:ui-monospace,"SF Mono","JetBrains Mono","Cascadia Mono",Menlo,Consolas,monospace;
  --sans:"Inter",system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
  font-family:var(--sans); color:var(--ink); background:var(--bg);
  -webkit-font-smoothing:antialiased; line-height:1.4; -webkit-tap-highlight-color:transparent;
}
.beacon *{box-sizing:border-box;}
/* the reset uses :where() so it has no weight: any class below always wins over it */
:where(.beacon) button{font-family:inherit; cursor:pointer; border:none; background:none; color:inherit; padding:0;}
:where(.beacon) button:disabled{cursor:default; opacity:.45;}
:where(.beacon) input{font-family:inherit;}
.beacon :focus-visible{outline:2px solid var(--accent); outline-offset:2px; border-radius:6px;}

.ld-shell{display:flex; height:100vh; overflow:hidden; background:var(--bg);}

/* rail */
.ld-rail{width:308px; flex:none; overflow:auto; padding:18px 16px; border-right:1px solid var(--line);
  background:var(--panel); display:flex; flex-direction:column; gap:18px;}
.ld-brand{display:flex; gap:11px; align-items:center;}
.ld-mark{display:grid; place-items:center; width:34px; height:34px; border-radius:10px;
  background:var(--ink); color:#fff; flex:none;}
.ld-wordmark{font-weight:800; letter-spacing:-.02em; font-size:18px;}
.ld-tag{font-size:11.5px; color:var(--ink-faint); margin-top:1px;}

.ld-capture{display:flex; flex-direction:column; gap:9px;}
.ld-capture-row{display:flex; gap:7px;}
.ld-capture-in{flex:1; min-width:0; padding:9px 11px; border:1px solid var(--line-2); border-radius:10px;
  font-size:13.5px; background:var(--panel-2); color:var(--ink);}
.ld-capture-in::placeholder, .ld-field-in::placeholder{color:var(--ink-faint);}
.ld-add{flex:none; width:36px; min-height:36px; border-radius:10px; background:var(--ink); color:#fff; display:grid; place-items:center;}
.ld-add:hover{background:#000;}
.ld-capture-vis{display:flex; flex-wrap:wrap; gap:5px;}
.ld-chip{display:inline-flex; align-items:center; gap:5px; padding:4px 8px; font-size:11px;
  border:1px solid var(--line-2); border-radius:999px; color:var(--ink-soft); background:var(--panel);}
.ld-chip.on{border-color:var(--ink); color:var(--ink); background:var(--panel-2);}

.ld-section{display:flex; flex-direction:column; gap:3px;}
.ld-sec-head{display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;}
.ld-sec-head span{display:inline-flex; align-items:center; gap:6px; font-family:var(--mono);
  font-size:10.5px; letter-spacing:.13em; color:var(--ink-faint);}
.ld-mini{width:22px; height:22px; border-radius:7px; display:grid; place-items:center;
  color:var(--ink-soft); border:1px solid var(--line-2);}
.ld-mini:hover{background:var(--panel-2);}

.ld-vrow{display:flex; align-items:center; width:100%; border-radius:9px;}
.ld-vrow:hover{background:var(--panel-2);}
.ld-vrow.on{background:var(--panel-2);}
.ld-vrow-main{flex:1; min-width:0; display:flex; align-items:center; gap:9px; padding:7px 9px;
  font-size:13px; color:var(--ink-soft); text-align:left;}
.ld-vrow.on .ld-vrow-main{color:var(--ink); font-weight:500;}
.ld-vrow-name{flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
.ld-vrow-pct{flex:none; font-family:var(--mono); font-size:10.5px; color:var(--ink-faint);}
.ld-vrow-edit{flex:none; width:26px; height:26px; margin-right:3px; border-radius:7px; display:grid; place-items:center;
  color:var(--ink-faint); opacity:0; transition:opacity .15s;}
.ld-vrow:hover .ld-vrow-edit, .ld-vrow-edit:focus-visible{opacity:1;}
.ld-vrow-edit:hover{background:var(--panel); color:var(--ink);}
@media (hover:none){ .ld-vrow-edit{opacity:1;} }

.ld-inbox{flex:1 0 auto; min-height:120px; border-radius:11px; padding:10px; border:1px dashed var(--line-2);
  background:var(--panel-2); gap:6px;}

.ld-dot{display:inline-block; border-radius:999px; flex:none;}
.ld-dot-empty{border:1.5px solid var(--ink-faint); background:transparent;}

/* main */
.ld-main{flex:1; min-width:0; display:flex; flex-direction:column; overflow:hidden; padding:16px 16px 16px 0;}
.ld-main.is-scroll{overflow-y:auto;}
.ld-main.is-scroll > *{flex-shrink:0;}
.ld-topbar{display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:14px; flex-wrap:wrap;}
.ld-tabs{display:inline-flex; background:var(--panel); border:1px solid var(--line); border-radius:10px; padding:3px;}
.ld-tab{display:inline-flex; align-items:center; gap:7px; padding:6px 14px; border-radius:8px;
  font-size:13px; font-weight:600; color:var(--ink-soft);}
.ld-tab.on{background:var(--ink); color:#fff;}
.ld-filter{display:inline-flex; align-items:center; gap:7px; font-size:12px; color:var(--ink);
  padding:5px 10px; border-radius:999px; background:var(--panel-2); border:1px solid var(--line-2); white-space:nowrap;}
.ld-filter:hover{border-color:var(--ink);}

.ld-beacon{display:flex; justify-content:space-between; align-items:center; gap:14px;
  background:var(--panel); border:1px solid var(--line); border-radius:var(--radius);
  padding:12px 16px; margin-bottom:14px; box-shadow:0 1px 2px rgba(20,30,50,.04);}
.ld-beacon-l{display:flex; align-items:center; gap:13px; min-width:0;}
.ld-beacon-tag{display:inline-flex; align-items:center; gap:6px; font-family:var(--mono);
  font-size:11px; letter-spacing:.14em; color:#fff; background:var(--ink);
  padding:5px 9px; border-radius:7px; flex:none;}
.ld-beacon-task{display:flex; align-items:center; gap:9px; font-weight:700; font-size:17px; letter-spacing:-.01em; min-width:0;}
.ld-beacon-text{overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
.ld-beacon-empty{color:var(--ink-faint); font-size:14px;}
.ld-beacon-cap{font-family:var(--mono); font-size:10.5px; letter-spacing:.1em; color:var(--ink-faint); white-space:nowrap;}

/* board */
.ld-board{flex:1; min-height:0; display:grid; grid-template-columns:1fr 1fr; grid-template-rows:1fr 1fr;
  gap:14px; overflow:hidden;}
.ld-quad{display:flex; flex-direction:column; min-height:0; overflow:hidden; border-radius:var(--radius);
  background:var(--panel); border:1px solid var(--line); padding:14px 14px 6px;
  border-top:3px solid var(--qc);}
.ld-quad.is-hero{background:linear-gradient(180deg,var(--qt),var(--panel) 120px); border-color:#CFE7E1;}
.ld-quad-head{display:flex; justify-content:space-between; align-items:flex-start;}
.ld-quad-eyebrow{font-family:var(--mono); font-size:10px; letter-spacing:.13em; color:var(--qc);}
.ld-quad-verb{font-weight:800; font-size:18px; letter-spacing:-.02em; margin-top:2px;
  display:inline-flex; align-items:center; gap:7px;}
.ld-hero-star{color:var(--q2);}
.ld-quad-count{font-family:var(--mono); font-size:13px; color:var(--ink-faint);
  background:var(--panel-2); border-radius:7px; padding:2px 8px; min-width:26px; text-align:center;}
.ld-quad-hint{font-size:11.5px; color:var(--ink-faint); margin:3px 0 9px;}
.ld-quad-body{flex:1; min-height:0; overflow:auto; display:flex; flex-direction:column; gap:7px; padding-bottom:8px;}

/* task card: title gets its own line; date and slot sit on a small line underneath */
.ld-card{position:relative; display:flex; align-items:flex-start; gap:7px; flex:none;
  background:var(--panel); border:1px solid var(--line); border-radius:10px;
  padding:8px 4px 8px 9px; transition:box-shadow .15s, border-color .15s;}
.ld-card:hover{box-shadow:0 3px 12px rgba(20,30,50,.09); border-color:var(--line-2);}
.ld-card.is-dragging{opacity:.55; border-color:var(--accent);}
.ld-card.is-done .ld-title{text-decoration:line-through; color:var(--ink-faint);}
.ld-card.is-done .ld-check{color:var(--q2);}
.ld-check{flex:none; color:var(--ink-faint); display:grid; place-items:center; padding:1px;}
.ld-check:hover{color:var(--accent);}
.ld-prio{flex:none; font-family:var(--mono); font-size:11px; font-weight:600; margin-top:0;
  width:20px; height:20px; display:grid; place-items:center; border-radius:6px; border:1.5px solid;}
.ld-card-main{flex:1; min-width:0; display:flex; flex-direction:column; gap:5px; padding-top:1px;}
.ld-card-line{display:flex; align-items:flex-start; gap:6px; min-width:0;}
.ld-vis{flex:none; display:grid; place-items:center; padding:3px 2px; margin-top:1px;}
.ld-title{flex:1; min-width:0; font-size:13.5px; line-height:1.35; overflow-wrap:anywhere;
  display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden;}
.ld-edit{flex:1; min-width:0; font-size:13.5px; padding:3px 6px; border:1px solid var(--accent); border-radius:6px; color:var(--ink);}
.ld-card-meta{display:flex; flex-wrap:wrap; gap:5px; padding-left:21px;}
.ld-card-tools{flex:none; display:flex; align-items:center; gap:0; color:var(--ink-faint);}
.ld-card-tools button{width:26px; height:26px; border-radius:6px; display:grid; place-items:center;}
.ld-card-tools button:hover{background:var(--panel-2); color:var(--ink);}
.ld-reorder{display:flex; flex-direction:column; opacity:.45; transition:opacity .15s;}
.ld-card:hover .ld-reorder{opacity:1;}
.ld-reorder button{height:13px; width:22px;}
.ld-slotchip{display:inline-flex; align-items:center; gap:4px; font-family:var(--mono);
  font-size:10px; letter-spacing:.02em; padding:2px 6px; border-radius:6px; white-space:nowrap;
  color:var(--ink-soft); background:var(--panel-2); border:1px solid var(--line);}
.ld-slotchip.is-missed{color:#9A6612; background:var(--q3-tint); border-color:#EBD8AC;}
.ld-due{display:inline-flex; align-items:center; gap:4px; font-family:var(--mono);
  font-size:10px; letter-spacing:.02em; padding:2px 6px; border-radius:6px; white-space:nowrap; border:1px solid transparent;}
.ld-due.over, .ld-due.today{color:var(--q1); background:var(--q1-tint); border-color:#F1CDCA;}
.ld-due.soon{color:#9A6612; background:var(--q3-tint); border-color:#EBD8AC;}
.ld-due.later{color:var(--ink-soft); background:var(--panel-2); border-color:var(--line);}

.ld-due-field{display:flex; align-items:center; gap:7px; font-size:11px; color:var(--ink-faint);
  font-family:var(--mono); letter-spacing:.08em; padding:0 2px;}
.ld-due-field > span{text-transform:uppercase;}
.ld-date-in{border:1px solid var(--line-2); border-radius:8px; padding:6px 8px; font-size:12.5px;
  background:var(--panel); color:var(--ink); font-family:var(--sans); min-width:0;}
.ld-date-wide{width:100%; padding:8px 10px; font-size:13.5px;}
.ld-due-clear{display:grid; place-items:center; width:20px; height:20px; border-radius:6px; color:var(--ink-faint);}
.ld-due-clear:hover{color:var(--q1); background:var(--q1-tint);}

.ld-empty{font-size:12.5px; color:var(--ink-faint); padding:10px 4px; text-align:center;}

/* overlays: menus, pickers and editors live at the root so nothing clips them */
.ld-overlay{position:fixed; inset:0; z-index:100;}
.ld-overlay.is-dim{background:rgba(17,24,39,.34); display:flex; align-items:center; justify-content:center; padding:20px;}
.ld-overlay.is-sheet{background:rgba(17,24,39,.34); display:flex; align-items:flex-end; justify-content:center; padding:0;}
.ld-menu{position:fixed; width:236px; overflow:auto; background:var(--panel); border:1px solid var(--line-2);
  border-radius:12px; padding:5px; box-shadow:0 14px 40px rgba(20,30,50,.22); overscroll-behavior:contain;}
.ld-menu.is-sheet{position:relative; width:100%; max-width:560px; max-height:78vh; border-radius:16px 16px 0 0;
  padding:8px 8px calc(14px + env(safe-area-inset-bottom));}
.ld-menu.is-sheet .ld-pop-i{padding:11px 10px; font-size:14.5px;}
.ld-menu-title{font-size:12.5px; font-weight:600; padding:7px 8px 8px; color:var(--ink);
  overflow:hidden; text-overflow:ellipsis; white-space:nowrap; border-bottom:1px solid var(--line); margin-bottom:4px;}
.ld-menu-moves{display:grid; grid-template-columns:1fr 1fr;}
.ld-menu-pad{padding:2px 8px 8px;}
.ld-pop-h{font-family:var(--mono); font-size:9.5px; letter-spacing:.12em; color:var(--ink-faint); padding:6px 8px 5px;}
.ld-pop-i{display:flex; align-items:center; gap:9px; width:100%; text-align:left;
  padding:7px 8px; border-radius:7px; font-size:13px; color:var(--ink);}
.ld-pop-i:hover{background:var(--panel-2);}
.ld-pop-i.is-on{font-weight:600;}
.ld-pop-i.is-danger{color:var(--q1);}
.ld-pop-i.is-danger:hover{background:var(--q1-tint);}
.ld-pop-i-t{flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
.ld-pop-tick{margin-left:auto; color:var(--accent); flex:none;}
.ld-pop-sep{height:1px; background:var(--line); margin:5px 4px;}
.ld-pop-empty{font-size:12.5px; color:var(--ink-faint); padding:14px 6px; line-height:1.45; text-align:center;}

.ld-modal{width:100%; max-width:460px; max-height:min(660px, calc(100vh - 40px)); display:flex; flex-direction:column;
  background:var(--panel); border-radius:16px; box-shadow:0 24px 60px rgba(20,30,50,.28); padding:16px 16px 14px; overflow:hidden;}
.ld-modal.is-sheet{max-width:none; border-radius:18px 18px 0 0; max-height:90vh; padding-bottom:calc(14px + env(safe-area-inset-bottom));}
.ld-vmodal{max-width:560px; overflow-y:auto; overscroll-behavior:contain;}
.ld-modal-head{display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex:none;}
.ld-modal-headtext{min-width:0; flex:1;}
.ld-modal-eyebrow{font-family:var(--mono); font-size:10px; letter-spacing:.13em; text-transform:uppercase; color:var(--ink-faint);}
.ld-modal-title{font-size:19px; font-weight:800; letter-spacing:-.02em; margin-top:2px;}
.ld-modal-range{font-family:var(--mono); font-size:11px; font-weight:500; color:var(--ink-faint); margin-left:6px; letter-spacing:.04em;}
.ld-modal-x{flex:none; width:32px; height:32px; border-radius:9px; display:grid; place-items:center; color:var(--ink-soft); background:var(--panel-2);}
.ld-modal-x:hover{color:var(--ink); background:var(--line);}
.ld-modal-meta{display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin:10px 0 10px; flex:none;}
.ld-modal-count{font-family:var(--mono); font-size:10px; color:var(--ink-faint); letter-spacing:.1em;}
.ld-catpill{display:inline-flex; align-items:center; font-size:11.5px; font-weight:600; color:var(--ink);
  padding:3px 10px; border-radius:999px; background:var(--cat-bg); box-shadow:inset 0 0 0 1px var(--cat);}
.ld-modal-occ{display:flex; flex-direction:column; gap:4px; margin-bottom:10px; flex:none;}
.ld-occ{display:flex; align-items:center; gap:8px; font-size:12.5px; color:var(--ink-soft); padding:7px 10px; background:var(--panel-2); border-radius:8px;}
.ld-occ.is-done{text-decoration:line-through; color:var(--ink-faint);}
.ld-search{display:flex; align-items:center; gap:8px; padding:0 11px; border:1px solid var(--line-2); border-radius:10px;
  background:var(--panel-2); color:var(--ink-faint); flex:none;}
.ld-search:focus-within{border-color:var(--accent); background:var(--panel);}
.ld-search input{flex:1; min-width:0; border:none; background:transparent; padding:11px 0; font-size:14.5px; color:var(--ink);}
.beacon .ld-search input:focus-visible{outline:none;}
.ld-modal-list{flex:1; min-height:90px; overflow-y:auto; margin-top:8px; display:flex; flex-direction:column; gap:1px; overscroll-behavior:contain;}
.ld-pick{display:flex; align-items:center; gap:10px; width:100%; text-align:left; padding:10px 10px; border-radius:9px; flex:none;}
.ld-pick:hover{background:var(--panel-2);}
.ld-pick-title{flex:1; min-width:0; font-size:13.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
.ld-pick-meta{flex:none; font-family:var(--mono); font-size:10px; color:var(--ink-faint); letter-spacing:.03em;}
.ld-pick-meta.is-missed{color:#9A6612;}
.ld-pick-new{color:var(--accent); font-weight:600;}

/* buttons */
.ld-btn{display:inline-flex; align-items:center; justify-content:center; gap:6px; font-size:12.5px; font-weight:600;
  padding:7px 12px; border-radius:9px; border:1px solid var(--line-2); background:var(--panel); color:var(--ink); white-space:nowrap;}
.ld-btn:hover{border-color:var(--ink);}
.ld-btn-dark{background:var(--ink); border-color:var(--ink); color:#fff;}
.ld-btn-dark:hover{background:#000;}
.ld-btn-sm{padding:5px 10px; font-size:12px;}

/* rail footer + reset */
.ld-railfoot{display:flex; align-items:center; justify-content:space-between; gap:8px;
  padding-top:12px; border-top:1px solid var(--line);}
.ld-saved{display:inline-flex; align-items:center; gap:7px; font-size:11px; color:var(--ink-faint);}
.ld-saved-dot{width:7px; height:7px; border-radius:999px; background:var(--q2);}
.ld-reset{display:inline-flex; align-items:center; gap:5px; font-size:11.5px; color:var(--ink-faint);
  padding:5px 8px; border-radius:7px;}
.ld-reset:hover{color:var(--q1); background:var(--q1-tint);}
.ld-reset-confirm{display:inline-flex; align-items:center; gap:6px; font-size:11.5px; color:var(--ink-soft); flex-wrap:wrap;}
.ld-reset-yes,.ld-reset-no{font-size:11.5px; padding:4px 9px; border-radius:7px;}
.ld-reset-yes{color:#fff; background:var(--q1);}
.ld-reset-no{color:var(--ink-soft); background:var(--panel-2); border:1px solid var(--line-2);}

/* loading + welcome */
.ld-loading{height:100vh; display:flex; flex-direction:column; align-items:center; justify-content:center;
  gap:14px; background:var(--bg); color:var(--ink-faint); font-size:13px;}
.ld-welcome{flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center;
  text-align:center; gap:14px; padding:30px; background:var(--panel);
  border:1px solid var(--line); border-radius:var(--radius);}
.ld-welcome-mark{width:48px; height:48px; border-radius:13px;}
.ld-welcome-brand{font-family:var(--mono); font-size:12px; letter-spacing:.22em; text-transform:uppercase; color:var(--ink-faint);}
.ld-welcome-title{font-size:22px; font-weight:800; letter-spacing:-.02em; margin:2px 0 0;}
.ld-welcome-text{max-width:420px; font-size:13.5px; color:var(--ink-soft); line-height:1.55; margin:0;}
.ld-welcome-row{display:flex; gap:8px; width:100%; max-width:360px; margin-top:4px;}
.ld-welcome-sample{font-size:12px; color:var(--ink-faint); padding:6px 10px; border-radius:8px;}
.ld-welcome-sample:hover{color:var(--accent); background:var(--panel-2);}

/* week planner: the whole page scrolls, so every row is reachable */
.ld-week{display:flex; flex-direction:column; gap:12px; background:var(--panel); border:1px solid var(--line);
  border-radius:var(--radius); padding:16px 18px;}
.ld-week-bar{display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;}
.ld-week-nav{display:flex; align-items:center; gap:6px;}
.ld-wk-btn{width:28px; height:28px; border-radius:8px; display:grid; place-items:center;
  color:var(--ink-soft); border:1px solid var(--line-2);}
.ld-wk-btn:hover{background:var(--panel-2); color:var(--ink);}
.ld-week-label{font-weight:700; font-size:14.5px; letter-spacing:-.01em; min-width:112px; text-align:center;}
.ld-wk-today{font-size:11.5px; color:var(--ink-soft); padding:5px 10px; border-radius:7px;
  border:1px solid var(--line-2); margin-left:4px;}
.ld-wk-today:hover{border-color:var(--ink); color:var(--ink);}
.ld-week-right{display:flex; align-items:center; gap:8px; flex-wrap:wrap;}
.ld-week-score{font-family:var(--mono); font-size:11px; letter-spacing:.06em; color:var(--ink-soft);
  background:var(--panel-2); border:1px solid var(--line); padding:5px 10px; border-radius:999px;}
.ld-wk-toggle{display:inline-flex; align-items:center; gap:6px; font-size:11.5px; color:var(--ink-soft);
  padding:5px 10px; border-radius:7px; border:1px solid var(--line-2);}
.ld-wk-toggle:hover{color:var(--ink); border-color:var(--ink);}
.ld-wk-toggle.on{color:var(--accent); border-color:var(--accent);}
.ld-wk-cat{color:var(--ink); font-weight:600;}

.ld-legend{display:flex; flex-wrap:wrap; align-items:center; gap:6px 14px;}
.ld-legend-i{display:inline-flex; align-items:center; gap:7px; font-size:11.5px; color:var(--ink-soft);}
.ld-legend-sw{width:16px; height:12px; border-radius:3px;}

.ld-grid-wrap{overflow-x:auto; padding-top:8px; -webkit-overflow-scrolling:touch;}
.ld-grid{display:grid; grid-template-columns:84px repeat(7, minmax(118px, 1fr)); grid-template-rows:auto;
  grid-auto-rows:minmax(96px, auto); gap:6px; min-width:900px;}
.ld-gcell{border-radius:9px;}
.ld-gcorner{position:sticky; left:0; z-index:3; background:var(--panel);}
.ld-ghead{display:flex; flex-direction:column; align-items:center; justify-content:center; gap:1px; padding:7px 0;
  background:var(--panel-2); border:1px solid var(--line);}
.ld-ghead-dow{font-family:var(--mono); font-size:10px; letter-spacing:.12em; text-transform:uppercase; color:var(--ink-faint);}
.ld-ghead-num{font-size:15px; font-weight:700; letter-spacing:-.01em;}
.ld-ghead.is-today{background:var(--ink); border-color:var(--ink);}
.ld-ghead.is-today .ld-ghead-dow{color:rgba(255,255,255,.72);}
.ld-ghead.is-today .ld-ghead-num{color:#fff;}
.ld-grow-label{position:sticky; left:0; z-index:3; background:var(--panel); display:flex; flex-direction:column;
  align-items:flex-end; justify-content:center; gap:1px; padding-right:9px;}
.ld-grow-name{font-family:var(--mono); font-size:10px; letter-spacing:.1em; text-transform:uppercase; color:var(--ink-faint);}
.ld-grow-time{font-family:var(--mono); font-size:9px; letter-spacing:.04em; color:#B6BDC8;}
.ld-grow-label.is-live .ld-grow-name{color:var(--accent);}
.ld-grow-label.is-live .ld-grow-time{color:var(--accent); opacity:.75;}

.ld-slot{position:relative; border:1px dashed var(--line-2); background:var(--panel-2); min-width:0;
  display:flex; flex-direction:column; gap:4px; padding:5px; transition:border-color .15s, background .15s;}
.ld-slot.is-today{background:#F0F4F8;}
.ld-slot.has-task{border-style:solid; border-color:var(--line); background:var(--panel);}
.ld-slot.has-cat{background:var(--cat-bg); border-style:solid; border-color:transparent; box-shadow:inset 3px 0 0 var(--cat);}
.ld-slot.has-cat.has-task{border-color:var(--cat-line);}
.ld-slot.is-done{background:var(--q2-tint); border-color:#CFE7E1;}
.ld-slot.is-part::before{content:""; position:absolute; left:8px; right:8px; top:-1px; height:3px; border-radius:0 0 3px 3px; background:var(--q2);}
.ld-slot.is-over{border-color:var(--accent); border-style:solid; background:var(--q2-tint);}
.ld-slot.is-live{outline:2px solid var(--accent); outline-offset:-1px;}
.ld-slot.is-dim{opacity:.3;}
.ld-slot-cat{font-family:var(--mono); font-size:8.5px; font-weight:600; letter-spacing:.11em; text-transform:uppercase;
  color:var(--cat-ink); padding:1px 2px 0 4px; line-height:1.2; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
.ld-slot-add{flex:1; width:100%; min-height:36px; display:grid; place-items:center; border-radius:7px; color:#C3CAD4;}
.ld-slot:hover .ld-slot-add{color:var(--ink-faint); background:rgba(255,255,255,.6);}
.ld-slot-stack{display:flex; flex-direction:column; gap:3px; width:100%; min-width:0;}
.ld-slot-task{display:flex; align-items:flex-start; gap:4px; width:100%; min-width:0;}
.ld-slot-task:not(.is-anchor){padding-left:2px;}
.ld-slot-task:not(.is-anchor) .ld-slot-title{font-size:11px; color:var(--ink-soft);}
.ld-slot-check{flex:none; color:var(--ink-faint); padding:1px;}
.ld-slot-check:hover{color:var(--accent);}
.ld-slot-task.is-done .ld-slot-check{color:var(--q2);}
.ld-slot-body{flex:1; min-width:0; display:flex; align-items:flex-start; gap:5px; padding-top:2px;}
.ld-slot-body .ld-dot{margin-top:4px;}
.ld-slot-title{font-size:12px; line-height:1.32; overflow:hidden; overflow-wrap:anywhere; display:-webkit-box;
  -webkit-line-clamp:3; -webkit-box-orient:vertical;}
.ld-slot-task.is-done .ld-slot-title{text-decoration:line-through; color:var(--ink-faint);}
.ld-slot-x{flex:none; color:var(--ink-faint); opacity:0; padding:1px; border-radius:5px; transition:opacity .15s;}
.ld-slot:hover .ld-slot-x{opacity:1;}
@media (hover:none){ .ld-slot-x{opacity:.6;} }
.ld-slot-x:hover{color:var(--q1); background:var(--q1-tint);}
.ld-slot-more{display:inline-flex; align-items:center; gap:3px; align-self:flex-start;
  font-family:var(--mono); font-size:9px; letter-spacing:.08em; text-transform:uppercase;
  color:#C3CAD4; padding:2px 4px; border-radius:5px;}
.ld-slot:hover .ld-slot-more{color:var(--ink-faint);}
.ld-slot-more:hover{background:rgba(255,255,255,.8); color:var(--accent) !important;}
.ld-now-badge{position:absolute; top:-8px; right:7px; z-index:2; font-family:var(--mono); font-size:8px;
  letter-spacing:.14em; color:#fff; background:var(--accent); padding:2px 5px; border-radius:4px;}
.ld-week-note{font-size:11.5px; color:var(--ink-faint); margin:0; line-height:1.5;}

/* paint mode (setting up categories) */
.ld-week.is-paint{user-select:none; -webkit-user-select:none;}
.ld-week.is-paint .ld-slot{cursor:crosshair; border-style:solid;}
.ld-week.is-paint .ld-slot > *:not(.ld-slot-cat){pointer-events:none; opacity:.5;}
.ld-week.is-paint .ld-slot:hover{outline:2px solid var(--ink); outline-offset:-2px;}
.ld-week .is-paintable{cursor:pointer;}
.ld-week .ld-grow-label.is-paintable:hover{background:var(--panel-2);}
.ld-week .ld-ghead.is-paintable:hover{border-color:var(--ink);}
.ld-catbar{display:flex; flex-direction:column; gap:12px; padding:13px 14px; border-radius:12px;
  border:1px solid var(--line-2); background:var(--panel-2);}
.ld-catbar-head{display:flex; align-items:flex-start; gap:12px;}
.ld-catbar-text{flex:1; min-width:0;}
.ld-catbar-title{display:flex; align-items:center; gap:7px; font-size:13.5px; font-weight:700;}
.ld-catbar-hint{font-size:11.5px; color:var(--ink-soft); margin-top:3px; line-height:1.5; max-width:640px;}
.ld-catbar-chips{display:flex; flex-wrap:wrap; gap:6px; align-items:center;}
.ld-catchip{display:inline-flex; align-items:center; border-radius:999px; background:var(--panel); border:1px solid var(--line-2); font-size:12px;}
.ld-catchip.on{border-color:var(--ink); box-shadow:0 0 0 1px var(--ink);}
.ld-catchip-main{display:inline-flex; align-items:center; gap:7px; padding:6px 4px 6px 10px; font-weight:500;}
.ld-catswatch{width:13px; height:13px; border-radius:4px; background:var(--cat-bg); box-shadow:inset 0 0 0 1.5px var(--cat);}
.ld-catchip-x{width:22px; height:22px; margin:0 3px 0 2px; border-radius:999px; display:grid; place-items:center; color:var(--ink-faint);}
.ld-catchip-x:hover{background:var(--q1-tint); color:var(--q1);}
.ld-catchip-confirm{display:inline-flex; align-items:center; gap:4px; padding:0 4px 0 2px; font-size:11px; color:var(--ink-soft);}
.ld-btnchip{display:inline-flex; align-items:center; gap:6px; padding:6px 11px; border-radius:999px;
  border:1px dashed var(--line-2); font-size:12px; color:var(--ink-soft); background:var(--panel);}
.ld-btnchip:hover{color:var(--ink); border-color:var(--ink-soft);}
.ld-btnchip.on{border-style:solid; border-color:var(--ink); color:var(--ink); box-shadow:0 0 0 1px var(--ink);}
.ld-catnew{display:inline-flex; align-items:center; gap:8px; flex-wrap:wrap; padding:5px; border-radius:12px; background:var(--panel); border:1px solid var(--line-2);}
.ld-catnew-in{width:180px; padding:6px 9px;}
.ld-catcolours{display:inline-flex; gap:6px;}
.ld-swatch{width:20px; height:20px; border-radius:999px; flex:none;}
.ld-swatch.on{box-shadow:0 0 0 2px var(--panel), 0 0 0 4px var(--ink);}

/* momentum banner */
.ld-mo{display:flex; align-items:center; gap:11px; padding:10px 13px; border-radius:11px;
  border:1px solid var(--line); background:var(--panel-2);}
.ld-mo-icon{display:grid; place-items:center; width:30px; height:30px; border-radius:9px; flex:none;
  background:var(--panel); border:1px solid var(--line); color:var(--ink-soft);}
.ld-mo-text{display:flex; flex-direction:column; gap:1px; min-width:0; flex:1;}
.ld-mo-label{font-size:13.5px; font-weight:700; letter-spacing:-.01em;}
.ld-mo-note{font-size:11.5px; color:var(--ink-soft);}
.ld-mo-meter{flex:none; width:96px; height:6px; border-radius:999px; background:var(--line); overflow:hidden;}
.ld-mo-fill{display:block; height:100%; border-radius:999px; background:var(--ink-faint);}
.ld-mo.tone-peak{background:#FFF3E8; border-color:#F3D3B4;}
.ld-mo.tone-peak .ld-mo-icon{color:#C2620E; border-color:#F3D3B4;}
.ld-mo.tone-peak .ld-mo-fill{background:#E07B1F;}
.ld-mo.tone-high{background:var(--q2-tint); border-color:#CFE7E1;}
.ld-mo.tone-high .ld-mo-icon{color:var(--q2); border-color:#CFE7E1;}
.ld-mo.tone-high .ld-mo-fill{background:var(--q2);}
.ld-mo.tone-mid .ld-mo-icon{color:var(--q2);}
.ld-mo.tone-mid .ld-mo-fill{background:var(--q2);}

/* live slot */
.ld-livebar{display:flex; align-items:center; gap:10px; flex-wrap:wrap; padding:9px 13px;
  border:1px solid #CFE7E1; background:var(--q2-tint); border-radius:11px;}
.ld-live-tag{display:inline-flex; align-items:center; gap:5px; flex:none; font-family:var(--mono);
  font-size:9.5px; letter-spacing:.14em; color:#fff; background:var(--q2); padding:4px 8px; border-radius:6px;}
.ld-live-period{font-size:12.5px; font-weight:700; letter-spacing:-.01em; flex:none;}
.ld-live-tasks{display:flex; flex-wrap:wrap; gap:6px; min-width:0;}
.ld-live-task{display:inline-flex; align-items:center; gap:6px; font-size:12.5px; color:var(--ink);
  background:var(--panel); border:1px solid #CFE7E1; padding:4px 10px; border-radius:999px; text-align:left;}
.ld-live-task:hover{border-color:var(--q2);}
.ld-live-task.is-done{color:var(--ink-faint); text-decoration:line-through;}
.ld-live-empty{font-size:12px; color:var(--ink-soft);}

/* progress view */
.ld-progress-view{display:flex; flex-direction:column; gap:14px; background:var(--panel); border:1px solid var(--line);
  border-radius:var(--radius); padding:20px 22px;}
.ld-arch-head{display:flex; align-items:baseline; gap:10px; flex-wrap:wrap;}
.ld-arch-gap{margin-top:10px;}
.ld-arch-title{font-size:14px; font-weight:800; letter-spacing:-.01em; margin:0;}
.ld-arch-sub{font-family:var(--mono); font-size:10px; letter-spacing:.1em; color:var(--ink-faint);}
.ld-vgrid{display:grid; grid-template-columns:repeat(auto-fill, minmax(290px, 1fr)); gap:12px;}
.ld-vcard{display:flex; flex-direction:column; gap:10px; padding:14px 14px 13px; border:1px solid var(--line);
  border-radius:12px; background:var(--panel); border-top:3px solid var(--vc); min-width:0;}
.ld-vcard-head{display:flex; align-items:flex-start; justify-content:space-between; gap:8px;}
.ld-vcard-name{display:flex; align-items:center; gap:8px; font-size:14.5px; font-weight:700; letter-spacing:-.01em; min-width:0;}
.ld-vcard-nm{overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
.ld-vcard-sub{font-size:11.5px; color:var(--ink-faint); margin-top:-6px;}
.ld-vstatus{flex:none; font-size:11px; font-weight:700; padding:3px 9px; border-radius:999px; background:var(--panel-2); color:var(--ink-soft); white-space:nowrap;}
.ld-vstatus.tone-high{background:var(--q2-tint); color:var(--q2);}
.ld-vstatus.tone-mid{background:#EEF4FB; color:#2F5F9E;}
.ld-vstatus.tone-low{background:var(--q3-tint); color:#9A6612;}
.ld-vstatus.tone-peak{background:#FFF3E8; color:#C2620E;}
.ld-vbar{display:flex; flex-direction:column; gap:5px;}
.ld-vbar-top{display:flex; justify-content:space-between; align-items:baseline; gap:10px; font-size:11.5px;}
.ld-vbar-k{font-family:var(--mono); font-size:9.5px; letter-spacing:.12em; color:var(--ink-faint); flex:none;}
.ld-vbar-v{color:var(--ink-soft); text-align:right; min-width:0;}
.ld-track{height:7px; border-radius:999px; background:var(--line); overflow:hidden;}
.ld-fill{display:block; height:100%; border-radius:999px; min-width:3px;}
.ld-fill.is-time{background:repeating-linear-gradient(135deg, #9AA3B0 0 4px, #B8BFCA 4px 8px);}
.ld-sparkwrap{display:flex; flex-direction:column; gap:3px;}
.ld-spark{width:100%; height:46px; display:block; background:var(--panel-2); border-radius:8px;}
.ld-spark-goal{stroke:var(--line-2); stroke-width:1; vector-effect:non-scaling-stroke;}
.ld-spark-pace{stroke:#9AA3B0; stroke-width:1; stroke-dasharray:4 4; vector-effect:non-scaling-stroke;}
.ld-spark-cap{font-size:10.5px; color:var(--ink-faint);}
.ld-vnext{display:flex; align-items:center; gap:7px; font-size:12.5px; color:var(--ink-soft);}
.ld-veffort{display:flex; align-items:center; gap:6px; font-size:11.5px; color:var(--ink-soft);}
.ld-veffort svg{color:var(--q2); flex:none;}
.ld-vnote{font-size:11.5px; color:#8A5A0F; background:var(--q3-tint); border-radius:8px; padding:7px 9px; line-height:1.45;}
.ld-vnote.is-soft{color:var(--ink-soft); background:var(--panel-2);}
.ld-vcard-actions{display:flex; gap:6px; flex-wrap:wrap; margin-top:auto; padding-top:2px;}
.ld-unaligned{font-size:12px; color:var(--ink-faint); margin:0;}
.ld-loginput{display:flex; gap:6px; align-items:center; width:100%;}
.ld-loginput .ld-field-in{flex:1; min-width:0;}

.ld-arch-day{display:flex; flex-direction:column; gap:6px;}
.ld-arch-daylabel{font-family:var(--mono); font-size:10px; letter-spacing:.13em; color:var(--ink-faint); text-transform:uppercase;}
.ld-arow{display:flex; align-items:center; gap:10px; padding:8px 10px; border-radius:9px;
  border:1px solid var(--line); background:var(--panel);}
.ld-arow-check{color:var(--q2); flex:none;}
.ld-arow-title{flex:1; min-width:0; font-size:13.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
.ld-arow-btn{flex:none; width:26px; height:26px; border-radius:7px; display:grid; place-items:center; color:var(--ink-faint);}
.ld-arow-btn:hover{background:var(--panel-2); color:var(--ink);}
.ld-arow-btn.ld-del:hover{color:var(--q1); background:var(--q1-tint);}
.ld-arch-empty{display:flex; flex-direction:column; align-items:center; justify-content:center;
  gap:10px; color:var(--ink-faint); text-align:center; padding:26px;}
.ld-arch-empty p{max-width:300px; font-size:13px; margin:0;}

/* vision editor */
.ld-vname-in{width:100%; font-size:19px; font-weight:800; letter-spacing:-.02em; border:none; border-bottom:1px dashed var(--line-2);
  padding:2px 0 5px; margin-top:2px; background:transparent; color:var(--ink);}
.beacon .ld-vname-in:focus-visible{outline:none; border-bottom-color:var(--accent);}
.ld-vcolours{display:flex; gap:9px; margin:12px 0 2px; flex:none;}
.ld-vsec{display:flex; flex-direction:column; gap:10px; padding:16px 0; border-bottom:1px solid var(--line); flex:none;}
.ld-vsec-h{display:flex; align-items:center; gap:7px; font-size:13.5px; font-weight:700;}
.ld-seg{display:flex; flex-wrap:wrap; gap:6px;}
.ld-seg-b{font-size:12.5px; padding:6px 12px; border-radius:999px; border:1px solid var(--line-2); color:var(--ink-soft); background:var(--panel);}
.ld-seg-b:hover{border-color:var(--ink-soft); color:var(--ink);}
.ld-seg-b.on{background:var(--ink); border-color:var(--ink); color:#fff;}
.ld-vrow2{display:grid; grid-template-columns:1fr 1fr; gap:10px;}
.ld-vrow2.ld-vrow3{grid-template-columns:1fr 112px;}
.ld-field{display:flex; flex-direction:column; gap:5px; min-width:0;}
.ld-field > span{font-family:var(--mono); font-size:9.5px; letter-spacing:.12em; color:var(--ink-faint);}
.ld-field-in{width:100%; min-width:0; padding:8px 10px; border:1px solid var(--line-2); border-radius:9px; font-size:13.5px; background:var(--panel-2); color:var(--ink);}
.ld-field .ld-date-in{padding:8px 10px; font-size:13.5px; border-radius:9px;}
.ld-field-static{padding:8px 0; font-size:13.5px; font-weight:600;}
.ld-vhelp{font-size:11.5px; color:var(--ink-faint); margin:0; line-height:1.5;}
.ld-loglist{display:flex; flex-direction:column; gap:3px;}
.ld-logrow{display:flex; align-items:center; gap:10px; font-size:12.5px; padding:5px 6px 5px 10px; border-radius:7px; background:var(--panel-2);}
.ld-logdate{font-family:var(--mono); font-size:11px; color:var(--ink-faint);}
.ld-logval{flex:1; font-weight:600;}
.ld-logx{width:24px; height:24px; border-radius:6px; display:grid; place-items:center; color:var(--ink-faint); flex:none;}
.ld-logx:hover{color:var(--q1); background:var(--q1-tint);}
.ld-mslist{display:flex; flex-direction:column; gap:4px;}
.ld-ms{display:flex; align-items:center; gap:9px; padding:6px 6px 6px 9px; border-radius:8px; background:var(--panel-2);}
.ld-ms-check{flex:none; color:var(--ink-faint); display:grid; place-items:center;}
.ld-ms.is-done .ld-ms-check{color:var(--q2);}
.ld-ms-title{flex:1; min-width:0; font-size:13px;}
.ld-ms.is-done .ld-ms-title{color:var(--ink-faint); text-decoration:line-through;}
.ld-modal-foot{display:flex; align-items:center; justify-content:space-between; gap:10px; padding-top:14px; flex-wrap:wrap; flex:none;}

/* phones and narrow windows */
@media (max-width:880px){
  .ld-shell{flex-direction:column; height:auto; min-height:100vh; overflow:visible;}
  .ld-rail{width:auto; border-right:none; border-bottom:1px solid var(--line); overflow:visible;}
  .ld-main, .ld-main.is-scroll{padding:14px; overflow:visible;}
  .ld-board{grid-template-columns:1fr; grid-template-rows:none;}
  .ld-quad{min-height:200px;}
  .ld-quad-body{overflow:visible;}
  .ld-inbox{min-height:90px;}
  .ld-beacon{flex-wrap:wrap;}
  .ld-beacon-text{white-space:normal;}
  .ld-week{padding:12px;}
  .ld-grid{min-width:780px; grid-template-columns:76px repeat(7, minmax(96px, 1fr));}
  .ld-grow-name{font-size:9px; letter-spacing:.05em;}
  .ld-grow-label{padding-right:7px;}
  .ld-progress-view{padding:14px;}
  .ld-vgrid{grid-template-columns:1fr;}
}
@media (max-width:520px){
  .ld-vrow2{grid-template-columns:1fr;}
  .ld-vrow2.ld-vrow3{grid-template-columns:1fr 96px;}
  .ld-catnew-in{width:100%;}
}
@media (prefers-reduced-motion:reduce){
  .beacon *{transition:none; animation:none;}
}
`;
