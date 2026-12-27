import { useState, useEffect, useMemo, useRef } from "react";
import {
  Clock, FileText, CheckCircle2, Circle, ChevronRight, ChevronLeft, ArrowRight, TrendingUp, Target, Check, AlertTriangle, Sliders, Type, Link2, Loader2, History as HistoryIcon, RefreshCw, Send, Layers, Map as MapIconLucide, Grid as GridIconLucide, PieChart as PieIconLucide,
} from "lucide-react";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import data from "../../ielts-writing.json";
import { gradeWithClaude } from "../grading.js";
import {
  fmtBand, formatTime, roundToHalf, wordCount, loadFromStorage, saveToStorage, TypeBadge, StatReadout, BandPill, PrimaryButton, GhostButton, LabTabs, useUnsavedWork, AiScoringNotice,
} from "../shared.jsx";

const TASK1_TYPE_META = {
  line: { label: "Line Graph", icon: TrendingUp },
  bar: { label: "Bar Chart", icon: Layers },
  pie: { label: "Pie Chart", icon: PieIconLucide },
  table: { label: "Table", icon: GridIconLucide },
  process: { label: "Process", icon: RefreshCw },
  map: { label: "Map", icon: MapIconLucide },
};
const TASK2_TYPE_META = {
  opinion: { label: "Opinion" },
  discussion: { label: "Discussion" },
  advdis: { label: "Adv / Dis" },
  probsol: { label: "Problem / Solution" },
  twopart: { label: "Two-Part" },
};

const FULL_TESTS = data.tests;

// Question bank, grouped by type in the order of the type lists above.
const byType = (questions, meta) =>
  Object.keys(meta).flatMap((type) =>
    questions
      .filter((q) => q.type === type)
      .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))
  );
const ALL_QUESTIONS = [
  ...byType(FULL_TESTS.map((t) => t.task1), TASK1_TYPE_META),
  ...byType(FULL_TESTS.map((t) => t.task2), TASK2_TYPE_META),
];

/* ============================================================
   RUBRICS (embedded in grading prompt — paraphrased, not verbatim
   official text)
   ============================================================ */
const TASK1_RUBRIC = data.scoringRubrics.task1;
const TASK2_RUBRIC = data.scoringRubrics.task2;

function computeOverallBand(criteria) {
  const vals = [
    criteria.taskAchievement.band,
    criteria.coherence.band,
    criteria.lexical.band,
    criteria.grammar.band,
  ];
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  return roundToHalf(avg);
}

async function gradeEssay({ taskNum, question, essayText }) {
  const rubric = taskNum === 1 ? TASK1_RUBRIC : TASK2_RUBRIC;
  const wc = wordCount(essayText);
  const promptText = `You are an experienced, calibrated IELTS Writing examiner. Score the following Task ${taskNum} response strictly according to the rubric below. Most real candidates score between Band 5 and Band 7.5 — reserve Band 8+ for genuinely excellent responses and Band 4 or below for weak, underdeveloped ones. Base every score and comment only on the actual text given.

RUBRIC:
${rubric}

QUESTION PROMPT:
"${question.prompt}"

SPECIFIC REQUIREMENTS FOR THIS QUESTION:
${question.breakdown.map((b, i) => `${i + 1}. ${b}`).join("\n")}

STUDENT RESPONSE (word count: ${wc}):
"""
${essayText}
"""

Respond with ONLY valid JSON, no markdown code fences, no commentary before or after, exactly matching this shape:
{"criteria":{"taskAchievement":{"band":0,"feedback":""},"coherence":{"band":0,"feedback":""},"lexical":{"band":0,"feedback":""},"grammar":{"band":0,"feedback":""}},"strengths":["","",""],"improvements":["","",""],"rewrite":{"original":"","improved":""}}

Rules: band values must be multiples of 0.5 between 2 and 9. Each feedback string: 1-2 sentences, specific to this response, under 30 words. strengths and improvements: exactly 3 short items each, under 12 words each. rewrite.original must be a real sentence copied verbatim from the student's response (or "" if the response is empty); rewrite.improved must be a stronger version of it, under 25 words.`;

  return gradeWithClaude(promptText);
}

/* ============================================================
   STORAGE
   ============================================================ */
const STORAGE_KEY = "writing-lab-practice-attempts";
const STORAGE_KEY_TESTS = "writing-lab-test-attempts";

/* ============================================================
   TASK 1 VISUAL — renders the right chart for the question type
   ============================================================ */
function Task1Visual({ chart }) {
  if (!chart) return null;

  if (chart.kind === "line") {
    return (
      <div className="h-64 w-full rounded-xl border border-slate-800 bg-slate-950 p-4">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chart.data} margin={{ top: 10, right: 20, left: 5, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey={chart.xKey} stroke="#64748b" fontSize={12} />
            <YAxis stroke="#64748b" fontSize={12} label={{ value: chart.unit, angle: -90, position: "insideLeft", fill: "#94a3b8", fontSize: 11, style: { textAnchor: "middle" } }} />
            <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {chart.series.map((s) => (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2.5} dot={{ r: 3 }} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (chart.kind === "bar") {
    return (
      <div className="h-64 w-full rounded-xl border border-slate-800 bg-slate-950 p-4">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chart.data} margin={{ top: 10, right: 20, left: 5, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey={chart.xKey} stroke="#64748b" fontSize={11} />
            <YAxis stroke="#64748b" fontSize={12} label={{ value: chart.unit, angle: -90, position: "insideLeft", fill: "#94a3b8", fontSize: 11, style: { textAnchor: "middle" } }} />
            <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {chart.series.map((s) => (
              <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[3, 3, 0, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (chart.kind === "pie") {
    const cols = chart.datasets.length > 1 ? "grid-cols-2" : "grid-cols-1";
    return (
      <div className={`grid ${cols} gap-3`}>
        {chart.datasets.map((ds) => (
          <div key={ds.label} className="rounded-xl border border-slate-800 bg-slate-950 p-3">
            <div className="font-data mb-1 text-center text-xs text-slate-500">{ds.label}</div>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={ds.data} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={75} label={{ fontSize: 10, fill: "#94a3b8" }}>
                    {ds.data.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (chart.kind === "table") {
    return (
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="bg-slate-900">
              {chart.columns.map((c) => (
                <th key={c} className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-emerald-400">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {chart.rows.map((row, i) => (
              <tr key={i} className={i % 2 === 0 ? "bg-slate-950" : "bg-slate-900/40"}>
                {row.map((cell, j) => (
                  <td key={j} className="font-data border-b border-slate-900 px-4 py-2.5 text-slate-200">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (chart.kind === "process") {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
        <div className="flex flex-col gap-2">
          {chart.steps.map((step, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="font-data flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-xs font-bold text-emerald-400">
                {i + 1}
              </div>
              <div className="font-body flex-1 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-sm text-slate-200">
                {step}
              </div>
              {i < chart.steps.length - 1 ? (
                <ChevronRight className="h-4 w-4 flex-shrink-0 text-slate-700" />
              ) : (
                <div className="w-4 flex-shrink-0" />
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (chart.kind === "map") {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
        <div className="mb-3 grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 py-6 text-center">
            <div className="font-data text-xs uppercase tracking-wider text-slate-500">{chart.before}</div>
          </div>
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 py-6 text-center">
            <div className="font-data text-xs uppercase tracking-wider text-emerald-400">{chart.after}</div>
          </div>
        </div>
        <div className="font-data mb-2 text-xs uppercase tracking-wider text-slate-500">Key changes shown on the map</div>
        <ul className="space-y-1.5">
          {chart.changes.map((c, i) => (
            <li key={i} className="font-body flex items-start gap-2 text-sm text-slate-300">
              <ArrowRight className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-emerald-400" />
              {c}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return null;
}

/* ============================================================
   QUESTION CARD
   ============================================================ */
function QuestionCard({ q, onSelect, bestAttempt }) {
  const typeMeta = q.task === 1 ? TASK1_TYPE_META[q.type] : TASK2_TYPE_META[q.type];
  const Icon = q.task === 1 ? typeMeta.icon : FileText;
  return (
    <button
      onClick={() => onSelect(q)}
      className="group flex flex-col items-start rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-left transition hover:border-emerald-500/40 hover:bg-slate-900"
    >
      <div className="mb-2 flex w-full items-center justify-between">
        <TypeBadge tone={q.task === 1 ? "task1" : "task2"}>
          <Icon className="h-3 w-3" />
          {typeMeta.label}
        </TypeBadge>
        {bestAttempt ? <BandPill band={bestAttempt.overallBand} /> : null}
      </div>
      <div className="font-display text-base font-semibold text-slate-100 group-hover:text-white">{q.title}</div>
      <div className="font-body mt-1.5 line-clamp-2 text-sm text-slate-500">{q.prompt}</div>
      <div className="font-body mt-3 inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
        {bestAttempt ? "Practice again" : "Start practising"}
        <ArrowRight className="h-3 w-3" />
      </div>
    </button>
  );
}

/* ============================================================
   BAND GAUGE (results screen)
   ============================================================ */
function BandGauge({ label, icon: Icon, band, feedback, reveal }) {
  const pct = Math.max(0, Math.min(100, (band / 9) * 100));
  let barColor = "bg-red-500";
  if (band >= 7) barColor = "bg-emerald-500";
  else if (band >= 5.5) barColor = "bg-amber-500";

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-slate-500" />
          <span className="font-body text-sm font-semibold text-slate-200">{label}</span>
        </div>
        <span className="font-data text-lg font-bold text-slate-100">{fmtBand(band)}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full rounded-full ${barColor} transition-all duration-700 ease-out`}
          style={{ width: reveal ? `${pct}%` : "0%" }}
        />
      </div>
      <p className="font-body mt-2 text-xs leading-relaxed text-slate-500">{feedback}</p>
    </div>
  );
}

/* ============================================================
   BANK SCREEN
   ============================================================ */
function BankScreen({ attempts, onSelectQuestion }) {
  const [taskTab, setTaskTab] = useState(1);
  const [typeFilter, setTypeFilter] = useState("all");

  const attemptsByQuestion = useMemo(() => {
    const map = {};
    for (const a of attempts) {
      if (!map[a.questionId]) map[a.questionId] = a; // attempts are newest-first
    }
    return map;
  }, [attempts]);

  const avgBand = useMemo(() => {
    if (attempts.length === 0) return "—";
    const sum = attempts.reduce((s, a) => s + a.overallBand, 0);
    return fmtBand(sum / attempts.length);
  }, [attempts]);

  const pool = ALL_QUESTIONS.filter((q) => q.task === taskTab);
  const typeMeta = taskTab === 1 ? TASK1_TYPE_META : TASK2_TYPE_META;
  const filtered = typeFilter === "all" ? pool : pool.filter((q) => q.type === typeFilter);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">Quick Practice · Single Questions</div>
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">Drill one question at a time</h1>
        <p className="font-body mt-2 max-w-2xl text-sm text-slate-400">
          Prefer full timed tests? Head to the <span className="text-slate-200">Full Tests</span> tab. This view is
          for isolating one chart type or essay type and getting scored on just that.
        </p>
        <div className="mt-4 grid grid-cols-3 gap-3 sm:max-w-md">
          <StatReadout label="Questions" value="60" />
          <StatReadout label="Your attempts" value={attempts.length} />
          <StatReadout label="Avg. band" value={avgBand} />
        </div>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button
          onClick={() => { setTaskTab(1); setTypeFilter("all"); }}
          className={`font-body rounded-lg px-4 py-2 text-sm font-semibold transition ${
            taskTab === 1 ? "bg-emerald-500 text-slate-950" : "bg-slate-900 text-slate-400 hover:text-slate-200"
          }`}
        >
          Task 1 — Reports (30)
        </button>
        <button
          onClick={() => { setTaskTab(2); setTypeFilter("all"); }}
          className={`font-body rounded-lg px-4 py-2 text-sm font-semibold transition ${
            taskTab === 2 ? "bg-amber-500 text-slate-950" : "bg-slate-900 text-slate-400 hover:text-slate-200"
          }`}
        >
          Task 2 — Essays (30)
        </button>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        <button
          onClick={() => setTypeFilter("all")}
          className={`font-data rounded-full border px-3 py-1 text-xs transition ${
            typeFilter === "all" ? "border-slate-500 text-white" : "border-slate-800 text-slate-500 hover:text-slate-300"
          }`}
        >
          All types
        </button>
        {Object.entries(typeMeta).map(([key, meta]) => (
          <button
            key={key}
            onClick={() => setTypeFilter(key)}
            className={`font-data rounded-full border px-3 py-1 text-xs transition ${
              typeFilter === key ? "border-slate-500 text-white" : "border-slate-800 text-slate-500 hover:text-slate-300"
            }`}
          >
            {meta.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((q) => (
          <QuestionCard key={q.id} q={q} onSelect={onSelectQuestion} bestAttempt={attemptsByQuestion[q.id]} />
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   TEST CARD
   ============================================================ */
function TestCard({ test, attempt, onStart, onViewResult }) {
  const t1Meta = TASK1_TYPE_META[test.task1.type];
  const t2Meta = TASK2_TYPE_META[test.task2.type];
  const T1Icon = t1Meta.icon;
  return (
    <div className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/60 p-4 transition hover:border-emerald-500/40">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="font-data text-xs font-bold tracking-wide text-slate-500">TEST {String(test.number).padStart(2, "0")}</span>
        {attempt ? <BandPill band={attempt.overallWritingBand} /> : <span className="font-data text-xs text-slate-600">Not started</span>}
      </div>
      <div className="mb-1 flex items-center gap-1.5">
        <T1Icon className="h-3.5 w-3.5 text-emerald-400" />
        <span className="font-body text-xs text-slate-300">{t1Meta.label}</span>
      </div>
      <div className="mb-3 flex items-center gap-1.5">
        <FileText className="h-3.5 w-3.5 text-amber-400" />
        <span className="font-body text-xs text-slate-300">{t2Meta.label}</span>
      </div>
      <div className="mt-auto flex gap-2">
        {attempt ? (
          <>
            <GhostButton onClick={() => onViewResult(attempt)} className="flex-1 py-1.5 text-xs">
              View result
            </GhostButton>
            <GhostButton onClick={() => onStart(test)} className="py-1.5 text-xs">
              Retake
            </GhostButton>
          </>
        ) : (
          <PrimaryButton onClick={() => onStart(test)} icon={ArrowRight} className="w-full py-1.5 text-xs">
            Start test
          </PrimaryButton>
        )}
      </div>
    </div>
  );
}

/* ============================================================
   TEST LIST SCREEN
   ============================================================ */
function TestListScreen({ testAttempts, onStartTest, onViewResult }) {
  const attemptByTest = useMemo(() => {
    const map = {};
    for (const a of testAttempts) {
      if (!map[a.testId]) map[a.testId] = a; // newest-first
    }
    return map;
  }, [testAttempts]);

  const completedCount = Object.keys(attemptByTest).length;
  const avgOverall = useMemo(() => {
    if (testAttempts.length === 0) return "—";
    const sum = testAttempts.reduce((s, a) => s + a.overallWritingBand, 0);
    return fmtBand(sum / testAttempts.length);
  }, [testAttempts]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">Module File // IELTS Academic Writing</div>
        <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">
          30 full mock tests.<br />One combined band, every time.
        </h1>
        <p className="font-body mt-3 max-w-2xl text-slate-400">
          Each test pairs one Task 1 report with one Task 2 essay, exactly like the real exam — 20 minutes then 40
          minutes, scored together. Your Writing band is calculated the official way: (Task 1 + 2 × Task 2) ÷ 3.
        </p>
        <div className="mt-6 grid grid-cols-3 gap-3 sm:max-w-md">
          <StatReadout label="Tests" value="30" />
          <StatReadout label="Completed" value={`${completedCount}/30`} />
          <StatReadout label="Avg. overall band" value={avgOverall} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {FULL_TESTS.map((test) => (
          <TestCard key={test.id} test={test} attempt={attemptByTest[test.id]} onStart={onStartTest} onViewResult={onViewResult} />
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   TASK WRITER PANE — the prompt + visual + checklist + textarea
   used inside a running full test (Task 1 or Task 2 stage)
   ============================================================ */
function TaskWriterPane({ question, targetWords, recommendedWords, totalSeconds, text, onTextChange }) {
  const [checklist, setChecklist] = useState(() => question.breakdown.map(() => false));
  const [seconds, setSeconds] = useState(totalSeconds);
  const [running, setRunning] = useState(true);
  const intervalRef = useRef(null);

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    }
    return () => clearInterval(intervalRef.current);
  }, [running]);

  function toggleCheck(i) {
    setChecklist((c) => c.map((v, idx) => (idx === i ? !v : v)));
  }

  const wc = wordCount(text);
  const wcOk = wc >= targetWords;
  const isTask1 = question.task === 1;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <div className="mb-3 flex items-center gap-2">
          <TypeBadge tone={isTask1 ? "task1" : "task2"}>Task {question.task}</TypeBadge>
          <TypeBadge>{question.typeLabel}</TypeBadge>
        </div>
        <h2 className="font-display text-2xl font-bold text-white">{question.title}</h2>
        <p className="font-body mt-2 text-sm leading-relaxed text-slate-300">{question.prompt}</p>

        {isTask1 ? (
          <div className="mt-4">
            <Task1Visual chart={question.chart} />
          </div>
        ) : null}

        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-body text-sm font-semibold text-slate-200">Your response</span>
            <span className={`font-data text-xs ${wcOk ? "text-emerald-400" : "text-slate-500"}`}>
              {wc} / {targetWords} words {wcOk ? "✓" : `(aim for ${recommendedWords}+)`}
            </span>
          </div>
          <textarea
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            placeholder={`Write your Task ${question.task} response here...`}
            className="font-body h-72 w-full rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-sm leading-relaxed text-slate-100 placeholder-slate-600 outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30"
          />
        </div>
      </div>

      <div className="space-y-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-body text-sm font-semibold text-slate-200">
              <Clock className="h-4 w-4 text-slate-500" /> Timer
            </div>
            <span className={`font-data text-xl font-bold ${seconds === 0 ? "text-red-400" : seconds < 120 ? "text-amber-400" : "text-slate-100"}`}>
              {formatTime(seconds)}
            </span>
          </div>
          <div className="flex gap-2">
            <GhostButton onClick={() => setRunning((r) => !r)} className="flex-1">
              {running ? "Pause" : "Resume"}
            </GhostButton>
            <GhostButton onClick={() => { setRunning(true); setSeconds(totalSeconds); }}>Reset</GhostButton>
          </div>
          <p className="font-body mt-2 text-xs text-slate-600">
            Real allowance: {isTask1 ? "20" : "40"} minutes. This is a visual timer only — it won't submit for you.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="mb-3 flex items-center gap-1.5 font-body text-sm font-semibold text-slate-200">
            <CheckCircle2 className="h-4 w-4 text-slate-500" /> This question breaks down to:
          </div>
          <div className="space-y-2">
            {question.breakdown.map((b, i) => (
              <button key={i} onClick={() => toggleCheck(i)} className="flex w-full items-start gap-2 text-left">
                {checklist[i] ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-400" />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-700" />
                )}
                <span className={`font-body text-xs leading-relaxed ${checklist[i] ? "text-slate-500 line-through" : "text-slate-300"}`}>
                  {b}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   TEST RUNNER SCREEN — Task 1 → Task 2 → combined scoring
   ============================================================ */
function TestRunnerScreen({ test, onExit, onComplete }) {
  useUnsavedWork();
  const [phase, setPhase] = useState("task1"); // task1 | task2 | scoring
  const [task1Text, setTask1Text] = useState("");
  const [task2Text, setTask2Text] = useState("");
  const [error, setError] = useState(null);

  async function handleFinalSubmit() {
    setError(null);
    setPhase("scoring");
    try {
      const [t1Result, t2Result] = await Promise.all([
        gradeEssay({ taskNum: 1, question: test.task1, essayText: task1Text }),
        gradeEssay({ taskNum: 2, question: test.task2, essayText: task2Text }),
      ]);
      const t1Band = computeOverallBand(t1Result.criteria);
      const t2Band = computeOverallBand(t2Result.criteria);
      const overallWritingBand = roundToHalf((t1Band + 2 * t2Band) / 3);

      const attempt = {
        id: `t-${Date.now()}`,
        testId: test.id,
        testNumber: test.number,
        date: new Date().toISOString(),
        overallWritingBand,
        task1: {
          questionId: test.task1.id,
          wordCount: wordCount(task1Text),
          overallBand: t1Band,
          criteria: t1Result.criteria,
          strengths: t1Result.strengths,
          improvements: t1Result.improvements,
          rewrite: t1Result.rewrite,
        },
        task2: {
          questionId: test.task2.id,
          wordCount: wordCount(task2Text),
          overallBand: t2Band,
          criteria: t2Result.criteria,
          strengths: t2Result.strengths,
          improvements: t2Result.improvements,
          rewrite: t2Result.rewrite,
        },
      };
      onComplete(attempt);
    } catch (e) {
      setError(e && e.message ? e.message : "Something went wrong while scoring. Please try again.");
      setPhase("task2");
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="mb-4 flex items-center justify-between">
        <button onClick={onExit} className="font-body inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
          <ChevronLeft className="h-4 w-4" /> Exit test
        </button>
        <div className="flex items-center gap-2">
          <span className={`font-data rounded-full border px-3 py-1 text-xs ${phase === "task1" ? "border-emerald-500/40 text-emerald-400" : "border-slate-800 text-slate-600"}`}>
            1. Task 1
          </span>
          <ChevronRight className="h-3.5 w-3.5 text-slate-700" />
          <span className={`font-data rounded-full border px-3 py-1 text-xs ${phase === "task2" ? "border-amber-500/40 text-amber-400" : "border-slate-800 text-slate-600"}`}>
            2. Task 2
          </span>
        </div>
      </div>

      <div className="mb-3 font-data text-xs uppercase tracking-widest text-slate-500">Test {test.number} of 30</div>

      {phase === "task1" && (
        <>
          <TaskWriterPane
            question={test.task1}
            targetWords={150}
            recommendedWords={170}
            totalSeconds={20 * 60}
            text={task1Text}
            onTextChange={setTask1Text}
          />
          <div className="mt-5 flex items-center justify-between">
            <span className="font-body text-xs text-slate-500">Both tasks are scored together once you submit the full test.</span>
            <PrimaryButton onClick={() => setPhase("task2")} icon={ArrowRight} disabled={task1Text.trim().length === 0}>
              Finish Task 1 · Continue to Task 2
            </PrimaryButton>
          </div>
        </>
      )}

      {phase === "task2" && (
        <>
          <button
            onClick={() => setPhase("task1")}
            className="font-body mb-3 inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Back to Task 1 (your answer is saved)
          </button>
          <TaskWriterPane
            question={test.task2}
            targetWords={250}
            recommendedWords={270}
            totalSeconds={40 * 60}
            text={task2Text}
            onTextChange={setTask2Text}
          />
          {error ? (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-400" />
              <p className="font-body text-sm text-red-300">{error}</p>
            </div>
          ) : null}
          <div className="mt-5 flex items-center justify-between">
            <span className="font-body text-xs text-slate-500">Scores both tasks against the real band descriptors — about 20–30 seconds.</span>
            <PrimaryButton onClick={handleFinalSubmit} icon={Send} disabled={task2Text.trim().length === 0}>
              Submit full test
            </PrimaryButton>
          </div>
        </>
      )}

      {phase === "scoring" && (
        <div className="flex flex-col items-center justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          <p className="font-body mt-4 text-sm text-slate-400">Scoring Task 1 and Task 2 against the band descriptors...</p>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   FULL TEST RESULTS SCREEN
   ============================================================ */
function TaskResultBlock({ label, result, taskNum }) {
  const isTask1 = taskNum === 1;
  const criteriaList = [
    { key: "taskAchievement", label: isTask1 ? "Task Achievement" : "Task Response", icon: Target },
    { key: "coherence", label: "Coherence & Cohesion", icon: Link2 },
    { key: "lexical", label: "Lexical Resource", icon: Type },
    { key: "grammar", label: "Grammatical Range & Accuracy", icon: Sliders },
  ];
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <TypeBadge tone={isTask1 ? "task1" : "task2"}>Task {taskNum}</TypeBadge>
          <span className="font-body text-sm font-semibold text-slate-200">{label}</span>
        </div>
        <BandPill band={result.overallBand} />
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {criteriaList.map((c) => (
          <div key={c.key} className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
            <div className="mb-1 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <c.icon className="h-3.5 w-3.5 text-slate-500" />
                <span className="font-body text-xs font-medium text-slate-300">{c.label}</span>
              </div>
              <span className="font-data text-sm font-bold text-slate-100">{fmtBand(result.criteria[c.key].band)}</span>
            </div>
            <p className="font-body text-xs leading-relaxed text-slate-500">{result.criteria[c.key].feedback}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div>
          <div className="font-body mb-1 text-xs font-semibold text-emerald-400">Strengths</div>
          <ul className="space-y-0.5">
            {result.strengths.map((s, i) => (
              <li key={i} className="font-body text-xs text-slate-400">• {s}</li>
            ))}
          </ul>
        </div>
        <div>
          <div className="font-body mb-1 text-xs font-semibold text-amber-400">To improve</div>
          <ul className="space-y-0.5">
            {result.improvements.map((s, i) => (
              <li key={i} className="font-body text-xs text-slate-400">• {s}</li>
            ))}
          </ul>
        </div>
      </div>
      {result.rewrite && result.rewrite.original ? (
        <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
          <p className="font-body text-xs text-slate-500">"{result.rewrite.original}"</p>
          <p className="font-body mt-1 text-xs text-emerald-300">→ "{result.rewrite.improved}"</p>
        </div>
      ) : null}
      <p className="font-body mt-2 text-xs text-slate-600">{result.wordCount} words</p>
    </div>
  );
}

function FullTestResultsScreen({ attempt, test, onBack, onRetry, onHistory }) {
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    setRevealed(false);
    const t = setTimeout(() => setRevealed(true), 150);
    return () => clearTimeout(t);
  }, [attempt.id]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <button onClick={onBack} className="font-body mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
        <ChevronLeft className="h-4 w-4" /> Back to full tests
      </button>

      <div className="mb-6 rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 via-slate-900 to-slate-900 p-6 text-center sm:p-10">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">
          Test {attempt.testNumber} of 30 · Overall Writing Band
        </div>
        <div
          className={`font-display mx-auto text-6xl font-bold text-white transition-all duration-700 sm:text-7xl ${
            revealed ? "scale-100 opacity-100" : "scale-90 opacity-0"
          }`}
        >
          {fmtBand(attempt.overallWritingBand)}
        </div>
        <div className="font-data mt-3 text-xs text-slate-500">
          (Task 1: {fmtBand(attempt.task1.overallBand)} + 2 × Task 2: {fmtBand(attempt.task2.overallBand)}) ÷ 3
        </div>
        <div className="font-body mt-1 text-xs text-slate-600">Scored {new Date(attempt.date).toLocaleDateString()}</div>
      </div>

      <div className="space-y-4">
        <TaskResultBlock label={test ? test.task1.title : "Task 1"} result={attempt.task1} taskNum={1} />
        <TaskResultBlock label={test ? test.task2.title : "Task 2"} result={attempt.task2} taskNum={2} />
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <PrimaryButton onClick={onBack} icon={ArrowRight}>Back to full tests</PrimaryButton>
        <GhostButton onClick={onHistory} icon={HistoryIcon}>View progress</GhostButton>
      </div>

      <p className="font-body mt-6 text-xs text-slate-600">
        This is an AI-estimated band for practice purposes, calibrated against the public IELTS Writing band
        descriptors — not an official IELTS result, and real examiners may score differently.
      </p>
    </div>
  );
}

/* ============================================================
   WORKBENCH SCREEN
   ============================================================ */
function WorkbenchScreen({ question, onBack, onSubmit, scoring, scoreError }) {
  useUnsavedWork();
  const isTask1 = question.task === 1;
  const targetWords = isTask1 ? 150 : 250;
  const recommendedWords = isTask1 ? 170 : 270;
  const totalSeconds = isTask1 ? 20 * 60 : 40 * 60;

  const [answerText, setAnswerText] = useState("");
  const [checklist, setChecklist] = useState(() => question.breakdown.map(() => false));
  const [seconds, setSeconds] = useState(totalSeconds);
  const [running, setRunning] = useState(false);
  const intervalRef = useRef(null);

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => {
        setSeconds((s) => (s > 0 ? s - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(intervalRef.current);
  }, [running]);

  const wc = wordCount(answerText);
  const wcOk = wc >= targetWords;
  const timeUp = seconds === 0;

  function toggleCheck(i) {
    setChecklist((c) => c.map((v, idx) => (idx === i ? !v : v)));
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <button onClick={onBack} className="font-body mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
        <ChevronLeft className="h-4 w-4" /> Back to question bank
      </button>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="mb-3 flex items-center gap-2">
            <TypeBadge tone={isTask1 ? "task1" : "task2"}>Task {question.task}</TypeBadge>
            <TypeBadge>{question.typeLabel}</TypeBadge>
          </div>
          <h2 className="font-display text-2xl font-bold text-white">{question.title}</h2>
          <p className="font-body mt-2 text-sm leading-relaxed text-slate-300">{question.prompt}</p>

          {isTask1 ? (
            <div className="mt-4">
              <Task1Visual chart={question.chart} />
            </div>
          ) : null}

          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-body text-sm font-semibold text-slate-200">Your response</span>
              <span className={`font-data text-xs ${wcOk ? "text-emerald-400" : "text-slate-500"}`}>
                {wc} / {targetWords} words {wcOk ? "✓" : `(aim for ${recommendedWords}+)`}
              </span>
            </div>
            <textarea
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              placeholder={`Write your Task ${question.task} response here...`}
              className="font-body h-72 w-full rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-sm leading-relaxed text-slate-100 placeholder-slate-600 outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30"
            />
          </div>

          {scoreError ? (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-400" />
              <p className="font-body text-sm text-red-300">{scoreError}</p>
            </div>
          ) : null}

          <div className="mt-4 flex items-center justify-between">
            <span className="font-body text-xs text-slate-500">
              Scored against the real Task {question.task} band descriptors — takes about 15 seconds.
            </span>
            <PrimaryButton
              onClick={() => onSubmit(question, answerText)}
              disabled={scoring || wc === 0}
              icon={scoring ? Loader2 : Send}
            >
              {scoring ? "Scoring..." : "Submit for scoring"}
            </PrimaryButton>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-body text-sm font-semibold text-slate-200">
                <Clock className="h-4 w-4 text-slate-500" /> Timer
              </div>
              <span className={`font-data text-xl font-bold ${timeUp ? "text-red-400" : seconds < 120 ? "text-amber-400" : "text-slate-100"}`}>
                {formatTime(seconds)}
              </span>
            </div>
            <div className="flex gap-2">
              <GhostButton onClick={() => setRunning((r) => !r)} className="flex-1">
                {running ? "Pause" : "Start"}
              </GhostButton>
              <GhostButton onClick={() => { setRunning(false); setSeconds(totalSeconds); }}>Reset</GhostButton>
            </div>
            <p className="font-body mt-2 text-xs text-slate-600">
              Real allowance: {isTask1 ? "20" : "40"} minutes. This is a visual timer only — it won't submit for you.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="mb-3 flex items-center gap-1.5 font-body text-sm font-semibold text-slate-200">
              <CheckCircle2 className="h-4 w-4 text-slate-500" /> This question breaks down to:
            </div>
            <div className="space-y-2">
              {question.breakdown.map((b, i) => (
                <button key={i} onClick={() => toggleCheck(i)} className="flex w-full items-start gap-2 text-left">
                  {checklist[i] ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-400" />
                  ) : (
                    <Circle className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-700" />
                  )}
                  <span className={`font-body text-xs leading-relaxed ${checklist[i] ? "text-slate-500 line-through" : "text-slate-300"}`}>
                    {b}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   RESULTS SCREEN
   ============================================================ */
function ResultsScreen({ attempt, question, onBack, onRetry, onHistory }) {
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    setRevealed(false);
    const t = setTimeout(() => setRevealed(true), 150);
    return () => clearTimeout(t);
  }, [attempt.id]);

  const isTask1 = attempt.task === 1;
  const criteriaList = [
    { key: "taskAchievement", label: isTask1 ? "Task Achievement" : "Task Response", icon: Target },
    { key: "coherence", label: "Coherence & Cohesion", icon: Link2 },
    { key: "lexical", label: "Lexical Resource", icon: Type },
    { key: "grammar", label: "Grammatical Range & Accuracy", icon: Sliders },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <button onClick={onBack} className="font-body mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
        <ChevronLeft className="h-4 w-4" /> Back to question bank
      </button>

      <div className="mb-6 rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 via-slate-900 to-slate-900 p-6 text-center sm:p-10">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">
          Task {attempt.task} · {question ? question.title : ""}
        </div>
        <div
          className={`font-display mx-auto text-6xl font-bold text-white transition-all duration-700 sm:text-7xl ${
            revealed ? "scale-100 opacity-100" : "scale-90 opacity-0"
          }`}
        >
          {fmtBand(attempt.overallBand)}
        </div>
        <div className="font-body mt-2 text-sm text-slate-400">Estimated band for this response</div>
        <div className="font-body mt-1 text-xs text-slate-600">{attempt.wordCount} words · scored {new Date(attempt.date).toLocaleDateString()}</div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {criteriaList.map((c) => (
          <BandGauge
            key={c.key}
            label={c.label}
            icon={c.icon}
            band={attempt.criteria[c.key].band}
            feedback={attempt.criteria[c.key].feedback}
            reveal={revealed}
          />
        ))}
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="font-body mb-2 flex items-center gap-1.5 text-sm font-semibold text-emerald-400">
            <Check className="h-4 w-4" /> Strengths
          </div>
          <ul className="space-y-1.5">
            {attempt.strengths.map((s, i) => (
              <li key={i} className="font-body text-sm text-slate-300">• {s}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="font-body mb-2 flex items-center gap-1.5 text-sm font-semibold text-amber-400">
            <AlertTriangle className="h-4 w-4" /> To improve
          </div>
          <ul className="space-y-1.5">
            {attempt.improvements.map((s, i) => (
              <li key={i} className="font-body text-sm text-slate-300">• {s}</li>
            ))}
          </ul>
        </div>
      </div>

      {attempt.rewrite && attempt.rewrite.original ? (
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="font-body mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-200">
            <RefreshCw className="h-4 w-4 text-slate-500" /> One sentence, sharpened
          </div>
          <p className="font-body text-sm text-slate-500">
            <span className="font-data mr-1 text-xs text-slate-600">FROM YOUR RESPONSE</span>
            <br />"{attempt.rewrite.original}"
          </p>
          <p className="font-body mt-2 text-sm text-emerald-300">
            <span className="font-data mr-1 text-xs text-emerald-600">STRONGER VERSION</span>
            <br />"{attempt.rewrite.improved}"
          </p>
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-3">
        <PrimaryButton onClick={onRetry} icon={ArrowRight}>Practice another question</PrimaryButton>
        <GhostButton onClick={onHistory} icon={HistoryIcon}>View progress</GhostButton>
      </div>

      <p className="font-body mt-6 text-xs text-slate-600">
        This is an AI-estimated band for practice purposes, calibrated against the public IELTS Writing band
        descriptors — not an official IELTS result, and real examiners may score differently.
      </p>
    </div>
  );
}

/* ============================================================
   HISTORY SCREEN
   ============================================================ */
function HistoryScreen({ attempts = [], testAttempts = [], onOpenAttempt, onOpenTestAttempt, onBack }) {
  const chronological = useMemo(() => [...attempts].reverse(), [attempts]);
  const task1Attempts = chronological.filter((a) => a.task === 1);
  const task2Attempts = chronological.filter((a) => a.task === 2);

  const avg = (arr, key) => (arr.length ? arr.reduce((s, a) => s + a[key], 0) / arr.length : null);
  const avg1 = avg(task1Attempts, "overallBand");
  const avg2 = avg(task2Attempts, "overallBand");
  const avgOverallTest = avg(testAttempts, "overallWritingBand");

  function trendData(arr, key) {
    return arr.map((a, i) => ({ attempt: i + 1, band: a[key] }));
  }
  const testTrend = useMemo(() => trendData([...testAttempts].reverse(), "overallWritingBand"), [testAttempts]);

  if (attempts.length === 0 && testAttempts.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <HistoryIcon className="mx-auto mb-4 h-10 w-10 text-slate-700" />
        <h2 className="font-display text-2xl font-bold text-white">No attempts yet</h2>
        <p className="font-body mx-auto mt-2 max-w-md text-sm text-slate-500">
          Complete a full test or a quick practice question and your progress will show up here — band trends and
          an overall Writing band.
        </p>
        <PrimaryButton onClick={onBack} className="mx-auto mt-6" icon={ArrowRight}>
          Go to full tests
        </PrimaryButton>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-3xl font-bold text-white">Your progress</h1>
      <p className="font-body mt-2 text-slate-400">Every attempt, scored and tracked over time.</p>

      {/* FULL TESTS SECTION */}
      <div className="mt-8">
        <div className="font-data mb-3 text-xs uppercase tracking-widest text-emerald-400">Full tests</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatReadout label="Tests completed" value={`${testAttempts.length ? new Set(testAttempts.map((a) => a.testId)).size : 0}/30`} />
          <StatReadout label="Total attempts" value={testAttempts.length} />
          <StatReadout label="Avg. overall band" value={avgOverallTest ? fmtBand(avgOverallTest) : "—"} />
          <StatReadout label="Latest overall band" value={testAttempts.length ? fmtBand(testAttempts[0].overallWritingBand) : "—"} />
        </div>

        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="font-body mb-3 text-sm font-semibold text-slate-200">Overall Writing band trend</div>
          {testTrend.length > 1 ? (
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={testTrend} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="attempt" stroke="#64748b" fontSize={11} />
                  <YAxis domain={[0, 9]} stroke="#64748b" fontSize={11} />
                  <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                  <Line type="monotone" dataKey="band" stroke="#34d399" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="font-body py-10 text-center text-xs text-slate-600">Complete at least 2 full tests to see a trend.</p>
          )}
        </div>

        {testAttempts.length > 0 ? (
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-800">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-900">
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Date</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Test</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Task 1</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Task 2</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Overall</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500"></th>
                </tr>
              </thead>
              <tbody>
                {testAttempts.map((a, i) => (
                  <tr key={a.id} className={i % 2 === 0 ? "bg-slate-950" : "bg-slate-900/40"}>
                    <td className="font-data px-4 py-2.5 text-xs text-slate-500">{new Date(a.date).toLocaleDateString()}</td>
                    <td className="font-body px-4 py-2.5 text-slate-200">Test {a.testNumber}</td>
                    <td className="px-4 py-2.5"><BandPill band={a.task1.overallBand} /></td>
                    <td className="px-4 py-2.5"><BandPill band={a.task2.overallBand} /></td>
                    <td className="px-4 py-2.5"><BandPill band={a.overallWritingBand} /></td>
                    <td className="px-4 py-2.5 text-right">
                      <button onClick={() => onOpenTestAttempt(a)} className="font-body text-xs font-medium text-emerald-400 hover:underline">
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      {/* QUICK PRACTICE SECTION */}
      {attempts.length > 0 ? (
        <div className="mt-10">
          <div className="font-data mb-3 text-xs uppercase tracking-widest text-slate-500">Quick practice</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatReadout label="Total attempts" value={attempts.length} />
            <StatReadout label="Avg. Task 1" value={avg1 ? fmtBand(avg1) : "—"} />
            <StatReadout label="Avg. Task 2" value={avg2 ? fmtBand(avg2) : "—"} />
            <StatReadout label="Latest band" value={attempts.length ? fmtBand(attempts[0].overallBand) : "—"} />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="font-body mb-3 text-sm font-semibold text-slate-200">Task 1 trend</div>
              {task1Attempts.length > 1 ? (
                <div className="h-40 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData(task1Attempts, "overallBand")} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="attempt" stroke="#64748b" fontSize={11} />
                      <YAxis domain={[0, 9]} stroke="#64748b" fontSize={11} />
                      <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                      <Line type="monotone" dataKey="band" stroke="#34d399" strokeWidth={2.5} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="font-body py-10 text-center text-xs text-slate-600">Score at least 2 Task 1 attempts to see a trend.</p>
              )}
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="font-body mb-3 text-sm font-semibold text-slate-200">Task 2 trend</div>
              {task2Attempts.length > 1 ? (
                <div className="h-40 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData(task2Attempts, "overallBand")} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="attempt" stroke="#64748b" fontSize={11} />
                      <YAxis domain={[0, 9]} stroke="#64748b" fontSize={11} />
                      <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                      <Line type="monotone" dataKey="band" stroke="#fbbf24" strokeWidth={2.5} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="font-body py-10 text-center text-xs text-slate-600">Score at least 2 Task 2 attempts to see a trend.</p>
              )}
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-xl border border-slate-800">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-900">
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Date</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Question</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Task</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Words</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Band</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500"></th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((a, i) => {
                  const q = ALL_QUESTIONS.find((qq) => qq.id === a.questionId);
                  return (
                    <tr key={a.id} className={i % 2 === 0 ? "bg-slate-950" : "bg-slate-900/40"}>
                      <td className="font-data px-4 py-2.5 text-xs text-slate-500">{new Date(a.date).toLocaleDateString()}</td>
                      <td className="font-body px-4 py-2.5 text-slate-200">{q ? q.title : "—"}</td>
                      <td className="font-data px-4 py-2.5 text-xs text-slate-500">Task {a.task}</td>
                      <td className="font-data px-4 py-2.5 text-xs text-slate-500">{a.wordCount}</td>
                      <td className="px-4 py-2.5"><BandPill band={a.overallBand} /></td>
                      <td className="px-4 py-2.5 text-right">
                        <button onClick={() => onOpenAttempt(a)} className="font-body text-xs font-medium text-emerald-400 hover:underline">
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ============================================================
   MAIN APP
   ============================================================ */
export default function WritingLab() {
  const [screen, setScreen] = useState("tests");
  const [activeQuestion, setActiveQuestion] = useState(null);
  const [currentAttempt, setCurrentAttempt] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [scoring, setScoring] = useState(false);
  const [scoreError, setScoreError] = useState(null);

  const [activeTest, setActiveTest] = useState(null);
  const [testAttempts, setTestAttempts] = useState([]);
  const [currentTestAttempt, setCurrentTestAttempt] = useState(null);

  useEffect(() => {
    let mounted = true;
    loadFromStorage(STORAGE_KEY).then((a) => { if (mounted) setAttempts(a); });
    loadFromStorage(STORAGE_KEY_TESTS).then((a) => { if (mounted) setTestAttempts(a); });
    return () => { mounted = false; };
  }, []);

  function goToTests() {
    setScreen("tests");
    setActiveTest(null);
  }

  function goToBank() {
    setScreen("bank");
    setActiveQuestion(null);
    setScoreError(null);
  }

  function selectQuestion(q) {
    setActiveQuestion(q);
    setScoreError(null);
    setScreen("workbench");
  }

  async function handleSubmit(question, text) {
    setScoreError(null);
    setScoring(true);
    try {
      const graded = await gradeEssay({ taskNum: question.task, question, essayText: text });
      const overallBand = computeOverallBand(graded.criteria);
      const attempt = {
        id: `a-${Date.now()}`,
        questionId: question.id,
        task: question.task,
        date: new Date().toISOString(),
        wordCount: wordCount(text),
        overallBand,
        criteria: graded.criteria,
        strengths: graded.strengths,
        improvements: graded.improvements,
        rewrite: graded.rewrite,
      };
      const next = [attempt, ...attempts];
      setAttempts(next);
      saveToStorage(STORAGE_KEY, next);
      setCurrentAttempt(attempt);
      setScreen("results");
    } catch (e) {
      setScoreError(e && e.message ? e.message : "Something went wrong while scoring. Please try again.");
    } finally {
      setScoring(false);
    }
  }

  function openAttempt(attempt) {
    setCurrentAttempt(attempt);
    setScreen("results");
  }

  function startTest(test) {
    setActiveTest(test);
    setScreen("testRunner");
  }

  function handleTestComplete(attempt) {
    const next = [attempt, ...testAttempts];
    setTestAttempts(next);
    saveToStorage(STORAGE_KEY_TESTS, next);
    setCurrentTestAttempt(attempt);
    setScreen("testResults");
  }

  function openTestAttempt(attempt) {
    const test = FULL_TESTS.find((t) => t.id === attempt.testId) || null;
    setActiveTest(test);
    setCurrentTestAttempt(attempt);
    setScreen("testResults");
  }

  const resultQuestion = currentAttempt ? ALL_QUESTIONS.find((q) => q.id === currentAttempt.questionId) : null;

  function handleNav(s) {
    if (s === "bank") return goToBank();
    if (s === "tests") return goToTests();
    setScreen(s);
  }

  return (
    <div>
      <LabTabs name="Writing" practiceId="bank" practiceScreens={["workbench", "results"]} screen={screen} setScreen={handleNav} />
      <AiScoringNotice />

      {screen === "tests" && (
        <TestListScreen testAttempts={testAttempts} onStartTest={startTest} onViewResult={openTestAttempt} />
      )}

      {screen === "testRunner" && activeTest && (
        <TestRunnerScreen key={activeTest.id} test={activeTest} onExit={goToTests} onComplete={handleTestComplete} />
      )}

      {screen === "testResults" && currentTestAttempt && (
        <FullTestResultsScreen
          attempt={currentTestAttempt}
          test={activeTest}
          onBack={goToTests}
          onRetry={goToTests}
          onHistory={() => setScreen("history")}
        />
      )}

      {screen === "bank" && <BankScreen attempts={attempts} onSelectQuestion={selectQuestion} />}

      {screen === "workbench" && activeQuestion && (
        <WorkbenchScreen
          key={activeQuestion.id}
          question={activeQuestion}
          onBack={goToBank}
          onSubmit={handleSubmit}
          scoring={scoring}
          scoreError={scoreError}
        />
      )}

      {screen === "results" && currentAttempt && (
        <ResultsScreen
          attempt={currentAttempt}
          question={resultQuestion}
          onBack={goToBank}
          onRetry={goToBank}
          onHistory={() => setScreen("history")}
        />
      )}

      {screen === "history" && (
        <HistoryScreen
          attempts={attempts}
          testAttempts={testAttempts}
          onOpenAttempt={openAttempt}
          onOpenTestAttempt={openTestAttempt}
          onBack={goToTests}
        />
      )}
    </div>
  );
}
