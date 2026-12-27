import { useEffect, useSyncExternalStore } from "react";
import { Check, X, Layers, Sparkles, KeyRound, History as HistoryIcon } from "lucide-react";
import { getApiKey, subscribeApiKey } from "./grading.js";

/* ============================================================
   HELPERS
   ============================================================ */
export function normalize(str) {
  return (str || "")
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:'"]/g, "")
    .replace(/\s+/g, " ");
}

export function answerMatches(userAnswer, acceptableAnswers) {
  const u = normalize(userAnswer);
  if (!u) return false;
  return acceptableAnswers.some((a) => normalize(a) === u);
}

export function roundToHalf(n) {
  return Math.round(n * 2) / 2;
}

export function fmtBand(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "—";
  return Number(n).toFixed(1);
}

export function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function wordCount(text) {
  const t = (text || "").trim();
  if (!t) return 0;
  return t.split(/\s+/).filter(Boolean).length;
}

/* ============================================================
   STORAGE — attempts live in this browser's localStorage, under
   the same keys the four separate labs used.
   ============================================================ */
export async function loadFromStorage(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key));
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}
export async function saveToStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    return false;
  }
}

/* ============================================================
   UNSAVED WORK — a test in progress registers itself here so the
   app can ask before navigating away from it.
   ============================================================ */
let unsavedCount = 0;
export function useUnsavedWork() {
  useEffect(() => {
    unsavedCount += 1;
    return () => { unsavedCount -= 1; };
  }, []);
}
export const hasUnsavedWork = () => unsavedCount > 0;
export const confirmLeave = () =>
  !hasUnsavedWork() || window.confirm("Leave this test? Your answers so far will be lost.");

/* ============================================================
   UI PRIMITIVES
   ============================================================ */
export function TypeBadge({ children, tone = "default" }) {
  const tones = {
    default: "bg-slate-800 text-slate-300 border-slate-700",
    accent: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
    task1: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
    task2: "bg-amber-500/10 text-amber-400 border-amber-500/30",
    amber: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  };
  return (
    <span className={`font-data inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs tracking-wide ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function StatReadout({ label, value, sub }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
      <div className="font-data text-2xl font-bold text-emerald-400">{value}</div>
      <div className="font-body mt-0.5 text-xs uppercase tracking-wider text-slate-500">{label}</div>
      {sub ? <div className="font-body mt-1 text-xs text-slate-600">{sub}</div> : null}
    </div>
  );
}

export function BandPill({ band }) {
  const n = Number(band);
  let tone = "bg-slate-800 text-slate-300 border-slate-700";
  if (n >= 7) tone = "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
  else if (n >= 5.5) tone = "bg-amber-500/15 text-amber-400 border-amber-500/30";
  else if (n > 0) tone = "bg-red-500/15 text-red-400 border-red-500/30";
  return <span className={`font-data inline-flex items-center rounded-md border px-2 py-0.5 text-sm font-bold ${tone}`}>{fmtBand(n)}</span>;
}

export function PrimaryButton({ children, onClick, disabled, icon: Icon, className = "" }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`font-body inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400 ${className}`}
    >
      {children}
      {Icon ? <Icon className="h-4 w-4" /> : null}
    </button>
  );
}

export function GhostButton({ children, onClick, icon: Icon, disabled, className = "" }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`font-body inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-300 transition hover:border-slate-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
    </button>
  );
}

export function questionRange(questions) {
  const nums = questions.map((q) => q.number);
  const min = Math.min(...nums), max = Math.max(...nums);
  return min === max ? `${min}` : `${min}\u2013${max}`;
}

export function QuestionsHeader({ group }) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <div className="font-data rounded bg-slate-800 px-2 py-0.5 text-xs font-bold tracking-wide text-emerald-400">
        Questions {questionRange(group.questions)}
      </div>
    </div>
  );
}

export function QuestionRow({ number, children, review, isCorrect }) {
  return (
    <div className="flex items-start gap-3 py-2">
      <div
        className={`font-data mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded text-xs font-bold ${
          review ? (isCorrect ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400") : "bg-slate-800 text-slate-400"
        }`}
      >
        {review ? (isCorrect ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />) : number}
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function TextAnswer({ value, onChange, review, correct, isCorrect, disabled, placeholder }) {
  return (
    <div>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder={placeholder}
        className={`font-data w-full max-w-xs rounded-lg border bg-slate-900 px-3 py-1.5 text-sm text-slate-100 outline-none focus:border-emerald-500/50 ${
          review ? (isCorrect ? "border-emerald-500/60" : "border-red-500/60") : "border-slate-700"
        }`}
      />
      {review && !isCorrect ? <div className="font-body mt-1 text-xs text-emerald-400">Correct: {correct}</div> : null}
    </div>
  );
}

/* ============================================================
   LAB SUB-NAVIGATION
   ============================================================ */
export function LabTabs({ name, practiceId, practiceScreens = [], screen, setScreen }) {
  const tabs = [
    { id: "tests", label: "Full Tests", icon: Layers },
    { id: practiceId, label: "Quick Practice", icon: Sparkles },
    { id: "history", label: "Progress", icon: HistoryIcon },
  ];
  const activeId = screen === "history" ? "history" : screen === practiceId || practiceScreens.includes(screen) ? practiceId : "tests";
  return (
    <nav aria-label={`${name} sections`} className="border-b border-slate-800">
      <div className="mx-auto flex max-w-6xl gap-1 px-2 sm:px-4">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => { if (confirmLeave()) setScreen(t.id); }}
            aria-current={activeId === t.id ? "page" : undefined}
            className={`font-body inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-3 text-xs font-semibold transition sm:text-sm ${
              activeId === t.id ? "border-emerald-400 text-white" : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <t.icon className="h-3.5 w-3.5" /> {t.label}
          </button>
        ))}
      </div>
    </nav>
  );
}

/* ============================================================
   AI SCORING NOTICE — shown in Writing and Speaking until a key
   has been added, so nobody finds out after writing an essay.
   ============================================================ */
export const useApiKey = () => useSyncExternalStore(subscribeApiKey, getApiKey);
export const openSettings = () => document.getElementById("settings-dialog").showModal();

export function AiScoringNotice() {
  if (useApiKey()) return null;
  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3">
        <p className="font-body text-sm text-amber-200">You can practise now, but AI scoring needs a Claude API key.</p>
        <GhostButton onClick={openSettings} icon={KeyRound}>Add API key</GhostButton>
      </div>
    </div>
  );
}
