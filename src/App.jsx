import React, { useState, useEffect } from "react";
import {
  Plus, X, ChevronUp, ChevronDown, ArrowRight, Trash2,
  Inbox, Star, Compass, Circle, CheckCircle2, MoreHorizontal, Calendar,
  RotateCcw, Archive, ChevronLeft, ChevronRight, CalendarDays, Flame, TrendingUp, Clock,
} from "lucide-react";

// ---- static config -------------------------------------------------------

const QUADS = [
  { id: "q1", eyebrow: "URGENT · IMPORTANT",      verb: "Do now",   hint: "Crises and deadlines. Clear these today.",          v: "--q1", tint: "--q1-tint" },
  { id: "q2", eyebrow: "IMPORTANT · NOT URGENT",  verb: "Invest",   hint: "Where your visions get built. Protect this time.",   v: "--q2", tint: "--q2-tint", hero: true },
  { id: "q3", eyebrow: "URGENT · NOT IMPORTANT",  verb: "Delegate", hint: "Necessary noise. Hand off or batch it.",             v: "--q3", tint: "--q3-tint" },
  { id: "q4", eyebrow: "NOT URGENT · NOT IMPT.",  verb: "Drop",     hint: "Probably not worth doing. Defer or delete.",         v: "--q4", tint: "--q4-tint" },
];

// week planner: periods, not clock times. A slot is "done" when its task is done,
// whatever the hour was. Ranges exist only to work out which slot is live now.
// Night runs 19:00 → 03:00: past midnight you're still in tonight, not tomorrow.
const PERIODS = [
  { id: "early",     label: "Early morning", short: "Early",     from: 3,  to: 7,  optional: true },
  { id: "morning",   label: "Morning",       short: "Morning",   from: 7,  to: 12 },
  { id: "afternoon", label: "Afternoon",     short: "Afternoon", from: 12, to: 16 },
  { id: "evening",   label: "Evening",       short: "Evening",   from: 16, to: 19 },
  { id: "night",     label: "Night",         short: "Night",     from: 19, to: 27 },
];
const hh = (h) => String(h % 24).padStart(2, "0");
const rangeLabel = (p) => `${hh(p.from)}–${hh(p.to)}`;

// which slot is live right now (null if it falls in a hidden row)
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

const VISION_PALETTE = ["#1F9D6B", "#E0533B", "#7A5AF0", "#D98A1F", "#3B6FE0", "#D6457F", "#0E9AA8"];

const SEED_VISIONS = [
  { id: "v1", name: "Financial freedom", color: "#1F9D6B" },
  { id: "v2", name: "Strength & health", color: "#E0533B" },
  { id: "v3", name: "Master my craft",   color: "#7A5AF0" },
  { id: "v4", name: "Family & home",     color: "#D98A1F" },
];

const _today = new Date();
_today.setHours(0, 0, 0, 0);
const isoIn = (n) => {
  const d = new Date(_today);
  d.setDate(d.getDate() + n);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
};
const _now = Date.now();
// ISO date for a weekday (0=Mon..6=Sun) within the current week — used by sample data
const wkISO = (dow) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + dow);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
};
const agoMs = (days) => _now - days * 86400000 - 36e5;

const SEED_TASKS = [
  { id: "t1",  title: "Finish investor deck",             quadrant: "q1", visionId: "v1", done: false, due: isoIn(2), slot: { date: wkISO(1), period: "morning" } },
  { id: "t2",  title: "Reply to landlord about the lease", quadrant: "q1", visionId: "v4", done: false, due: isoIn(0), slot: { date: wkISO(1), period: "morning" } },
  { id: "t3",  title: "Build a 3-month emergency fund",   quadrant: "q2", visionId: "v1", done: false, due: null, slot: { date: wkISO(2), period: "evening" } },
  { id: "t4",  title: "Lock in a 3×/week training plan",  quadrant: "q2", visionId: "v2", done: false, due: null, slot: { date: wkISO(0), period: "morning" } },
  { id: "t5",  title: "Publish the portfolio case study", quadrant: "q2", visionId: "v3", done: false, due: isoIn(10), slot: { date: wkISO(3), period: "afternoon" } },
  { id: "t6",  title: "Send the event RSVP",              quadrant: "q3", visionId: null, done: false, due: isoIn(1) },
  { id: "t7",  title: "Renew the domain name",            quadrant: "q3", visionId: "v3", done: false, due: isoIn(-2) },
  { id: "t8",  title: "Reorganise browser bookmarks",     quadrant: "q4", visionId: null, done: false, due: null },
  { id: "t9",  title: "Compare mechanical keyboards",     quadrant: "q4", visionId: null, done: false, due: null },
  { id: "t10", title: "Draft 2026 goals review",          quadrant: "inbox", visionId: "v1", done: false, due: null },
  { id: "t11", title: "Book a dentist appointment",       quadrant: "inbox", visionId: "v2", done: false, due: isoIn(5) },
  { id: "t12", title: "Call mentor about my next move",   quadrant: "inbox", visionId: "v3", done: false, due: null, slot: { date: wkISO(4), period: "afternoon" } },
  { id: "c1", title: "Reviewed the monthly budget",      quadrant: "q2", visionId: "v1", done: true, due: null, completedAt: agoMs(0) },
  { id: "c2", title: "Morning run, 5km",                 quadrant: "q2", visionId: "v2", done: true, due: null, completedAt: agoMs(0), slot: { date: wkISO(0), period: "early" } },
  { id: "c3", title: "Opened the business account",      quadrant: "q1", visionId: "v1", done: true, due: null, completedAt: agoMs(1) },
  { id: "c4", title: "Finished the React course module", quadrant: "q2", visionId: "v3", done: true, due: null, completedAt: agoMs(1), slot: { date: wkISO(0), period: "evening" } },
  { id: "c5", title: "Cleared the email backlog",        quadrant: "q3", visionId: null, done: true, due: null, completedAt: agoMs(1) },
  { id: "c6", title: "Planned a date night",             quadrant: "q2", visionId: "v4", done: true, due: null, completedAt: agoMs(2) },
  { id: "c7", title: "Read a leadership chapter",        quadrant: "q2", visionId: "v3", done: true, due: null, completedAt: agoMs(2) },
  { id: "c8", title: "Negotiated a pay rise",            quadrant: "q1", visionId: "v1", done: true, due: null, completedAt: agoMs(3) },
  { id: "c9", title: "Meal-prepped for the week",        quadrant: "q2", visionId: "v2", done: true, due: null, completedAt: agoMs(3) },
];

const nid = () => Math.random().toString(36).slice(2, 9);

function dueMeta(due) {
  if (!due) return null;
  const d = new Date(due + "T00:00:00");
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

// --- week helpers (weeks run Monday → Sunday) ---
const toISO = (d) => {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
};
const mondayOf = (date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const shift = (d.getDay() + 6) % 7; // Sun=0 → 6
  d.setDate(d.getDate() - shift);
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

// ---- persistence ---------------------------------------------------------
// In this preview the artifact's built-in storage is used. The localStorage
// branch is what runs once you host this yourself — that's the no-account,
// per-browser saving: data stays on the visitor's device, no sign-up.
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
  } catch { /* storage unavailable — keep working in memory */ }
}
async function clearState() {
  try {
    if (hasCloud()) { await window.storage.delete(STORE_KEY); return; }
    window.localStorage.removeItem(STORE_KEY);
  } catch { /* ignore */ }
}

// ---- component -----------------------------------------------------------

export default function Beacon() {
  const [visions, setVisions] = useState([]);
  const [tasks, setTasks] = useState([]);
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
  const [openMenu, setOpenMenu] = useState(null);    // { type:'move'|'vision'|'date', taskId }
  const [view, setView] = useState("board");
  const [loaded, setLoaded] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  // week planner
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const [showEarly, setShowEarly] = useState(false);
  const [slotPicker, setSlotPicker] = useState(null);  // { date, period }
  const [overSlot, setOverSlot] = useState(null);      // "date|period"
  const [now, setNow] = useState(() => Date.now());

  // keep the "live now" highlight accurate as time passes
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
        if (typeof data.showEarly === "boolean") setShowEarly(data.showEarly);
      }
      if (alive) setLoaded(true);
    })();
    return () => { alive = false; };
  }, []);

  // save on change (debounced), once loaded
  useEffect(() => {
    if (!loaded) return;
    const id = setTimeout(() => saveState({ tasks, visions, showEarly }), 400);
    return () => clearTimeout(id);
  }, [tasks, visions, showEarly, loaded]);

  const resetAll = async () => {
    await clearState();
    setTasks([]);
    setVisions([]);
    setActiveVision(null);
    setView("board");
    setConfirmReset(false);
  };
  const loadSample = () => { setTasks(SEED_TASKS); setVisions(SEED_VISIONS); };

  const visionById = (id) => visions.find((v) => v.id === id) || null;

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

  // archive / progress
  const archived = tasks.filter((t) => t.done);
  const archivedCount = archived.length;
  const visionStats = [
    ...visions.map((v) => ({ id: v.id, name: v.name, color: v.color, count: archived.filter((t) => t.visionId === v.id).length })),
    { id: null, name: "Unaligned", color: "#9AA3B0", count: archived.filter((t) => !t.visionId).length },
  ];
  const maxCount = Math.max(1, ...visionStats.map((s) => s.count));
  const visibleArchived = archived.filter(visible).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  const archDays = [];
  for (const t of visibleArchived) {
    const key = dayKey(t.completedAt || Date.now());
    let g = archDays.find((x) => x.key === key);
    if (!g) { g = { key, label: dayLabel(t.completedAt || Date.now()), items: [] }; archDays.push(g); }
    g.items.push(t);
  }

  // ---- mutations ----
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
  const SLOT_CAP = 3;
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
  const addVision = () => {
    const name = visionDraft.trim();
    if (!name) return;
    const color = VISION_PALETTE[visions.length % VISION_PALETTE.length];
    setVisions((vs) => [...vs, { id: nid(), name, color }]);
    setVisionDraft("");
    setAddingVision(false);
  };
  const removeVision = (vid) => {
    setVisions((vs) => vs.filter((v) => v.id !== vid));
    setTasks((ts) => ts.map((t) => (t.visionId === vid ? { ...t, visionId: null } : t)));
    if (activeVision === vid) setActiveVision(null);
  };

  // ---- small pieces ----
  const VisionDot = ({ color, size = 11 }) => (
    <span
      className={"ld-dot" + (color ? "" : " ld-dot-empty")}
      style={color ? { background: color, width: size, height: size } : { width: size, height: size }}
    />
  );

  const TaskCard = ({ task, zone }) => {
    const vis = visionById(task.visionId);
    const prio = priorityOf(task.id);
    const isEditing = editing === task.id;
    return (
      <div
        className={"ld-card" + (task.done ? " is-done" : "") + (draggedId === task.id ? " is-dragging" : "")}
        draggable={!isEditing}
        onDragStart={(e) => { setDraggedId(task.id); e.dataTransfer.effectAllowed = "move"; }}
        onDragEnd={() => { setDraggedId(null); setOverZone(null); }}
      >
        <button className="ld-check" aria-label={task.done ? "Mark as not done" : "Mark as done"} onClick={() => toggleDone(task.id)}>
          {task.done ? <CheckCircle2 size={18} /> : <Circle size={18} />}
        </button>

        {prio != null && !task.done && (
          <span className="ld-prio" style={{ color: `var(${zone === "q1" ? "--q1" : "--q2"})`, borderColor: `var(${zone === "q1" ? "--q1" : "--q2"})` }}>
            {prio}
          </span>
        )}

        <div className="ld-card-main">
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
            <button
              className="ld-vis"
              aria-label="Change vision"
              onClick={() => setOpenMenu({ type: "vision", taskId: task.id })}
            >
              <VisionDot color={vis?.color} />
            </button>
          )}
          {!isEditing && (
            <span className="ld-title" title="Double-click to rename" onDoubleClick={() => { setEditing(task.id); setEditText(task.title); }}>
              {task.title}
            </span>
          )}
          {!isEditing && task.slot && (() => {
            const d = new Date(task.slot.date + "T00:00:00");
            const p = PERIODS.find((x) => x.id === task.slot.period);
            return (
              <span className="ld-slotchip" title={`Planned: ${p?.label}`}>
                <CalendarDays size={10} />
                {d.toLocaleDateString("en-GB", { weekday: "short" })} · {p?.short} {p ? rangeLabel(p) : ""}
              </span>
            );
          })()}
          {!isEditing && task.due && (() => {
            const m = dueMeta(task.due);
            return (
              <button className={"ld-due " + m.tone} onClick={() => setOpenMenu({ type: "date", taskId: task.id })} aria-label="Change due date">
                <Calendar size={11} /> {m.label}
              </button>
            );
          })()}
        </div>

        <div className="ld-card-tools">
          {zone !== "inbox" && !task.done && !task.due && (
            <span className="ld-reorder">
              <button aria-label="Move up" onClick={() => reorder(task.id, "up")}><ChevronUp size={14} /></button>
              <button aria-label="Move down" onClick={() => reorder(task.id, "down")}><ChevronDown size={14} /></button>
            </span>
          )}
          {!task.due && (
            <button aria-label="Add due date" onClick={() => setOpenMenu({ type: "date", taskId: task.id })}><Calendar size={14} /></button>
          )}
          <button aria-label="Move to…" onClick={() => setOpenMenu({ type: "move", taskId: task.id })}><MoreHorizontal size={15} /></button>
          <button aria-label="Delete" className="ld-del" onClick={() => removeTask(task.id)}><Trash2 size={14} /></button>
        </div>

        {openMenu && openMenu.taskId === task.id && (
          <div className="ld-pop" onClick={(e) => e.stopPropagation()}>
            {openMenu.type === "move" && (
              <>
                <div className="ld-pop-h">Move to</div>
                {[...QUADS.map((q) => ({ id: q.id, label: q.verb })), { id: "inbox", label: "Inbox" }]
                  .filter((o) => o.id !== zone)
                  .map((o) => (
                    <button key={o.id} className="ld-pop-i" onClick={() => moveTask(task.id, o.id)}>{o.label}</button>
                  ))}
                <div className="ld-pop-sep" />
                {task.slot ? (
                  <button className="ld-pop-i" onClick={() => { unschedule(task.id); setOpenMenu(null); }}>
                    <X size={13} /> Remove from week
                  </button>
                ) : (
                  <button className="ld-pop-i" onClick={() => { setOpenMenu(null); setView("week"); }}>
                    <CalendarDays size={13} /> Plan into week
                  </button>
                )}
              </>
            )}
            {openMenu.type === "vision" && (
              <>
                <div className="ld-pop-h">Point at a vision</div>
                {visions.map((v) => (
                  <button key={v.id} className="ld-pop-i" onClick={() => setVision(task.id, v.id)}>
                    <VisionDot color={v.color} /> {v.name}
                  </button>
                ))}
                <button className="ld-pop-i" onClick={() => setVision(task.id, null)}>
                  <VisionDot /> No vision
                </button>
              </>
            )}
            {openMenu.type === "date" && (
              <>
                <div className="ld-pop-h">Due date</div>
                <input
                  className="ld-date-in" type="date" autoFocus value={task.due || ""}
                  onChange={(e) => { setDue(task.id, e.target.value); setOpenMenu(null); }}
                />
                {task.due && (
                  <button className="ld-pop-i" onClick={() => { setDue(task.id, null); setOpenMenu(null); }}>
                    <X size={13} /> Clear date
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  const dropProps = (zone) => ({
    onDragOver: (e) => { e.preventDefault(); if (overZone !== zone) setOverZone(zone); },
    onDragLeave: (e) => { if (e.currentTarget === e.target) setOverZone(null); },
    onDrop: (e) => { e.preventDefault(); if (draggedId) moveTask(draggedId, zone); setOverZone(null); setDraggedId(null); },
  });

  // --- week planner data ---
  const days = weekDays(weekStart);
  const periodRows = PERIODS.filter((p) => !p.optional || showEarly);
  const weekISOs = days.map((d) => d.iso);
  const tasksInSlot = (iso, period) => tasks.filter((t) => t.slot && t.slot.date === iso && t.slot.period === period);
  const schedulable = tasks.filter((t) => !t.done && !t.slot);

  // a slot counts once, and only when every task in it is done
  const weekSlots = [];
  for (const d of days) for (const p of periodRows) {
    const items = tasksInSlot(d.iso, p.id);
    if (items.length) weekSlots.push({ date: d.iso, done: items.every((t) => t.done) });
  }
  const slotsPlanned = weekSlots.length;  const slotsDone = weekSlots.filter((s) => s.done).length;
  const rate = slotsPlanned ? slotsDone / slotsPlanned : 0;
  const todayISO = toISO(new Date());
  const isFutureWeek = weekISOs[0] > todayISO;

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
  const liveTasks = live ? tasks.filter((t) => t.slot && t.slot.date === live.date && t.slot.period === live.period) : [];

  // momentum: rewards finishing what you planned, not sheer volume
  const momentum = (() => {
    if (isFutureWeek) return { key: "ahead", label: "Planned ahead", note: `${slotsPlanned} slot${slotsPlanned === 1 ? "" : "s"} lined up for this week.`, tone: "neutral" };
    if (slotsPlanned === 0) return { key: "empty", label: "Nothing planned", note: "Drop a task into a slot to start the week.", tone: "neutral" };
    if (slotsDone === 0) return { key: "start", label: "Not started", note: "Pick one slot and start there — momentum builds from one.", tone: "low" };
    if (slotsDone >= 20 || (slotsDone >= 12 && rate >= 0.85)) return { key: "fire", label: "On fire", note: "Outstanding week. You're really doing it.", tone: "peak" };
    if (slotsDone >= 12 || (slotsDone >= 7 && rate >= 0.8)) return { key: "strong", label: "Strong week", note: "Real progress — keep this rhythm going.", tone: "high" };
    if (rate >= 0.8) return { key: "precise", label: "Fully delivered", note: "A focused week, and you finished what you set. That counts.", tone: "high" };
    if (slotsDone >= 5) return { key: "steady", label: "Steady", note: "Solid and consistent. Keep it up.", tone: "mid" };
    if (rate < 0.4 && slotsPlanned >= 10) return { key: "over", label: "Over-planned", note: "More slots than the week could hold. Try planning fewer next week.", tone: "low" };
    return { key: "building", label: "Finding your rhythm", note: "Early days this week — one more slot moves the needle.", tone: "low" };
  })();

  const inboxTasks = tasks.filter((t) => t.quadrant === "inbox");
  const inboxCount = inboxTasks.filter((t) => !t.done).length;
  const isFresh = tasks.length === 0 && visions.length === 0;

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

            <button className={"ld-vrow" + (activeVision === null ? " on" : "")} onClick={() => setActiveVision(null)}>
              <span className="ld-vrow-l"><VisionDot color="#9AA3B0" /> All visions</span>
            </button>
            {visions.map((v) => (
              <button key={v.id} className={"ld-vrow" + (activeVision === v.id ? " on" : "")} onClick={() => setActiveVision(activeVision === v.id ? null : v.id)} style={activeVision === v.id ? { boxShadow: `inset 3px 0 0 ${v.color}` } : undefined}>
                <span className="ld-vrow-l"><VisionDot color={v.color} /> {v.name}</span>
                <span className="ld-vrow-x" onClick={(e) => { e.stopPropagation(); removeVision(v.id); }} aria-label="Delete vision"><X size={12} /></span>
              </button>
            ))}
          </div>

          <div className="ld-section ld-inbox" {...dropProps("inbox")} style={overZone === "inbox" ? { boxShadow: "inset 0 0 0 2px var(--accent)" } : undefined}>
            <div className="ld-sec-head"><span><Inbox size={12} /> INBOX · {inboxCount}</span></div>
            {inboxTasks.length === 0 ? (
              <div className="ld-empty">Inbox zero. Capture anything above.</div>
            ) : (
              byUrgency(inboxTasks.filter((t) => !t.done))
                .filter(visible)
                .map((t) => <TaskCard key={t.id} task={t} zone="inbox" />)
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
        <main className="ld-main">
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
              <button className={"ld-tab" + (view === "archive" ? " on" : "")} onClick={() => setView("archive")}>
                Archive{archivedCount > 0 && <span className="ld-tab-n">{archivedCount}</span>}
              </button>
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
                      {nextTask.title}
                    </span>
                  ) : (
                    <span className="ld-beacon-empty">Nothing queued — add tasks to Do now or Invest.</span>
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
                          ordered.map((t) => <TaskCard key={t.id} task={t} zone={q.id} />)
                        )}
                      </div>
                    </div>
                  );
                })}
              </section>
            </>
          )}

          {view === "week" && (
            <section className="ld-week">
              <div className="ld-week-bar">
                <div className="ld-week-nav">
                  <button className="ld-wk-btn" aria-label="Previous week" onClick={() => setWeekStart((d) => { const n = new Date(d); n.setDate(n.getDate() - 7); return n; })}><ChevronLeft size={15} /></button>
                  <span className="ld-week-label">{weekLabel(weekStart)}</span>
                  <button className="ld-wk-btn" aria-label="Next week" onClick={() => setWeekStart((d) => { const n = new Date(d); n.setDate(n.getDate() + 7); return n; })}><ChevronRight size={15} /></button>
                  <button className="ld-wk-today" onClick={() => setWeekStart(mondayOf(new Date()))}>This week</button>
                </div>
                <div className="ld-week-right">
                  <span className="ld-week-score">
                    {slotsDone}/{slotsPlanned} slots done
                  </span>
                  <button className={"ld-wk-toggle" + (showEarly ? " on" : "")} onClick={() => setShowEarly((s) => !s)}>
                    {showEarly ? "Hide" : "Show"} early morning
                  </button>
                </div>
              </div>

              {live && !isFutureWeek && (
                <div className="ld-livebar">
                  <span className="ld-live-tag"><Clock size={12} /> RIGHT NOW</span>
                  <span className="ld-live-period">{livePeriod?.label} · {rangeLabel(livePeriod)}</span>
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

              <div className="ld-grid-wrap">
                <div className="ld-grid" style={{ gridTemplateRows: `auto repeat(${periodRows.length}, minmax(84px, 1fr))` }}>
                  <div className="ld-gcell ld-gcorner" />
                  {days.map((d) => (
                    <div key={d.iso} className={"ld-gcell ld-ghead" + (d.isToday ? " is-today" : "")}>
                      <span className="ld-ghead-dow">{d.dow}</span>
                      <span className="ld-ghead-num">{d.num}</span>
                    </div>
                  ))}

                  {periodRows.map((p) => (
                    <React.Fragment key={p.id}>
                      <div className={"ld-gcell ld-grow-label" + (live?.period === p.id ? " is-live" : "")}>
                        <span className="ld-grow-name">{p.short}</span>
                        <span className="ld-grow-time">{rangeLabel(p)}</span>
                      </div>
                      {days.map((d) => {
                        const items = tasksInSlot(d.iso, p.id);
                        const key = `${d.iso}|${p.id}`;
                        const allDone = items.length > 0 && items.every((t) => t.done);
                        const someDone = items.some((t) => t.done) && !allDone;
                        const dim = items.length > 0 && activeVision && items.every((t) => t.visionId !== activeVision);
                        const full = items.length >= SLOT_CAP;
                        const isLive = live && live.date === d.iso && live.period === p.id;
                        return (
                          <div
                            key={key}
                            className={"ld-gcell ld-slot" + (d.isToday ? " is-today" : "") + (isLive ? " is-live" : "") + (items.length ? " has-task" : "") + (allDone ? " is-done" : "") + (someDone ? " is-part" : "") + (dim ? " is-dim" : "") + (overSlot === key ? " is-over" : "")}
                            onDragOver={(e) => { if (draggedId && !full) { e.preventDefault(); setOverSlot(key); } }}
                            onDragLeave={(e) => { if (e.currentTarget === e.target) setOverSlot(null); }}
                            onDrop={(e) => { e.preventDefault(); if (draggedId) scheduleTask(draggedId, d.iso, p.id); setOverSlot(null); setDraggedId(null); }}
                          >
                            {isLive && <span className="ld-now-badge">NOW</span>}
                            {items.length > 0 ? (
                              <div className="ld-slot-stack">
                                {items.map((t, i) => (
                                  <div key={t.id} className={"ld-slot-task" + (i === 0 ? " is-anchor" : "") + (t.done ? " is-done" : "")}>
                                    <button className="ld-slot-check" aria-label={t.done ? "Mark as not done" : "Mark as done"} onClick={() => toggleDone(t.id)}>
                                      {t.done ? <CheckCircle2 size={i === 0 ? 15 : 13} /> : <Circle size={i === 0 ? 15 : 13} />}
                                    </button>
                                    <span className="ld-slot-body">
                                      <VisionDot color={visionById(t.visionId)?.color} size={7} />
                                      <span className="ld-slot-title">{t.title}</span>
                                    </span>
                                    <button className="ld-slot-x" aria-label="Remove from this slot" onClick={() => unschedule(t.id)}><X size={11} /></button>
                                  </div>
                                ))}
                                {!full && (
                                  <button className="ld-slot-more" aria-label={`Add another task to ${p.label} on ${d.dow}`} onClick={() => setSlotPicker({ date: d.iso, period: p.id })}>
                                    <Plus size={11} /> add
                                  </button>
                                )}
                              </div>
                            ) : (
                              <button className="ld-slot-add" aria-label={`Plan ${p.label} on ${d.dow}`} onClick={() => setSlotPicker({ date: d.iso, period: p.id })}>
                                <Plus size={14} />
                              </button>
                            )}

                            {slotPicker && slotPicker.date === d.iso && slotPicker.period === p.id && (
                              <div className="ld-pop ld-slot-pop" onClick={(e) => e.stopPropagation()}>
                                <div className="ld-pop-h">{p.label} · {d.dow} {d.num}</div>
                                {schedulable.length === 0 ? (
                                  <div className="ld-pop-empty">No unscheduled tasks. Add one from the board.</div>
                                ) : (
                                  <div className="ld-pop-scroll">
                                    {schedulable.map((s) => (
                                      <button key={s.id} className="ld-pop-i" onClick={() => scheduleTask(s.id, d.iso, p.id)}>
                                        <VisionDot color={visionById(s.visionId)?.color} />
                                        <span className="ld-pop-i-t">{s.title}</span>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              <p className="ld-week-note">Times are a guide, not a deadline — a slot is a win the moment its tasks are done, whatever the clock says. One task per slot works best (up to three if things cluster), and empty slots are perfectly fine.</p>
            </section>
          )}

          {view === "archive" && (
            <section className="ld-archive">
              <div className="ld-arch-head">
                <h2 className="ld-arch-title">Progress by vision</h2>
                <span className="ld-arch-sub">{archivedCount} task{archivedCount === 1 ? "" : "s"} completed</span>
              </div>

              <div className="ld-progress">
                {visionStats.map((s) => (
                  <button
                    key={s.id || "none"}
                    className={"ld-prog" + (s.id ? "" : " is-static") + (s.id && activeVision === s.id ? " on" : "")}
                    onClick={() => s.id && setActiveVision(activeVision === s.id ? null : s.id)}
                  >
                    <span className="ld-prog-top">
                      <span className="ld-prog-name"><VisionDot color={s.color} /> {s.name}</span>
                      <span className="ld-prog-n">{s.count}</span>
                    </span>
                    <span className="ld-prog-track">
                      <span className="ld-prog-fill" style={{ width: `${(s.count / maxCount) * 100}%`, background: s.color }} />
                    </span>
                  </button>
                ))}
              </div>

              <div className="ld-arch-head"><h2 className="ld-arch-title">Recently done</h2></div>

              {visibleArchived.length === 0 ? (
                <div className="ld-arch-empty">
                  <Archive size={22} />
                  <p>Nothing archived yet. Tick a task off on the board and it lands here, filed under its vision.</p>
                </div>
              ) : (
                archDays.map((day) => (
                  <div key={day.key} className="ld-arch-day">
                    <div className="ld-arch-daylabel">{day.label}</div>
                    {day.items.map((t) => (
                      <div key={t.id} className="ld-arow">
                        <CheckCircle2 size={16} className="ld-arow-check" />
                        <VisionDot color={visionById(t.visionId)?.color} />
                        <span className="ld-arow-title">{t.title}</span>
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

      {(openMenu || slotPicker) && <div className="ld-backdrop" onClick={() => { setOpenMenu(null); setSlotPicker(null); }} />}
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
  -webkit-font-smoothing:antialiased; line-height:1.4;
}
.beacon *{box-sizing:border-box;}
.beacon button{font-family:inherit; cursor:pointer; border:none; background:none; color:inherit;}
.beacon input{font-family:inherit;}
.beacon :focus-visible{outline:2px solid var(--accent); outline-offset:2px; border-radius:6px;}

.ld-shell{display:flex; height:100vh; overflow:hidden; background:var(--bg);}

/* rail */
.ld-rail{width:308px; flex:none; overflow:auto; padding:18px 16px; border-right:1px solid var(--line);
  background:var(--panel); display:flex; flex-direction:column; gap:18px;}
.ld-brand{display:flex; gap:11px; align-items:center;}
.ld-mark{display:grid; place-items:center; width:34px; height:34px; border-radius:10px;
  background:var(--ink); color:#fff;}
.ld-wordmark{font-weight:800; letter-spacing:-.02em; font-size:18px;}
.ld-tag{font-size:11.5px; color:var(--ink-faint); margin-top:1px;}

.ld-capture{display:flex; flex-direction:column; gap:9px;}
.ld-capture-row{display:flex; gap:7px;}
.ld-capture-in{flex:1; min-width:0; padding:9px 11px; border:1px solid var(--line-2); border-radius:10px;
  font-size:13.5px; background:var(--panel-2);}
.ld-capture-in::placeholder{color:var(--ink-faint);}
.ld-add{flex:none; width:36px; border-radius:10px; background:var(--ink); color:#fff; display:grid; place-items:center;}
.ld-add:hover{background:#000;}
.ld-capture-vis{display:flex; flex-wrap:wrap; gap:5px;}
.ld-chip{display:inline-flex; align-items:center; gap:5px; padding:4px 8px; font-size:11px;
  border:1px solid var(--line-2); border-radius:999px; color:var(--ink-soft); background:var(--panel);}
.ld-chip.on{border-color:var(--ink); color:var(--ink); background:var(--panel-2);}

.ld-section{display:flex; flex-direction:column; gap:5px;}
.ld-sec-head{display:flex; justify-content:space-between; align-items:center; margin-bottom:3px;}
.ld-sec-head span{display:inline-flex; align-items:center; gap:6px; font-family:var(--mono);
  font-size:10.5px; letter-spacing:.13em; color:var(--ink-faint);}
.ld-mini{width:22px; height:22px; border-radius:7px; display:grid; place-items:center;
  color:var(--ink-soft); border:1px solid var(--line-2);}
.ld-mini:hover{background:var(--panel-2);}

.ld-vrow{display:flex; justify-content:space-between; align-items:center; width:100%;
  padding:7px 9px; border-radius:9px; font-size:13px; color:var(--ink-soft);}
.ld-vrow:hover{background:var(--panel-2);}
.ld-vrow.on{background:var(--panel-2); color:var(--ink); font-weight:500;}
.ld-vrow-l{display:inline-flex; align-items:center; gap:9px; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
.ld-vrow-x{display:none; color:var(--ink-faint); padding:2px; border-radius:5px;}
.ld-vrow:hover .ld-vrow-x{display:inline-flex;}
.ld-vrow-x:hover{color:var(--q1); background:var(--q1-tint);}

.ld-inbox{flex:1; min-height:120px; border-radius:11px; padding:10px; border:1px dashed var(--line-2);
  background:var(--panel-2);}

.ld-dot{display:inline-block; border-radius:999px; flex:none;}
.ld-dot-empty{border:1.5px solid var(--ink-faint); background:transparent;}

/* main + beacon */
.ld-main{flex:1; min-width:0; display:flex; flex-direction:column; overflow:hidden; padding:16px 16px 16px 0;}
.ld-beacon{display:flex; justify-content:space-between; align-items:center; gap:14px;
  background:var(--panel); border:1px solid var(--line); border-radius:var(--radius);
  padding:12px 16px; margin-bottom:14px; box-shadow:0 1px 2px rgba(20,30,50,.04);}
.ld-beacon-l{display:flex; align-items:center; gap:13px; min-width:0;}
.ld-beacon-tag{display:inline-flex; align-items:center; gap:6px; font-family:var(--mono);
  font-size:11px; letter-spacing:.14em; color:#fff; background:var(--ink);
  padding:5px 9px; border-radius:7px; flex:none;}
.ld-beacon-task{display:inline-flex; align-items:center; gap:9px; font-weight:700; font-size:17px;
  letter-spacing:-.01em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
.ld-beacon-empty{color:var(--ink-faint); font-size:14px;}
.ld-beacon-cap{font-family:var(--mono); font-size:10.5px; letter-spacing:.1em; color:var(--ink-faint); white-space:nowrap;}
.ld-filter{display:inline-flex; align-items:center; gap:7px; font-size:12px; color:var(--ink);
  padding:5px 10px; border-radius:999px; background:var(--panel-2); border:1px solid var(--line-2); white-space:nowrap;}
.ld-filter:hover{border-color:var(--ink);}

/* board */
.ld-board{flex:1; display:grid; grid-template-columns:1fr 1fr; grid-template-rows:1fr 1fr;
  gap:14px; overflow:hidden;}
.ld-quad{display:flex; flex-direction:column; overflow:hidden; border-radius:var(--radius);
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
.ld-quad-body{flex:1; overflow:auto; display:flex; flex-direction:column; gap:7px; padding-bottom:8px;}

/* card */
.ld-card{position:relative; display:flex; align-items:center; gap:9px;
  background:var(--panel); border:1px solid var(--line); border-radius:10px;
  padding:8px 9px; transition:box-shadow .15s, border-color .15s;}
.ld-card:hover{box-shadow:0 3px 12px rgba(20,30,50,.09); border-color:var(--line-2);}
.ld-card.is-dragging{opacity:.5; border-color:var(--accent); box-shadow:0 10px 26px rgba(20,30,50,.16);}
.ld-card.is-done .ld-title{text-decoration:line-through; color:var(--ink-faint);}
.ld-card.is-done .ld-check{color:var(--q2);}
.ld-check{flex:none; color:var(--ink-faint); display:grid; place-items:center; padding:1px;}
.ld-check:hover{color:var(--accent);}
.ld-prio{flex:none; font-family:var(--mono); font-size:11px; font-weight:600;
  width:20px; height:20px; display:grid; place-items:center; border-radius:6px; border:1.5px solid;}
.ld-card-main{flex:1; min-width:0; display:flex; align-items:center; gap:8px;}
.ld-vis{flex:none; display:grid; place-items:center; padding:2px;}
.ld-title{flex:1; min-width:0; font-size:13.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
.ld-edit{flex:1; min-width:0; font-size:13.5px; padding:3px 6px; border:1px solid var(--accent); border-radius:6px;}
.ld-card-tools{flex:none; display:flex; align-items:center; gap:1px; color:var(--ink-faint); opacity:.45; transition:opacity .15s;}
.ld-card:hover .ld-card-tools{opacity:1;}
.ld-card-tools button{width:24px; height:24px; border-radius:6px; display:grid; place-items:center;}
.ld-card-tools button:hover{background:var(--panel-2); color:var(--ink);}
.ld-reorder{display:flex; flex-direction:column;}
.ld-reorder button{height:13px; width:22px;}
.ld-del:hover{color:var(--q1) !important; background:var(--q1-tint) !important;}

/* popover */
.ld-pop{position:absolute; top:calc(100% + 4px); right:6px; z-index:60; min-width:160px;
  background:var(--panel); border:1px solid var(--line-2); border-radius:11px; padding:5px;
  box-shadow:0 10px 30px rgba(20,30,50,.18);}
.ld-pop-h{font-family:var(--mono); font-size:9.5px; letter-spacing:.12em; color:var(--ink-faint); padding:5px 8px 6px;}
.ld-pop-i{display:flex; align-items:center; gap:9px; width:100%; text-align:left;
  padding:7px 8px; border-radius:7px; font-size:13px; color:var(--ink);}
.ld-pop-i:hover{background:var(--panel-2);}

.ld-empty{font-size:12.5px; color:var(--ink-faint); padding:10px 4px; text-align:center;}
.ld-backdrop{position:fixed; inset:0; z-index:50;}

/* mobile */
@media (max-width:880px){
  .ld-shell{flex-direction:column; height:auto; min-height:100vh; overflow:auto;}
  .ld-rail{width:auto; border-right:none; border-bottom:1px solid var(--line);}
  .ld-main{padding:14px;}
  .ld-board{grid-template-columns:1fr; grid-template-rows:none;}
  .ld-quad{min-height:200px;}
  .ld-quad-body{overflow:visible;}
  .ld-card-tools{opacity:1;}
  .ld-inbox{min-height:90px;}
}
.ld-due-field{display:flex; align-items:center; gap:7px; font-size:11px; color:var(--ink-faint);
  font-family:var(--mono); letter-spacing:.08em; padding:0 2px;}
.ld-due-field > span{text-transform:uppercase;}
.ld-date-in{border:1px solid var(--line-2); border-radius:8px; padding:6px 8px; font-size:12.5px;
  background:var(--panel); color:var(--ink); font-family:var(--sans);}
.ld-due-clear{display:grid; place-items:center; width:20px; height:20px; border-radius:6px; color:var(--ink-faint);}
.ld-due-clear:hover{color:var(--q1); background:var(--q1-tint);}
.ld-due{display:inline-flex; align-items:center; gap:4px; flex:none; font-family:var(--mono);
  font-size:10px; letter-spacing:.03em; padding:3px 6px; border-radius:6px; white-space:nowrap; border:1px solid transparent;}
.ld-due.over{color:var(--q1); background:var(--q1-tint); border-color:#F1CDCA;}
.ld-due.today{color:var(--q1); background:var(--q1-tint); border-color:#F1CDCA;}
.ld-due.soon{color:#9A6612; background:var(--q3-tint); border-color:#EBD8AC;}
.ld-due.later{color:var(--ink-soft); background:var(--panel-2); border-color:var(--line);}
.ld-topbar{display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:14px;}
.ld-tabs{display:inline-flex; background:var(--panel); border:1px solid var(--line); border-radius:10px; padding:3px;}
.ld-tab{display:inline-flex; align-items:center; gap:7px; padding:6px 14px; border-radius:8px;
  font-size:13px; font-weight:600; color:var(--ink-soft);}
.ld-tab.on{background:var(--ink); color:#fff;}
.ld-tab-n{font-family:var(--mono); font-size:10.5px; padding:1px 6px; border-radius:999px;
  background:var(--panel-2); color:var(--ink-soft);}
.ld-tab.on .ld-tab-n{background:rgba(255,255,255,.22); color:#fff;}

.ld-archive{flex:1; overflow:auto; display:flex; flex-direction:column; gap:14px;
  background:var(--panel); border:1px solid var(--line); border-radius:var(--radius); padding:20px 22px;}
.ld-arch-head{display:flex; align-items:baseline; gap:10px;}
.ld-arch-title{font-size:14px; font-weight:800; letter-spacing:-.01em; margin:0;}
.ld-arch-sub{font-family:var(--mono); font-size:10.5px; letter-spacing:.1em; color:var(--ink-faint);}

.ld-progress{display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:10px;}
.ld-prog{text-align:left; display:flex; flex-direction:column; gap:8px; padding:11px 12px;
  border:1px solid var(--line); border-radius:11px; background:var(--panel-2);}
.ld-prog:not(.is-static):hover{border-color:var(--line-2);}
.ld-prog.on{border-color:var(--ink); background:var(--panel);}
.ld-prog.is-static{cursor:default;}
.ld-prog-top{display:flex; justify-content:space-between; align-items:center; gap:8px;}
.ld-prog-name{display:inline-flex; align-items:center; gap:8px; font-size:12.5px; color:var(--ink);
  overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
.ld-prog-n{font-family:var(--mono); font-size:14px; font-weight:600; color:var(--ink);}
.ld-prog-track{height:6px; border-radius:999px; background:var(--line); overflow:hidden;}
.ld-prog-fill{display:block; height:100%; border-radius:999px; min-width:2px;}

.ld-arch-day{display:flex; flex-direction:column; gap:6px;}
.ld-arch-daylabel{font-family:var(--mono); font-size:10px; letter-spacing:.13em; color:var(--ink-faint); text-transform:uppercase;}
.ld-arow{display:flex; align-items:center; gap:10px; padding:8px 10px; border-radius:9px;
  border:1px solid var(--line); background:var(--panel);}
.ld-arow-check{color:var(--q2); flex:none;}
.ld-arow-title{flex:1; min-width:0; font-size:13.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
.ld-arow-btn{flex:none; width:26px; height:26px; border-radius:7px; display:grid; place-items:center; color:var(--ink-faint);}
.ld-arow-btn:hover{background:var(--panel-2); color:var(--ink);}
.ld-arow-btn.ld-del:hover{color:var(--q1); background:var(--q1-tint);}

.ld-arch-empty{flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center;
  gap:10px; color:var(--ink-faint); text-align:center; padding:30px;}
.ld-arch-empty p{max-width:280px; font-size:13px; margin:0;}
.ld-loading{height:100vh; display:flex; flex-direction:column; align-items:center; justify-content:center;
  gap:14px; background:var(--bg); color:var(--ink-faint); font-size:13px;}

.ld-railfoot{display:flex; align-items:center; justify-content:space-between; gap:8px;
  padding-top:12px; border-top:1px solid var(--line);}
.ld-saved{display:inline-flex; align-items:center; gap:7px; font-size:11px; color:var(--ink-faint);}
.ld-saved-dot{width:7px; height:7px; border-radius:999px; background:var(--q2);}
.ld-reset{display:inline-flex; align-items:center; gap:5px; font-size:11.5px; color:var(--ink-faint);
  padding:5px 8px; border-radius:7px;}
.ld-reset:hover{color:var(--q1); background:var(--q1-tint);}
.ld-reset-confirm{display:inline-flex; align-items:center; gap:6px; font-size:11.5px; color:var(--ink-soft);}
.ld-reset-yes,.ld-reset-no{font-size:11.5px; padding:4px 9px; border-radius:7px;}
.ld-reset-yes{color:#fff; background:var(--q1);}
.ld-reset-no{color:var(--ink-soft); background:var(--panel-2); border:1px solid var(--line-2);}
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
/* week planner */
.ld-week{flex:1; min-height:0; display:flex; flex-direction:column; gap:12px;
  background:var(--panel); border:1px solid var(--line); border-radius:var(--radius); padding:16px 18px;}
.ld-week-bar{display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;}
.ld-week-nav{display:flex; align-items:center; gap:6px;}
.ld-wk-btn{width:28px; height:28px; border-radius:8px; display:grid; place-items:center;
  color:var(--ink-soft); border:1px solid var(--line-2);}
.ld-wk-btn:hover{background:var(--panel-2); color:var(--ink);}
.ld-week-label{font-weight:700; font-size:14.5px; letter-spacing:-.01em; min-width:112px; text-align:center;}
.ld-wk-today{font-size:11.5px; color:var(--ink-soft); padding:5px 10px; border-radius:7px;
  border:1px solid var(--line-2); margin-left:4px;}
.ld-wk-today:hover{border-color:var(--ink); color:var(--ink);}
.ld-week-right{display:flex; align-items:center; gap:10px;}
.ld-week-score{font-family:var(--mono); font-size:11px; letter-spacing:.06em; color:var(--ink-soft);
  background:var(--panel-2); border:1px solid var(--line); padding:5px 10px; border-radius:999px;}
.ld-wk-toggle{font-size:11.5px; color:var(--ink-faint); padding:5px 10px; border-radius:7px; border:1px solid var(--line-2);}
.ld-wk-toggle:hover{color:var(--ink); border-color:var(--ink);}
.ld-wk-toggle.on{color:var(--accent); border-color:var(--accent);}

.ld-grid-wrap{flex:1; min-height:0; overflow:auto;}
.ld-grid{display:grid; grid-template-columns:76px repeat(7, minmax(126px, 1fr)); gap:6px; min-width:820px;}
.ld-gcell{border-radius:9px;}
.ld-gcorner{background:transparent;}
.ld-ghead{display:flex; flex-direction:column; align-items:center; justify-content:center; gap:1px; padding:7px 0;
  background:var(--panel-2); border:1px solid var(--line);}
.ld-ghead-dow{font-family:var(--mono); font-size:10px; letter-spacing:.12em; text-transform:uppercase; color:var(--ink-faint);}
.ld-ghead-num{font-size:15px; font-weight:700; letter-spacing:-.01em;}
.ld-ghead.is-today{background:var(--ink); border-color:var(--ink);}
.ld-ghead.is-today .ld-ghead-dow{color:rgba(255,255,255,.72);}
.ld-ghead.is-today .ld-ghead-num{color:#fff;}
.ld-grow-label{display:flex; align-items:center; justify-content:flex-end; padding-right:9px;
  font-family:var(--mono); font-size:10px; letter-spacing:.1em; text-transform:uppercase; color:var(--ink-faint);}
.ld-slot{position:relative; border:1px dashed var(--line-2); background:var(--panel-2);
  display:flex; align-items:stretch; padding:5px; transition:border-color .15s, background .15s;}
.ld-slot.is-today{background:#F0F4F8;}
.ld-slot.has-task{border-style:solid; border-color:var(--line); background:var(--panel);}
.ld-slot.is-done{background:var(--q2-tint); border-color:#CFE7E1;}
.ld-slot.is-over{border-color:var(--accent); border-style:solid; background:var(--q2-tint);}
.ld-slot.is-dim{opacity:.3;}
.ld-slot-add{width:100%; display:grid; place-items:center; border-radius:7px; color:var(--line-2);}
.ld-slot:hover .ld-slot-add{color:var(--ink-faint); background:rgba(255,255,255,.6);}
.ld-slot-task{display:flex; align-items:flex-start; gap:5px; width:100%; min-width:0;}
.ld-slot-check{flex:none; color:var(--ink-faint); padding:1px;}
.ld-slot-check:hover{color:var(--accent);}
.ld-slot.is-done .ld-slot-check{color:var(--q2);}
.ld-slot-body{flex:1; min-width:0; display:flex; align-items:flex-start; gap:5px; padding-top:2px;}
.ld-slot-title{font-size:12px; line-height:1.32; overflow:hidden; display:-webkit-box;
  -webkit-line-clamp:3; -webkit-box-orient:vertical;}
.ld-slot.is-done .ld-slot-title{text-decoration:line-through; color:var(--ink-faint);}
.ld-slot-x{flex:none; color:var(--ink-faint); opacity:0; padding:1px; border-radius:5px; transition:opacity .15s;}
.ld-slot:hover .ld-slot-x{opacity:1;}
.ld-slot-x:hover{color:var(--q1); background:var(--q1-tint);}
.ld-slot-pop{left:0; right:auto; min-width:210px;}
.ld-pop-scroll{max-height:220px; overflow:auto;}
.ld-pop-i-t{overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
.ld-pop-empty{font-size:12px; color:var(--ink-faint); padding:6px 8px 8px; max-width:190px; line-height:1.4;}
.ld-pop-sep{height:1px; background:var(--line); margin:5px 4px;}
.ld-slotchip{display:inline-flex; align-items:center; gap:4px; flex:none; font-family:var(--mono);
  font-size:9.5px; letter-spacing:.03em; padding:3px 6px; border-radius:6px; white-space:nowrap;
  color:var(--ink-soft); background:var(--panel-2); border:1px solid var(--line);}
.ld-week-note{font-size:11.5px; color:var(--ink-faint); margin:0; line-height:1.5;}

@media (max-width:880px){
  .ld-week{padding:12px;}
  .ld-grid{min-width:700px; grid-template-columns:60px repeat(7, minmax(92px, 1fr));}
}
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

/* multiple tasks in a slot */
.ld-slot-stack{display:flex; flex-direction:column; gap:3px; width:100%; min-width:0;}
.ld-slot-task{display:flex; align-items:flex-start; gap:4px; width:100%; min-width:0;}
.ld-slot-task:not(.is-anchor) .ld-slot-title{font-size:11px; color:var(--ink-soft);}
.ld-slot-task:not(.is-anchor){padding-left:2px;}
.ld-slot-task.is-done .ld-slot-check{color:var(--q2);}
.ld-slot-task.is-done .ld-slot-title{text-decoration:line-through; color:var(--ink-faint);}
.ld-slot-more{display:inline-flex; align-items:center; gap:3px; align-self:flex-start;
  font-family:var(--mono); font-size:9px; letter-spacing:.08em; text-transform:uppercase;
  color:var(--line-2); padding:2px 4px; border-radius:5px;}
.ld-slot:hover .ld-slot-more{color:var(--ink-faint);}
.ld-slot-more:hover{background:rgba(255,255,255,.8); color:var(--accent) !important;}
.ld-slot.is-part{border-color:#CFE7E1; background:linear-gradient(180deg,var(--q2-tint) 0 3px,var(--panel) 3px);}
/* time ranges + live slot */
.ld-grow-label{flex-direction:column; align-items:flex-end; justify-content:center; gap:1px;}
.ld-grow-name{font-family:var(--mono); font-size:10px; letter-spacing:.1em; text-transform:uppercase; color:var(--ink-faint);}
.ld-grow-time{font-family:var(--mono); font-size:9px; letter-spacing:.04em; color:var(--line-2);}
.ld-grow-label.is-live .ld-grow-name{color:var(--accent);}
.ld-grow-label.is-live .ld-grow-time{color:var(--accent); opacity:.75;}
.ld-slot.is-live{border-color:var(--accent); border-style:solid; box-shadow:0 0 0 1px var(--accent) inset;}
.ld-now-badge{position:absolute; top:-7px; left:7px; z-index:2; font-family:var(--mono); font-size:8px;
  letter-spacing:.14em; color:#fff; background:var(--accent); padding:2px 5px; border-radius:4px;}

.ld-livebar{display:flex; align-items:center; gap:10px; flex-wrap:wrap; padding:9px 13px;
  border:1px solid #CFE7E1; background:var(--q2-tint); border-radius:11px;}
.ld-live-tag{display:inline-flex; align-items:center; gap:5px; flex:none; font-family:var(--mono);
  font-size:9.5px; letter-spacing:.14em; color:#fff; background:var(--q2); padding:4px 8px; border-radius:6px;}
.ld-live-period{font-size:12.5px; font-weight:700; letter-spacing:-.01em; flex:none;}
.ld-live-tasks{display:flex; flex-wrap:wrap; gap:6px; min-width:0;}
.ld-live-task{display:inline-flex; align-items:center; gap:6px; font-size:12.5px; color:var(--ink);
  background:var(--panel); border:1px solid #CFE7E1; padding:4px 10px; border-radius:999px;}
.ld-live-task:hover{border-color:var(--q2);}
.ld-live-task.is-done{color:var(--ink-faint); text-decoration:line-through;}
.ld-live-empty{font-size:12px; color:var(--ink-soft);}
@media (prefers-reduced-motion:reduce){
  .beacon *{transition:none !important; animation:none !important;}
}
`;
