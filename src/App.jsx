import { useEffect, useRef, useState } from "react";
import { BookOpen, Headphones, PenLine, Mic, Settings, ArrowRight } from "lucide-react";
import ReadingLab from "./labs/ReadingLab.jsx";
import ListeningLab from "./labs/ListeningLab.jsx";
import WritingLab from "./labs/WritingLab.jsx";
import SpeakingLab from "./labs/SpeakingLab.jsx";
import { getApiKey, setApiKey } from "./grading.js";
import {
  loadFromStorage, roundToHalf, fmtBand, BandPill, StatReadout, PrimaryButton,
  confirmLeave, hasUnsavedWork, openSettings, useApiKey,
} from "./shared.jsx";

const MODULES = [
  { id: "listening", name: "Listening", icon: Headphones, Lab: ListeningLab, storageKey: "listening-lab-test-attempts", bandOf: (a) => a.band,
    blurb: "30 tests, 4 sections each. Audio plays once, like the real exam. Marked instantly." },
  { id: "reading", name: "Reading", icon: BookOpen, Lab: ReadingLab, storageKey: "reading-lab-test-attempts", bandOf: (a) => a.band,
    blurb: "30 tests, 3 passages and 40 questions each, in 60 minutes. Marked instantly." },
  { id: "writing", name: "Writing", icon: PenLine, Lab: WritingLab, storageKey: "writing-lab-test-attempts", bandOf: (a) => a.overallWritingBand,
    blurb: "30 tests, Task 1 and Task 2. Scored by AI on the four writing criteria." },
  { id: "speaking", name: "Speaking", icon: Mic, Lab: SpeakingLab, storageKey: "speaking-lab-test-attempts", bandOf: (a) => a.band,
    blurb: "30 tests, all three parts, with a spoken examiner. Scored by AI from your transcript." },
];

const routeFromHash = () => {
  const id = window.location.hash.replace(/^#\/?/, "");
  return MODULES.some((m) => m.id === id) ? id : "home";
};
const hashFor = (route) => (route === "home" ? "#/" : `#/${route}`);

function useRoute() {
  const [route, setRoute] = useState(routeFromHash);
  const routeRef = useRef(route);
  routeRef.current = route;

  useEffect(() => {
    function onHashChange() {
      const next = routeFromHash();
      if (next === routeRef.current) return;
      if (!confirmLeave()) {
        window.history.pushState(null, "", hashFor(routeRef.current));
        return;
      }
      setRoute(next);
      window.scrollTo(0, 0);
    }
    function onBeforeUnload(e) {
      if (hasUnsavedWork()) e.preventDefault();
    }
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, []);
  return route;
}

function TopBar({ route }) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-1 px-2 sm:gap-2 sm:px-6">
        <a href="#/" aria-current={route === "home" ? "page" : undefined} className="font-display rounded-lg px-1.5 py-1 text-sm font-bold text-white sm:text-base">
          IELTS<span className="hidden sm:inline"> Practice</span>
        </a>
        <nav aria-label="Modules" className="flex items-center sm:gap-1">
          {MODULES.map((m) => (
            <a
              key={m.id}
              href={hashFor(m.id)}
              aria-current={route === m.id ? "page" : undefined}
              className={`font-body inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition sm:px-3 sm:text-sm ${
                route === m.id ? "bg-slate-800 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <m.icon className="hidden h-3.5 w-3.5 md:block" /> {m.name}
            </a>
          ))}
        </nav>
        <button onClick={openSettings} aria-label="Settings" title="Settings" className="rounded-lg p-2 text-slate-400 transition hover:text-white">
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}

function SettingsDialog() {
  const saved = useApiKey();
  const [draft, setDraft] = useState(getApiKey());
  const close = () => document.getElementById("settings-dialog").close();
  return (
    <dialog
      id="settings-dialog"
      aria-labelledby="settings-title"
      onClose={() => setDraft(getApiKey())}
      className="w-[calc(100%-2rem)] max-w-md rounded-xl border border-slate-700 bg-slate-900 p-6 text-slate-300 backdrop:bg-black/70"
    >
      <form onSubmit={(e) => { e.preventDefault(); setApiKey(draft); close(); }}>
        <h2 id="settings-title" className="font-display text-lg font-bold text-white">AI scoring</h2>
        <p className="font-body mt-2 text-sm text-slate-400">
          Writing and Speaking are scored by Claude, using your own API key from{" "}
          <a href="https://platform.claude.com/" target="_blank" rel="noreferrer" className="text-emerald-400 underline">platform.claude.com</a>.
          Anthropic charges your account a small amount for each score.
        </p>
        <label htmlFor="api-key" className="font-body mt-4 block text-sm font-medium text-slate-200">Claude API key</label>
        <input
          id="api-key"
          type="password"
          autoComplete="off"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="sk-ant-..."
          className="font-data mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm text-slate-200 placeholder-slate-600 focus:border-emerald-500 focus:outline-none"
        />
        <p className="font-body mt-2 text-xs text-slate-500">
          The key is saved in this browser and sent only to Anthropic. Don't add it on a shared computer.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <PrimaryButton disabled={!draft.trim()}>Save key</PrimaryButton>
          <button type="button" onClick={close} className="font-body rounded-lg px-4 py-2 text-sm text-slate-400 hover:text-white">Cancel</button>
          {saved ? (
            <button type="button" onClick={() => { setApiKey(""); close(); }} className="font-body ml-auto rounded-lg px-2 py-2 text-sm text-red-400 hover:text-red-300">Remove key</button>
          ) : null}
        </div>
      </form>
    </dialog>
  );
}

function HomeScreen() {
  const [attempts, setAttempts] = useState(null);
  useEffect(() => {
    Promise.all(MODULES.map((m) => loadFromStorage(m.storageKey))).then(setAttempts);
  }, []);
  if (!attempts) return null;

  const stats = MODULES.map((m, i) => ({
    done: new Set(attempts[i].map((a) => a.testId)).size,
    latest: attempts[i].length ? m.bandOf(attempts[i][0]) : null,
  }));
  const totalDone = stats.reduce((s, x) => s + x.done, 0);
  const scored = stats.filter((s) => s.latest !== null);
  const overall = scored.length === MODULES.length ? fmtBand(roundToHalf(scored.reduce((s, x) => s + x.latest, 0) / MODULES.length)) : "—";

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">IELTS Academic practice</h1>
      <p className="font-body mt-3 max-w-2xl text-slate-400">
        120 full mock tests across all four papers. Pick a paper to start, or carry on where you left off.
      </p>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:max-w-md">
        <StatReadout label="Tests completed" value={`${totalDone}/120`} />
        <StatReadout
          label="Overall band"
          value={overall}
          sub={overall === "—" ? "Finish one test in each paper" : "Average of your latest four"}
        />
      </div>
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {MODULES.map((m, i) => (
          <a key={m.id} href={hashFor(m.id)} className="group rounded-xl border border-slate-800 bg-slate-900/60 p-6 transition hover:border-emerald-500/50">
            <div className="flex items-center justify-between">
              <h2 className="font-display flex items-center gap-2.5 text-xl font-bold text-white">
                <m.icon className="h-5 w-5 text-emerald-400" /> {m.name}
              </h2>
              {stats[i].latest !== null ? <BandPill band={stats[i].latest} /> : null}
            </div>
            <p className="font-body mt-2 text-sm text-slate-400">{m.blurb}</p>
            <div className="mt-5 flex items-center justify-between">
              <span className="font-data text-xs text-slate-500">{stats[i].done}/30 completed</span>
              <span className="font-body inline-flex items-center gap-1 text-sm font-semibold text-emerald-400">
                Open <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </span>
            </div>
          </a>
        ))}
      </div>
      <p className="font-body mt-10 text-xs text-slate-500">
        Independent practice material. Not affiliated with IELTS, the British Council, IDP, or Cambridge Assessment. Your progress is saved in this browser only.
      </p>
    </main>
  );
}

export default function App() {
  const route = useRoute();
  const active = MODULES.find((m) => m.id === route);
  useEffect(() => {
    document.title = active ? `${active.name} · IELTS Practice` : "IELTS Academic Practice";
  }, [active]);
  return (
    <div className="min-h-screen bg-slate-950">
      <TopBar route={route} />
      {active ? <active.Lab key={active.id} /> : <HomeScreen />}
      <SettingsDialog />
    </div>
  );
}
