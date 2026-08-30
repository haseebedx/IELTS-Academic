import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  Clock, FileText, CheckCircle2, Circle, ChevronRight, ChevronLeft, ArrowRight,
  TrendingUp, Award, Target, X, Check, AlertTriangle, BookOpen, Loader2,
  History as HistoryIcon, Home, RefreshCw, Send, Layers, Sparkles, Volume2,
  Play, Square, Headphones, Users, Mic2, VolumeX,
} from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";

/* ============================================================
   FONTS (shared visual identity with Reading / Writing labs)
   ============================================================ */
function FontLoader() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap');
      .font-display { font-family: 'Space Grotesk', ui-sans-serif, system-ui, sans-serif; }
      .font-body { font-family: 'Inter', ui-sans-serif, system-ui, sans-serif; }
      .font-data { font-family: 'JetBrains Mono', ui-monospace, monospace; }
    `}</style>
  );
}

/* ============================================================
   HELPERS
   ============================================================ */
function normalize(str) {
  return (str || "")
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:'"]/g, "")
    .replace(/\s+/g, " ");
}
function answerMatches(userAnswer, acceptableAnswers) {
  const u = normalize(userAnswer);
  if (!u) return false;
  return acceptableAnswers.some((a) => normalize(a) === u);
}

// Official-style Listening raw score -> band conversion.
// Same single table applies to both Academic and General Training.
const BAND_TABLE = [
  { min: 39, band: 9.0 }, { min: 37, band: 8.5 }, { min: 35, band: 8.0 },
  { min: 33, band: 7.5 }, { min: 30, band: 7.0 }, { min: 26, band: 6.5 },
  { min: 23, band: 6.0 }, { min: 18, band: 5.5 }, { min: 16, band: 5.0 },
  { min: 13, band: 4.5 }, { min: 10, band: 4.0 }, { min: 8, band: 3.5 },
  { min: 6, band: 3.0 }, { min: 4, band: 2.5 }, { min: 0, band: 2.0 },
];
function rawToBand(raw) {
  for (const row of BAND_TABLE) {
    if (raw >= row.min) return row.band;
  }
  return 2.0;
}
function fmtBand(n) {
  return Number(n).toFixed(1);
}
function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/* ============================================================
   GRADING — pure, deterministic, no AI call needed
   ============================================================ */
function gradeSection(section, userAnswers) {
  const results = [];
  let raw = 0;
  section.questionGroups.forEach((group) => {
    group.questions.forEach((q) => {
      const userAnswer = userAnswers[q.id] || "";
      let correct = false;
      let correctDisplay = "";
      if (group.type === "completion" || group.type === "short_answer") {
        correct = answerMatches(userAnswer, q.acceptableAnswers);
        correctDisplay = q.acceptableAnswers[0];
      } else {
        correct = normalize(userAnswer) === normalize(q.correctAnswer);
        correctDisplay = q.correctAnswer;
      }
      if (correct) raw += 1;
      results.push({
        questionId: q.id,
        number: q.number,
        type: group.type,
        prompt: q.prompt,
        userAnswer: userAnswer || "(blank)",
        correctAnswer: correctDisplay,
        correct,
      });
    });
  });
  results.sort((a, b) => a.number - b.number);
  return { raw, total: results.length, results };
}

function gradeTest(test, userAnswers) {
  let raw = 0;
  let results = [];
  test.sections.forEach((section) => {
    const r = gradeSection(section, userAnswers);
    raw += r.raw;
    results = results.concat(r.results);
  });
  results.sort((a, b) => a.number - b.number);
  return { raw, total: results.length, band: rawToBand(raw), results };
}

function countQuestions(section) {
  return section.questionGroups.reduce((s, g) => s + g.questions.length, 0);
}

/* ============================================================
   TTS AUDIO PLAYER HOOK
   Plays a section's turns as chained speech-synthesis utterances,
   assigning a distinct browser voice per speaker where possible.
   Enforces "play once" by default, matching the real test.
   ============================================================ */
function useSectionAudio(turns) {
  const [supported, setSupported] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [playedOnce, setPlayedOnce] = useState(false);
  const [turnIndex, setTurnIndex] = useState(-1);
  const voicesRef = useRef([]);
  const cancelledRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      setSupported(false);
      return;
    }
    function loadVoices() {
      const v = window.speechSynthesis.getVoices();
      if (v && v.length) voicesRef.current = v;
    }
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      cancelledRef.current = true;
      try { window.speechSynthesis.cancel(); } catch (e) {}
    };
  }, []);

  const speakerVoice = useCallback((speaker) => {
    const voices = voicesRef.current;
    if (!voices || voices.length === 0) return null;
    const uniqueSpeakers = [...new Set(turns.map((t) => t.speaker))];
    const idx = uniqueSpeakers.indexOf(speaker);
    return voices[idx % voices.length] || voices[0];
  }, [turns]);

  const playFrom = useCallback((index) => {
    if (!supported) return;
    if (index >= turns.length) {
      setPlaying(false);
      setPlayedOnce(true);
      setTurnIndex(-1);
      return;
    }
    setTurnIndex(index);
    const turn = turns[index];
    const utter = new window.SpeechSynthesisUtterance(turn.text);
    const v = speakerVoice(turn.speaker);
    if (v) utter.voice = v;
    utter.rate = 0.97;
    utter.pitch = 1.0;
    utter.onend = () => {
      if (cancelledRef.current) return;
      playFrom(index + 1);
    };
    utter.onerror = () => {
      if (cancelledRef.current) return;
      playFrom(index + 1);
    };
    window.speechSynthesis.speak(utter);
  }, [turns, supported, speakerVoice]);

  const play = useCallback(() => {
    if (!supported || playing) return;
    cancelledRef.current = false;
    try { window.speechSynthesis.cancel(); } catch (e) {}
    setPlaying(true);
    playFrom(0);
  }, [supported, playing, playFrom]);

  const stop = useCallback(() => {
    cancelledRef.current = true;
    try { window.speechSynthesis.cancel(); } catch (e) {}
    setPlaying(false);
    setTurnIndex(-1);
    setPlayedOnce(true);
  }, []);

  return { supported, playing, playedOnce, turnIndex, play, stop };
}

/* ============================================================
   STORAGE
   ============================================================ */
const STORAGE_KEY_TESTS = "listening-lab-test-attempts";
const STORAGE_KEY_SECTIONS = "listening-lab-section-attempts";

async function loadFromStorage(key) {
  try {
    const res = await window.storage.get(key, false);
    if (!res || !res.value) return [];
    const parsed = JSON.parse(res.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}
async function saveToStorage(key, value) {
  try {
    await window.storage.set(key, JSON.stringify(value), false);
    return true;
  } catch (e) {
    return false;
  }
}

/* ============================================================
   SMALL UI PRIMITIVES (shared visual language with other labs)
   ============================================================ */
function TypeBadge({ children, tone = "default" }) {
  const tones = {
    default: "bg-slate-800 text-slate-300 border-slate-700",
    accent: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
    amber: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  };
  return (
    <span className={`font-data inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs tracking-wide ${tones[tone]}`}>
      {children}
    </span>
  );
}
function StatReadout({ label, value, sub }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
      <div className="font-data text-2xl font-bold text-emerald-400">{value}</div>
      <div className="font-body mt-0.5 text-xs uppercase tracking-wider text-slate-500">{label}</div>
      {sub ? <div className="font-body mt-1 text-xs text-slate-600">{sub}</div> : null}
    </div>
  );
}
function BandPill({ band }) {
  const n = Number(band);
  let tone = "bg-slate-800 text-slate-300 border-slate-700";
  if (n >= 7) tone = "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
  else if (n >= 5.5) tone = "bg-amber-500/15 text-amber-400 border-amber-500/30";
  else if (n > 0) tone = "bg-red-500/15 text-red-400 border-red-500/30";
  return <span className={`font-data inline-flex items-center rounded-md border px-2 py-0.5 text-sm font-bold ${tone}`}>{fmtBand(n)}</span>;
}
function PrimaryButton({ children, onClick, disabled, icon: Icon, className = "" }) {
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
function GhostButton({ children, onClick, icon: Icon, disabled, className = "" }) {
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

/* ============================================================
   SECTION AUDIO PLAYER — the "exact replica" piece.
   Plays once by default (real exam behaviour); a clearly-labelled
   practice override allows replay. Uses the browser's own
   text-to-speech voices — never claims to be human narration.
   ============================================================ */
function SectionAudioPlayer({ section }) {
  const { supported, playing, playedOnce, turnIndex, play, stop } = useSectionAudio(section.turns);
  const [allowReplay, setAllowReplay] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);

  const canPlay = supported && !playing && (!playedOnce || allowReplay);
  const currentSpeaker = turnIndex >= 0 && section.turns[turnIndex] ? section.turns[turnIndex].speaker : null;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Headphones className="h-4 w-4 text-emerald-400" />
          <span className="font-body text-sm font-semibold text-slate-200">Section {section.sectionNumber} Audio</span>
        </div>
        <div className="flex items-center gap-1.5 font-data text-xs text-slate-600">
          <Users className="h-3 w-3" />
          {section.speakers.length === 1 ? "1 speaker" : `${section.speakers.length} speakers`}
        </div>
      </div>

      <p className="font-body mb-3 text-xs italic text-slate-500">{section.context}</p>

      {!supported ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5">
          <VolumeX className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-400" />
          <p className="font-body text-xs text-amber-200">
            Your browser doesn't support speech playback. Try Chrome or Edge, or use the transcript below to practise.
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <PrimaryButton onClick={play} disabled={!canPlay} icon={playing ? Loader2 : Play}>
              {playing ? "Playing..." : playedOnce ? (allowReplay ? "Play again" : "Already played") : "Play section audio"}
            </PrimaryButton>
            {playing ? (
              <GhostButton onClick={stop} icon={Square}>Stop</GhostButton>
            ) : null}
          </div>

          {playing && currentSpeaker ? (
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2">
              <Mic2 className="h-3.5 w-3.5 text-emerald-400" />
              <span className="font-data text-xs text-slate-300">Speaking now: {currentSpeaker}</span>
            </div>
          ) : null}

          {playedOnce && !allowReplay ? (
            <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
              <p className="font-body text-xs text-slate-500">In the real test, audio plays once only.</p>
              <button
                onClick={() => setAllowReplay(true)}
                className="font-body text-xs font-medium text-emerald-400 hover:underline"
              >
                Allow replay (practice only)
              </button>
            </div>
          ) : null}

          <p className="font-body mt-3 text-xs text-slate-600">
            Played using your browser's built-in text-to-speech, with a different voice per speaker where your
            browser supports it — not a human recording.
          </p>
        </>
      )}

      <button
        onClick={() => setShowTranscript((s) => !s)}
        className="font-body mt-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-300"
      >
        {showTranscript ? "Hide transcript" : "Show transcript (not available in the real test)"}
      </button>
      {showTranscript ? (
        <div className="mt-2 max-h-56 space-y-2 overflow-y-auto rounded-lg border border-slate-800 bg-slate-900/60 p-3">
          {section.turns.map((t, i) => (
            <p key={i} className="font-body text-xs leading-relaxed text-slate-400">
              <span className="font-data text-emerald-500">{t.speaker}: </span>
              {t.text}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* ============================================================
   QUESTION GROUP RENDERER
   Types used in Listening: completion (form/note/summary),
   mc, matching, short_answer.
   ============================================================ */
function questionRange(questions) {
  const nums = questions.map((q) => q.number);
  const min = Math.min(...nums), max = Math.max(...nums);
  return min === max ? `${min}` : `${min}\u2013${max}`;
}

function officialInstructions(group) {
  const range = questionRange(group.questions);
  switch (group.type) {
    case "mc":
      return `Choose the correct letter, A, B, C or D.\n\nWrite your answers in boxes ${range} on your answer sheet.`;
    case "matching": {
      const lastLetter = group.options[group.options.length - 1].letter;
      return `${group.matchingPrompt || "Match each item to the correct option."}\n\nWrite the correct letter, A\u2013${lastLetter}, in boxes ${range} on your answer sheet.`;
    }
    case "completion":
      return `Complete the ${group.summaryTemplate ? "notes" : "form/sentences"} below.\n\nWrite ${group.wordLimit} for each answer.\n\nWrite your answers in boxes ${range} on your answer sheet.`;
    case "short_answer":
      return `Answer the questions below.\n\nWrite ${group.wordLimit} for each answer.\n\nWrite your answers in boxes ${range} on your answer sheet.`;
    default:
      return "";
  }
}

function QuestionsHeader({ group }) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <div className="font-data rounded bg-slate-800 px-2 py-0.5 text-xs font-bold tracking-wide text-emerald-400">
        Questions {questionRange(group.questions)}
      </div>
    </div>
  );
}

function QuestionRow({ number, children, review, isCorrect }) {
  return (
    <div className="flex items-start gap-3 py-2">
      <div
        className={`font-data mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded text-xs font-bold ${
          review ? (isCorrect ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400") : "bg-slate-800 text-slate-400"
        }`}
      >
        {review ? (isCorrect ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />) : number}
      </div>
      <div className="flex-1">{children}</div>
    </div>
  );
}

function TextAnswer({ value, onChange, review, correct, isCorrect, disabled, placeholder }) {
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

function QuestionGroupRenderer({ group, answers, onAnswerChange, review, resultsById }) {
  const setAns = (id, val) => onAnswerChange(id, val);

  if (group.type === "mc") {
    return (
      <div className="mb-6">
        <QuestionsHeader group={group} />
        <p className="font-body mb-3 whitespace-pre-line text-xs italic leading-relaxed text-slate-500">{officialInstructions(group)}</p>
        {group.questions.map((q) => {
          const r = resultsById ? resultsById[q.id] : null;
          return (
            <QuestionRow key={q.id} number={q.number} review={review} isCorrect={r ? r.correct : false}>
              <p className="font-body mb-1.5 text-sm text-slate-200">{q.prompt}</p>
              <div className="space-y-1">
                {q.options.map((opt) => {
                  const active = answers[q.id] === opt;
                  let cls = "border-slate-800 text-slate-400 hover:border-slate-600";
                  if (active && !review) cls = "border-emerald-500 bg-emerald-500/10 text-emerald-200";
                  if (review) {
                    if (opt === q.correctAnswer) cls = "border-emerald-500 bg-emerald-500/10 text-emerald-200";
                    else if (active) cls = "border-red-500 bg-red-500/10 text-red-200";
                  }
                  return (
                    <button
                      key={opt}
                      disabled={review}
                      onClick={() => setAns(q.id, opt)}
                      className={`font-body block w-full rounded-lg border px-3 py-1.5 text-left text-xs transition ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </QuestionRow>
          );
        })}
      </div>
    );
  }

  if (group.type === "matching") {
    return (
      <div className="mb-6">
        <QuestionsHeader group={group} />
        <p className="font-body mb-3 whitespace-pre-line text-xs italic leading-relaxed text-slate-500">{officialInstructions(group)}</p>
        <div className="mb-3 rounded-lg border border-slate-800 bg-slate-900/60 p-3">
          {group.options.map((opt) => (
            <p key={opt.letter} className="font-body text-xs text-slate-400">
              <span className="font-data text-slate-600">{opt.letter}.</span> {opt.label}
            </p>
          ))}
        </div>
        {group.questions.map((q) => {
          const r = resultsById ? resultsById[q.id] : null;
          return (
            <QuestionRow key={q.id} number={q.number} review={review} isCorrect={r ? r.correct : false}>
              <p className="font-body mb-1.5 text-sm text-slate-200">{q.prompt}</p>
              <select
                value={answers[q.id] || ""}
                onChange={(e) => setAns(q.id, e.target.value)}
                disabled={review}
                className={`font-data rounded-lg border bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none ${
                  review ? (r && r.correct ? "border-emerald-500/60" : "border-red-500/60") : "border-slate-700"
                }`}
              >
                <option value="">— choose —</option>
                {group.options.map((opt) => (
                  <option key={opt.letter} value={opt.letter}>
                    {opt.letter}. {opt.label}
                  </option>
                ))}
              </select>
              {review && r && !r.correct ? (
                <span className="font-body ml-2 text-xs text-emerald-400">
                  Correct: {q.correctAnswer}. {group.options.find((o) => o.letter === q.correctAnswer)?.label}
                </span>
              ) : null}
            </QuestionRow>
          );
        })}
      </div>
    );
  }

  if (group.type === "completion" && group.summaryTemplate) {
    const parts = group.summaryTemplate.split(/(\(\d+\)______)/g);
    return (
      <div className="mb-6">
        <QuestionsHeader group={group} />
        <p className="font-body mb-3 whitespace-pre-line text-xs italic leading-relaxed text-slate-500">{officialInstructions(group)}</p>
        {group.summaryTitle ? <p className="font-body mb-2 text-sm font-semibold text-slate-200">{group.summaryTitle}</p> : null}
        <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-4 font-body text-sm leading-loose text-slate-300">
          {parts.map((part, i) => {
            const m = part.match(/^\((\d+)\)______$/);
            if (!m) return <span key={i}>{part}</span>;
            const num = parseInt(m[1], 10);
            const q = group.questions.find((qq) => qq.number === num);
            if (!q) return <span key={i}>{part}</span>;
            const r = resultsById ? resultsById[q.id] : null;
            return (
              <span key={i} className="mx-1 inline-flex items-center gap-1 align-middle">
                <span className="font-data text-xs text-slate-600">({num})</span>
                <input
                  type="text"
                  value={answers[q.id] || ""}
                  onChange={(e) => setAns(q.id, e.target.value)}
                  disabled={review}
                  className={`font-data inline-block w-28 rounded border bg-slate-950 px-2 py-0.5 text-xs text-slate-100 outline-none focus:border-emerald-500/50 ${
                    review ? (r && r.correct ? "border-emerald-500/60" : "border-red-500/60") : "border-slate-700"
                  }`}
                />
                {review && r && !r.correct ? <span className="font-body text-xs text-emerald-400">({q.acceptableAnswers[0]})</span> : null}
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  if (group.type === "completion" || group.type === "short_answer") {
    return (
      <div className="mb-6">
        <QuestionsHeader group={group} />
        <p className="font-body mb-3 whitespace-pre-line text-xs italic leading-relaxed text-slate-500">{officialInstructions(group)}</p>
        {group.formTitle ? <p className="font-body mb-2 text-sm font-semibold text-slate-200">{group.formTitle}</p> : null}
        {group.questions.map((q) => {
          const r = resultsById ? resultsById[q.id] : null;
          return (
            <QuestionRow key={q.id} number={q.number} review={review} isCorrect={r ? r.correct : false}>
              <p className="font-body mb-1.5 text-sm text-slate-200">{q.prompt}</p>
              <TextAnswer
                value={answers[q.id] || ""}
                onChange={(v) => setAns(q.id, v)}
                review={review}
                correct={q.acceptableAnswers[0]}
                isCorrect={r ? r.correct : false}
                disabled={review}
                placeholder="Type your answer"
              />
            </QuestionRow>
          );
        })}
      </div>
    );
  }

  return null;
}

/* ============================================================
   DATA: LISTENING TEST 1
   ============================================================ */
const T1_S1 = {
  id: "lt1-s1",
  sectionNumber: 1,
  title: "Booking a Hotel Room",
  context: "A woman phones a hotel to enquire about booking rooms for a family wedding.",
  speakers: ["Receptionist", "Caller"],
  turns: [
    { speaker: "Receptionist", text: "Good morning, Lakeside Manor Hotel, this is Emma speaking. How can I help you today?" },
    { speaker: "Caller", text: "Hi, I'd like to enquire about booking some rooms for a family wedding in September." },
    { speaker: "Receptionist", text: "Of course. Do you have a specific date in mind?" },
    { speaker: "Caller", text: "Yes, we're looking at the weekend of the twentieth, so Friday the nineteenth through Sunday the twenty-first." },
    { speaker: "Receptionist", text: "Let me check availability. Yes, we do have rooms free that weekend. How many rooms would you need?" },
    { speaker: "Caller", text: "We're thinking eight double rooms and two family rooms, so ten in total." },
    { speaker: "Receptionist", text: "Great. For a booking of that size, we can offer a group rate. The double rooms are normally one hundred and twenty pounds a night, but for group bookings of eight or more we can bring that down to ninety-five." },
    { speaker: "Caller", text: "That sounds good. And what about the family rooms?" },
    { speaker: "Receptionist", text: "Those are one hundred and sixty-five pounds a night, and unfortunately we can't discount those since they're already our lower-margin rooms." },
    { speaker: "Caller", text: "That's fine. Could you tell me what's included in the price?" },
    { speaker: "Receptionist", text: "Breakfast is included for all guests, and we also have a swimming pool and gym that guests can use free of charge." },
    { speaker: "Caller", text: "Perfect. Is there parking available?" },
    { speaker: "Receptionist", text: "Yes, we have a car park, but I should mention it's not free. It's eight pounds per night per vehicle." },
    { speaker: "Caller", text: "Okay, good to know. Now, could I take your name for the booking? It's Rebecca Sanderson, that's S-A-N-D-E-R-S-O-N." },
    { speaker: "Receptionist", text: "Thank you, Rebecca. And could I get a contact number?" },
    { speaker: "Caller", text: "Sure, it's oh seven nine two, double four, one nine seven zero." },
    { speaker: "Receptionist", text: "Got it. And finally, I'll need a deposit to hold the rooms. That's fifty pounds per room, so five hundred pounds in total, refundable up to two weeks before the stay." },
    { speaker: "Caller", text: "That's fine, I can pay that today by card." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "WEDDING BOOKING FORM",
      questions: [
        { id: "t1s1q1", number: 1, prompt: "Guest surname:", acceptableAnswers: ["sanderson"] },
        { id: "t1s1q2", number: 2, prompt: "Check-in date: Friday the", acceptableAnswers: ["19th", "nineteenth", "19"] },
        { id: "t1s1q3", number: 3, prompt: "Number of double rooms needed:", acceptableAnswers: ["8", "eight"] },
        { id: "t1s1q4", number: 4, prompt: "Group rate per double room: £", acceptableAnswers: ["95", "ninety-five"] },
        { id: "t1s1q5", number: 5, prompt: "Family room rate per night: £", acceptableAnswers: ["165", "one hundred and sixty-five"] },
        { id: "t1s1q6", number: 6, prompt: "Included free with the stay (besides breakfast):", acceptableAnswers: ["pool and gym", "swimming pool and gym", "pool", "swimming pool"] },
        { id: "t1s1q7", number: 7, prompt: "Car park cost per vehicle per night: £", acceptableAnswers: ["8", "eight"] },
        { id: "t1s1q8", number: 8, prompt: "Contact phone number:", acceptableAnswers: ["07924419970", "0792 441 9970", "0792441970"] },
        { id: "t1s1q9", number: 9, prompt: "Deposit required per room: £", acceptableAnswers: ["50", "fifty"] },
        { id: "t1s1q10", number: 10, prompt: "Total deposit needed: £", acceptableAnswers: ["500", "five hundred"] },
      ],
    },
  ],
};

const T1_S2 = {
  id: "lt1-s2",
  sectionNumber: 2,
  title: "Riverside Leisure Centre Information",
  context: "A presenter gives an information session about a new leisure centre opening to the public.",
  speakers: ["Presenter"],
  turns: [
    { speaker: "Presenter", text: "Good evening, everyone, and welcome to this information session about the new Riverside Leisure Centre, which is opening to the public next month." },
    { speaker: "Presenter", text: "The centre spans three floors. On the ground floor, you'll find the main swimming pool, which is twenty-five metres long, as well as a smaller teaching pool for children and beginners. Also on the ground floor is the reception area and a café that will be open from seven in the morning until nine at night." },
    { speaker: "Presenter", text: "Moving up to the first floor, that's where the gym is located, along with two studios used for fitness classes such as yoga and spin cycling. The first floor also has our new climbing wall, which at twelve metres is the tallest in the region." },
    { speaker: "Presenter", text: "On the second floor, you'll find four badminton courts and a smaller multi-purpose hall that can be used for basketball or indoor football." },
    { speaker: "Presenter", text: "In terms of membership, we're offering three types. The standard membership costs thirty-two pounds a month and gives access to the pool and gym only. The premium membership is forty-five pounds a month and includes everything in standard, plus the fitness classes and climbing wall. And for families, we have a family membership at seventy-eight pounds a month, which covers two adults and up to three children, and includes full premium access for everyone." },
    { speaker: "Presenter", text: "Opening hours will be six a.m. to ten p.m. on weekdays, and eight a.m. to eight p.m. on weekends." },
    { speaker: "Presenter", text: "One important note: the climbing wall requires a separate short induction session before first use, and that needs to be booked at least two days in advance. Parking is available on site, and it's free for the first two hours, after which it's two pounds an hour." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which floor is each facility located on?",
      options: [
        { letter: "A", label: "Ground floor" },
        { letter: "B", label: "First floor" },
        { letter: "C", label: "Second floor" },
      ],
      questions: [
        { id: "t1s2q11", number: 11, prompt: "Swimming pool", correctAnswer: "A" },
        { id: "t1s2q12", number: 12, prompt: "Climbing wall", correctAnswer: "B" },
        { id: "t1s2q13", number: 13, prompt: "Badminton courts", correctAnswer: "C" },
        { id: "t1s2q14", number: 14, prompt: "Fitness studios", correctAnswer: "B" },
        { id: "t1s2q15", number: 15, prompt: "Café", correctAnswer: "A" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t1s2q16", number: 16, prompt: "What is the length of the main swimming pool?", options: ["20 metres", "25 metres", "30 metres", "50 metres"], correctAnswer: "25 metres" },
        { id: "t1s2q17", number: 17, prompt: "What does the standard membership include?", options: ["pool and gym only", "pool, gym and classes", "everything", "climbing wall only"], correctAnswer: "pool and gym only" },
        { id: "t1s2q18", number: 18, prompt: "How much is the family membership per month?", options: ["£32", "£45", "£78", "£110"], correctAnswer: "£78" },
        { id: "t1s2q19", number: 19, prompt: "What must be booked at least two days in advance?", options: ["badminton courts", "climbing wall induction", "fitness classes", "parking"], correctAnswer: "climbing wall induction" },
        { id: "t1s2q20", number: 20, prompt: "How much is parking after the first two free hours?", options: ["£1 an hour", "£2 an hour", "£3 an hour", "free all day"], correctAnswer: "£2 an hour" },
      ],
    },
  ],
};

const T1_S3 = {
  id: "lt1-s3",
  sectionNumber: 3,
  title: "Renewable Energy Group Project",
  context: "Two university students, Tom and Priya, discuss their plan for a renewable energy group project.",
  speakers: ["Tom", "Priya"],
  turns: [
    { speaker: "Tom", text: "Hi Priya, thanks for meeting. I wanted to go over our plan for the renewable energy project before we submit the proposal." },
    { speaker: "Priya", text: "Sure, I've been thinking about it too. I think we should focus on comparing solar and wind power for our local region specifically, rather than trying to cover every renewable source." },
    { speaker: "Tom", text: "That makes sense, it'll keep the scope manageable. Should we include a case study, or keep it more theoretical?" },
    { speaker: "Priya", text: "I think a case study would strengthen it a lot. Actually, I found a real solar farm about twenty miles from campus. I think we could contact them for an interview." },
    { speaker: "Tom", text: "That's a great idea. Who should reach out to them, you or me?" },
    { speaker: "Priya", text: "I can do that since I already found the contact. Could you handle the literature review instead?" },
    { speaker: "Tom", text: "Yeah, I can do that. I'll focus on finding at least eight academic sources comparing the efficiency of solar versus wind in different climates." },
    { speaker: "Priya", text: "Perfect. What about the data analysis section? That's the part I'm least confident about." },
    { speaker: "Tom", text: "I've actually done a statistics module, so I'm happy to take that on, if you don't mind writing up the introduction and conclusion." },
    { speaker: "Priya", text: "That works well for me. When's our first draft due?" },
    { speaker: "Tom", text: "The professor said two weeks before the final deadline, so that would be the fourteenth of next month." },
    { speaker: "Priya", text: "Okay, and should we meet again before then?" },
    { speaker: "Tom", text: "Definitely. Let's meet again in one week to check progress, maybe Thursday afternoon?" },
    { speaker: "Priya", text: "Thursday works. Oh, and one more thing, we need to book a room for our final presentation. I heard the seminar rooms fill up fast." },
    { speaker: "Tom", text: "Good point, I'll email the department today to reserve one." },
    { speaker: "Priya", text: "Great, and don't forget we need a printed poster as well as the slides. The professor mentioned that in the last lecture." },
    { speaker: "Tom", text: "Right, I'll add that to our task list." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t1s3q21", number: 21, prompt: "What will the project focus on comparing?", options: ["solar and wind power", "all renewable sources", "wind and hydro power", "nuclear and solar power"], correctAnswer: "solar and wind power" },
        { id: "t1s3q22", number: 22, prompt: "How far is the solar farm from campus?", options: ["10 miles", "20 miles", "30 miles", "50 miles"], correctAnswer: "20 miles" },
        { id: "t1s3q23", number: 23, prompt: "How many academic sources does Tom plan to find?", options: ["five", "six", "eight", "ten"], correctAnswer: "eight" },
        { id: "t1s3q24", number: 24, prompt: "When is the first draft due?", options: ["one week before the deadline", "two weeks before the deadline", "on the deadline", "one month before the deadline"], correctAnswer: "two weeks before the deadline" },
        { id: "t1s3q25", number: 25, prompt: "What does the professor require in addition to slides?", options: ["a video", "a printed poster", "a written report", "a group photo"], correctAnswer: "a printed poster" },
      ],
    },
    {
      type: "matching",
      matchingPrompt: "Who will be responsible for each task?",
      options: [
        { letter: "A", label: "Tom" },
        { letter: "B", label: "Priya" },
      ],
      questions: [
        { id: "t1s3q26", number: 26, prompt: "Contacting the solar farm", correctAnswer: "B" },
        { id: "t1s3q27", number: 27, prompt: "Literature review", correctAnswer: "A" },
        { id: "t1s3q28", number: 28, prompt: "Data analysis", correctAnswer: "A" },
        { id: "t1s3q29", number: 29, prompt: "Introduction and conclusion", correctAnswer: "B" },
        { id: "t1s3q30", number: 30, prompt: "Booking the seminar room", correctAnswer: "A" },
      ],
    },
  ],
};

const T1_S4 = {
  id: "lt1-s4",
  sectionNumber: 4,
  title: "The Science of Tides",
  context: "A lecturer explains how ocean tides are influenced by the Moon and Sun.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Good morning. Today I want to talk about ocean tides, and specifically how they're influenced by the Moon and, to a lesser extent, the Sun." },
    { speaker: "Lecturer", text: "Tides are caused primarily by the gravitational pull of the Moon on Earth's oceans. Because the Moon's gravity is stronger on the side of the Earth facing it, water is pulled slightly toward the Moon, creating a bulge." },
    { speaker: "Lecturer", text: "Interestingly, there's also a second bulge on the opposite side of the Earth. This happens because of what's called inertia. The water on the far side is essentially left behind as the Earth itself is pulled slightly toward the Moon." },
    { speaker: "Lecturer", text: "These two bulges are why most coastal locations experience two high tides and two low tides approximately every twenty-four hours and fifty minutes. That extra fifty minutes accounts for the Moon's own orbit around the Earth." },
    { speaker: "Lecturer", text: "Now, the Sun also exerts a gravitational pull on the oceans, though its effect is only about half as strong as the Moon's, mainly because the Sun, despite being far more massive, is also very much farther away." },
    { speaker: "Lecturer", text: "When the Sun, Moon and Earth align, which happens during a full moon and a new moon, their combined gravitational pull produces what's called a spring tide. These are the highest high tides and lowest low tides of the month. The term spring here has nothing to do with the season, by the way. It comes from an old English word meaning to spring up, or jump." },
    { speaker: "Lecturer", text: "When the Sun and Moon are at right angles to each other, which happens during the first and last quarter moon phases, their gravitational effects partly cancel out, producing what's called a neap tide. These have a smaller difference between high and low water." },
    { speaker: "Lecturer", text: "Tidal range, the difference in height between high and low tide, varies enormously by location. The Bay of Fundy in Canada has the largest tidal range in the world, sometimes over fifteen metres. This variation depends on local coastline shape, sea floor depth, and even the width of bays and inlets, which can amplify or dampen the tidal effect considerably." },
    { speaker: "Lecturer", text: "Understanding tides isn't just academic. It matters hugely for shipping, coastal engineering, and increasingly, for renewable energy, since some countries are now investing in tidal power stations that generate electricity from the predictable rise and fall of the tides." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: How Tides Work",
      summaryTemplate: "Tides are caused mainly by the gravitational pull of the (31)______ on Earth's oceans. A second tidal bulge forms on the far side of the Earth due to (32)______. Most coastal areas experience two high and two low tides roughly every 24 hours and (33)______ minutes. The Sun's tidal effect is about (34)______ as strong as the Moon's. When the Sun, Moon and Earth align during a full or new moon, the result is a (35)______ tide, the highest and lowest tides of the month. When the Sun and Moon are at right angles during quarter moon phases, the result is a (36)______ tide. The (37)______ in Canada has the largest tidal range in the world, at times over (38)______ metres. Tidal range is affected by coastline shape, sea floor depth, and the width of (39)______. Some countries now use tidal power stations to generate (40)______ from the tides.",
      questions: [
        { id: "t1s4q31", number: 31, acceptableAnswers: ["moon"] },
        { id: "t1s4q32", number: 32, acceptableAnswers: ["inertia"] },
        { id: "t1s4q33", number: 33, acceptableAnswers: ["fifty", "50"] },
        { id: "t1s4q34", number: 34, acceptableAnswers: ["half"] },
        { id: "t1s4q35", number: 35, acceptableAnswers: ["spring"] },
        { id: "t1s4q36", number: 36, acceptableAnswers: ["neap"] },
        { id: "t1s4q37", number: 37, acceptableAnswers: ["bay of fundy", "Bay of Fundy"] },
        { id: "t1s4q38", number: 38, acceptableAnswers: ["fifteen", "15"] },
        { id: "t1s4q39", number: 39, acceptableAnswers: ["bays", "bays and inlets"] },
        { id: "t1s4q40", number: 40, acceptableAnswers: ["electricity"] },
      ],
    },
  ],
};

const LISTENING_TEST_1 = { id: "ltest-1", number: 1, sections: [T1_S1, T1_S2, T1_S3, T1_S4] };

/* ============================================================
   DATA: LISTENING TEST 2
   ============================================================ */
const T2_S1 = {
  id: "lt2-s1",
  sectionNumber: 1,
  title: "Car Rental Enquiry",
  context: "A man phones a car rental company to enquire about hiring a car for a road trip.",
  speakers: ["Agent", "Caller"],
  turns: [
    { speaker: "Agent", text: "Good afternoon, Coastal Car Rentals, this is Daniel. How can I help?" },
    { speaker: "Caller", text: "Hi, I'd like to rent a car for a road trip next month. Could you tell me what's available?" },
    { speaker: "Agent", text: "Sure. What dates are you thinking of, and how many days would you need the car?" },
    { speaker: "Caller", text: "We'd need it from the third to the tenth of next month, so that's seven days in total." },
    { speaker: "Agent", text: "Great, and how many people will be travelling?" },
    { speaker: "Caller", text: "There will be four of us, plus quite a bit of luggage, so we'll need something reasonably spacious." },
    { speaker: "Agent", text: "In that case, I'd recommend our mid-size SUV. That's forty-two pounds a day, or we also have a larger seven-seater for fifty-eight pounds a day if you'd prefer extra room." },
    { speaker: "Caller", text: "The SUV should be fine for four of us. Does that price include insurance?" },
    { speaker: "Agent", text: "Basic insurance is included, but I'd strongly recommend the full cover option, which is an extra twelve pounds a day and covers any damage excess." },
    { speaker: "Caller", text: "Okay, let's add that. What about mileage? Is there a limit?" },
    { speaker: "Agent", text: "Yes, it's two hundred miles per day included, and after that it's twenty-five pence per additional mile." },
    { speaker: "Caller", text: "That should be more than enough for us. Can I collect the car from the airport?" },
    { speaker: "Agent", text: "Yes, we have a desk at the airport, though there's a small collection fee of fifteen pounds for airport pickups." },
    { speaker: "Caller", text: "That's fine. Could I get your booking reference system going? My name is Marcus Webb, that's W-E-B-B." },
    { speaker: "Agent", text: "Thank you, Marcus. And a contact email address?" },
    { speaker: "Caller", text: "It's marcus dot webb, all one word, at fastmail dot com." },
    { speaker: "Agent", text: "Perfect. I'll also need a UK driving licence number, and a security deposit of two hundred pounds will be held on your card at collection, though this is released after the car is returned undamaged." },
    { speaker: "Caller", text: "Understood, I'll have my licence ready." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "CAR RENTAL BOOKING FORM",
      questions: [
        { id: "t2s1q1", number: 1, prompt: "Rental duration:", acceptableAnswers: ["7 days", "seven days"] },
        { id: "t2s1q2", number: 2, prompt: "Number of travellers:", acceptableAnswers: ["4", "four"] },
        { id: "t2s1q3", number: 3, prompt: "Recommended vehicle:", acceptableAnswers: ["mid-size suv", "suv"] },
        { id: "t2s1q4", number: 4, prompt: "Daily rate for SUV: £", acceptableAnswers: ["42", "forty-two"] },
        { id: "t2s1q5", number: 5, prompt: "Full insurance cover cost per day: £", acceptableAnswers: ["12", "twelve"] },
        { id: "t2s1q6", number: 6, prompt: "Included daily mileage:", acceptableAnswers: ["200 miles", "two hundred miles"] },
        { id: "t2s1q7", number: 7, prompt: "Cost per additional mile:", acceptableAnswers: ["25 pence", "25p", "twenty-five pence"] },
        { id: "t2s1q8", number: 8, prompt: "Airport collection fee: £", acceptableAnswers: ["15", "fifteen"] },
        { id: "t2s1q9", number: 9, prompt: "Customer surname:", acceptableAnswers: ["webb"] },
        { id: "t2s1q10", number: 10, prompt: "Security deposit: £", acceptableAnswers: ["200", "two hundred"] },
      ],
    },
  ],
};

const T2_S2 = {
  id: "lt2-s2",
  sectionNumber: 2,
  title: "Botanical Garden Tour Introduction",
  context: "A guide introduces visitors to the layout and features of a botanical garden.",
  speakers: ["Guide"],
  turns: [
    { speaker: "Guide", text: "Welcome, everyone, to Fairview Botanical Gardens. Before we begin the tour, let me give you a quick overview of the site so you know your way around." },
    { speaker: "Guide", text: "The gardens are divided into four main sections. Right behind us, near the main entrance, is the Rose Garden, which is at its best in June and July." },
    { speaker: "Guide", text: "If you continue north from the entrance, you'll reach the Tropical Glasshouse, which is kept at a constant twenty-four degrees and houses several rare orchid species." },
    { speaker: "Guide", text: "To the east of the glasshouse is the Herb Garden, which is organised by traditional use, so you'll find sections for culinary herbs, medicinal plants, and dye plants." },
    { speaker: "Guide", text: "And finally, in the far south of the gardens, past the lake, you'll find the Woodland Trail, a shaded walking path that's particularly popular in autumn when the leaves change colour." },
    { speaker: "Guide", text: "In terms of facilities, there's a gift shop and café near the main entrance, and toilets are located both there and at the far end of the Woodland Trail." },
    { speaker: "Guide", text: "The gardens are open daily from nine until five, except during winter, when we close an hour earlier, at four." },
    { speaker: "Guide", text: "Standard admission is nine pounds fifty for adults, but I should mention that on Wednesdays, admission is reduced to six pounds for everyone, so that's a good day to plan a return visit." },
    { speaker: "Guide", text: "We also run guided tours like this one three times a day, at ten, one, and three, and they last approximately ninety minutes." },
    { speaker: "Guide", text: "One last thing: photography is welcome everywhere except inside the glasshouse, where flash photography can disturb the delicate humidity-sensitive plants." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which section of the garden is each feature associated with?",
      options: [
        { letter: "A", label: "Rose Garden" },
        { letter: "B", label: "Tropical Glasshouse" },
        { letter: "C", label: "Herb Garden" },
        { letter: "D", label: "Woodland Trail" },
      ],
      questions: [
        { id: "t2s2q11", number: 11, prompt: "Best visited in June and July", correctAnswer: "A" },
        { id: "t2s2q12", number: 12, prompt: "Kept at a constant temperature", correctAnswer: "B" },
        { id: "t2s2q13", number: 13, prompt: "Organised by traditional plant use", correctAnswer: "C" },
        { id: "t2s2q14", number: 14, prompt: "Popular in autumn", correctAnswer: "D" },
        { id: "t2s2q15", number: 15, prompt: "Located past the lake", correctAnswer: "D" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t2s2q16", number: 16, prompt: "The Tropical Glasshouse is kept at what temperature?", options: ["18 degrees", "20 degrees", "24 degrees", "30 degrees"], correctAnswer: "24 degrees" },
        { id: "t2s2q17", number: 17, prompt: "In winter, the gardens close at", options: ["3pm", "4pm", "5pm", "6pm"], correctAnswer: "4pm" },
        { id: "t2s2q18", number: 18, prompt: "What is the admission price on Wednesdays?", options: ["£6", "£7.50", "£9.50", "free"], correctAnswer: "£6" },
        { id: "t2s2q19", number: 19, prompt: "How long do the guided tours last?", options: ["30 minutes", "60 minutes", "90 minutes", "120 minutes"], correctAnswer: "90 minutes" },
        { id: "t2s2q20", number: 20, prompt: "Where is flash photography not allowed?", options: ["the Rose Garden", "the Tropical Glasshouse", "the Herb Garden", "the Woodland Trail"], correctAnswer: "the Tropical Glasshouse" },
      ],
    },
  ],
};

const T2_S3 = {
  id: "lt2-s3",
  sectionNumber: 3,
  title: "Planning a Fieldwork Trip",
  context: "Two students, Anna and Ben, plan a fieldwork trip for their geography course.",
  speakers: ["Anna", "Ben"],
  turns: [
    { speaker: "Anna", text: "Hi Ben, have you had a chance to look at the fieldwork options for our coastal geography module?" },
    { speaker: "Ben", text: "Yes, I think the two strongest options are the estuary site and the cliff erosion site. What do you think?" },
    { speaker: "Anna", text: "I'd lean toward the estuary site. It's closer, and I think it gives us more measurable data for the erosion patterns we're studying." },
    { speaker: "Ben", text: "That's a fair point, but the cliff site has better historical data available for comparison, since the university has been monitoring it for over a decade." },
    { speaker: "Anna", text: "True. Maybe we should ask Dr. Ahmed which one fits our specific research question better." },
    { speaker: "Ben", text: "Good idea. I'll email her today. In the meantime, should we start preparing the equipment list?" },
    { speaker: "Anna", text: "Yes, I think we'll need a tide gauge, sediment samples, and a decent camera for photographic documentation." },
    { speaker: "Ben", text: "I can borrow a tide gauge from the department, but we might need to buy sample bags ourselves." },
    { speaker: "Anna", text: "That's fine, I don't think they're expensive. What about transport? Is the department providing a minibus?" },
    { speaker: "Ben", text: "I checked, and yes, they can provide one, but we need to submit a request at least ten days before the trip." },
    { speaker: "Anna", text: "Okay, let's aim to confirm our site by Friday so we have enough time." },
    { speaker: "Ben", text: "Agreed. Also, don't forget we need risk assessment forms signed before we're allowed to go." },
    { speaker: "Anna", text: "Right, I'll download those forms tonight and we can fill them in together tomorrow." },
    { speaker: "Ben", text: "Sounds good. And I think we're required to bring at least one first aid kit per group as well." },
    { speaker: "Anna", text: "I'll check with the department office about borrowing one." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t2s3q21", number: 21, prompt: "Which two fieldwork sites are being considered?", options: ["estuary and cliff erosion sites", "beach and forest sites", "river and mountain sites", "urban and rural sites"], correctAnswer: "estuary and cliff erosion sites" },
        { id: "t2s3q22", number: 22, prompt: "Why does Anna prefer the estuary site?", options: ["it has better historical data", "it is closer and gives more measurable data", "it is cheaper to visit", "it has better weather"], correctAnswer: "it is closer and gives more measurable data" },
        { id: "t2s3q23", number: 23, prompt: "What advantage does the cliff site have?", options: ["it is closer", "over a decade of historical monitoring data", "better weather conditions", "easier access"], correctAnswer: "over a decade of historical monitoring data" },
        { id: "t2s3q24", number: 24, prompt: "How many days before the trip must a minibus be requested?", options: ["5 days", "7 days", "10 days", "14 days"], correctAnswer: "10 days" },
        { id: "t2s3q25", number: 25, prompt: "By when do they want to confirm the site?", options: ["Monday", "Wednesday", "Friday", "Sunday"], correctAnswer: "Friday" },
      ],
    },
    {
      type: "matching",
      matchingPrompt: "Who will be responsible for each task?",
      options: [
        { letter: "A", label: "Anna" },
        { letter: "B", label: "Ben" },
      ],
      questions: [
        { id: "t2s3q26", number: 26, prompt: "Emailing Dr. Ahmed", correctAnswer: "B" },
        { id: "t2s3q27", number: 27, prompt: "Downloading risk assessment forms", correctAnswer: "A" },
        { id: "t2s3q28", number: 28, prompt: "Checking about a first aid kit", correctAnswer: "A" },
        { id: "t2s3q29", number: 29, prompt: "Requesting the minibus", correctAnswer: "B" },
        { id: "t2s3q30", number: 30, prompt: "Borrowing the tide gauge", correctAnswer: "B" },
      ],
    },
  ],
};

const T2_S4 = {
  id: "lt2-s4",
  sectionNumber: 4,
  title: "The History and Design of Skyscrapers",
  context: "A lecturer discusses the historical development and engineering of skyscrapers.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "This morning I want to look at the history of the skyscraper, a building type that fundamentally changed how cities grew." },
    { speaker: "Lecturer", text: "The first buildings widely considered true skyscrapers appeared in Chicago in the eighteen eighties, following the city's great fire of eighteen seventy-one, which had destroyed much of the original wooden city centre." },
    { speaker: "Lecturer", text: "Two key technologies made tall buildings genuinely practical. The first was the safety elevator, developed by Elisha Otis, which included a mechanism to prevent the car from falling even if the supporting cable snapped." },
    { speaker: "Lecturer", text: "The second was the steel frame construction method, which allowed a building's weight to be supported by an internal steel skeleton rather than relying on increasingly thick masonry walls, which became impractical beyond a certain height." },
    { speaker: "Lecturer", text: "New York soon overtook Chicago as the centre of skyscraper construction, driven partly by intense competition between developers. This period is often called the skyscraper race, culminating in the completion of the Empire State Building in nineteen thirty-one." },
    { speaker: "Lecturer", text: "The Empire State Building held the title of the world's tallest building for nearly forty years, an unusually long reign compared to more recent decades, where the record has changed hands far more frequently." },
    { speaker: "Lecturer", text: "Modern skyscraper design has been shaped considerably by advances in materials science, particularly high-strength concrete and improved steel alloys, as well as by computer modelling, which allows engineers to predict how a building will respond to wind loads and, in earthquake-prone regions, seismic activity." },
    { speaker: "Lecturer", text: "One particularly interesting modern engineering challenge is managing what's called building sway, the natural movement of a tall structure in strong wind. Engineers now often install a tuned mass damper, essentially a huge counterweight near the top of the building that shifts to counteract movement and improve occupant comfort." },
    { speaker: "Lecturer", text: "Looking ahead, sustainability has become a central design consideration, with modern skyscrapers increasingly incorporating features such as double-skin facades for insulation, and vertical gardens intended to improve air quality and reduce a building's overall environmental footprint." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: Skyscraper History and Engineering",
      summaryTemplate: "The first true skyscrapers appeared in Chicago in the 1880s, after the city's great (31)______ of 1871. Two technologies made tall buildings practical: the safety (32)______, developed by Elisha Otis, and steel (33)______ construction, which replaced thick masonry walls. New York later overtook Chicago, in a period often called the skyscraper (34)______, culminating in the Empire State Building in 1931. That building held the title of world's tallest for nearly (35)______ years. Modern design has been shaped by materials science and computer (36)______, which predicts how buildings respond to wind and seismic activity. Engineers manage building sway using a tuned mass (37)______, a large counterweight near the top of the building. Modern skyscrapers increasingly use double-skin (38)______ for insulation and vertical (39)______ to improve air quality and reduce environmental (40)______.",
      questions: [
        { id: "t2s4q31", number: 31, acceptableAnswers: ["fire"] },
        { id: "t2s4q32", number: 32, acceptableAnswers: ["elevator"] },
        { id: "t2s4q33", number: 33, acceptableAnswers: ["frame"] },
        { id: "t2s4q34", number: 34, acceptableAnswers: ["race"] },
        { id: "t2s4q35", number: 35, acceptableAnswers: ["forty", "40"] },
        { id: "t2s4q36", number: 36, acceptableAnswers: ["modelling", "modeling"] },
        { id: "t2s4q37", number: 37, acceptableAnswers: ["damper"] },
        { id: "t2s4q38", number: 38, acceptableAnswers: ["facades"] },
        { id: "t2s4q39", number: 39, acceptableAnswers: ["gardens"] },
        { id: "t2s4q40", number: 40, acceptableAnswers: ["footprint"] },
      ],
    },
  ],
};

const LISTENING_TEST_2 = { id: "ltest-2", number: 2, sections: [T2_S1, T2_S2, T2_S3, T2_S4] };

/* ============================================================
   DATA: LISTENING TEST 3
   ============================================================ */
const T3_S1 = {
  id: "lt3-s1",
  sectionNumber: 1,
  title: "Signing Up for Cooking Classes",
  context: "A woman phones a community centre to sign up for evening cooking classes.",
  speakers: ["Staff", "Caller"],
  turns: [
    { speaker: "Staff", text: "Hello, Greenfield Community Centre, this is Laura." },
    { speaker: "Caller", text: "Hi, I saw a flyer about evening cooking classes and I'd like to find out more." },
    { speaker: "Staff", text: "Of course. We're currently running two courses: an Italian cooking course and an Asian cuisine course. Which one interests you?" },
    { speaker: "Caller", text: "I think the Asian cuisine one sounds great." },
    { speaker: "Staff", text: "Good choice. That course runs for six weeks, every Tuesday evening from seven until nine." },
    { speaker: "Caller", text: "And when does it start?" },
    { speaker: "Staff", text: "The next intake starts on the fourth of next month." },
    { speaker: "Caller", text: "Great, and how much does it cost?" },
    { speaker: "Staff", text: "It's ninety pounds for the full six weeks, which includes all ingredients. If you book with a friend, we also offer a ten percent discount for both of you." },
    { speaker: "Caller", text: "That's helpful, I might bring a friend along. Do I need to bring anything myself?" },
    { speaker: "Staff", text: "Just an apron and a container to take your food home in. Everything else is provided." },
    { speaker: "Caller", text: "Perfect. Is there a maximum class size?" },
    { speaker: "Staff", text: "Yes, we cap it at twelve people to make sure everyone gets enough attention from the instructor." },
    { speaker: "Caller", text: "Good to know. Could I book a place now?" },
    { speaker: "Staff", text: "Sure, could I take your name?" },
    { speaker: "Caller", text: "It's Chloe Bennett, that's B-E-N-N-E-T-T." },
    { speaker: "Staff", text: "Thank you, Chloe. And an email address for confirmation?" },
    { speaker: "Caller", text: "It's chloe dot bennett nine two, at outlook dot com." },
    { speaker: "Staff", text: "Got it. And finally, do you have any dietary requirements or allergies I should note for the instructor?" },
    { speaker: "Caller", text: "Yes, I'm allergic to peanuts, so please note that." },
    { speaker: "Staff", text: "Noted. I'll make sure the instructor is aware. That's everything, your place is confirmed." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "COOKING CLASS REGISTRATION FORM",
      questions: [
        { id: "t3s1q1", number: 1, prompt: "Course chosen:", acceptableAnswers: ["asian cuisine", "asian cuisine course"] },
        { id: "t3s1q2", number: 2, prompt: "Course length:", acceptableAnswers: ["6 weeks", "six weeks"] },
        { id: "t3s1q3", number: 3, prompt: "Day and time of class: Tuesdays,", acceptableAnswers: ["7-9pm", "7 to 9pm", "seven to nine"] },
        { id: "t3s1q4", number: 4, prompt: "Course fee: £", acceptableAnswers: ["90", "ninety"] },
        { id: "t3s1q5", number: 5, prompt: "Discount for booking with a friend:", acceptableAnswers: ["10%", "ten percent"] },
        { id: "t3s1q6", number: 6, prompt: "Items to bring: an apron and a", acceptableAnswers: ["container"] },
        { id: "t3s1q7", number: 7, prompt: "Maximum class size:", acceptableAnswers: ["12", "twelve"] },
        { id: "t3s1q8", number: 8, prompt: "Customer surname:", acceptableAnswers: ["bennett"] },
        { id: "t3s1q9", number: 9, prompt: "Allergy noted:", acceptableAnswers: ["peanuts", "peanut"] },
        { id: "t3s1q10", number: 10, prompt: "Course start date: the", acceptableAnswers: ["4th", "fourth", "4"] },
      ],
    },
  ],
};

const T3_S2 = {
  id: "lt3-s2",
  sectionNumber: 2,
  title: "New Employee Orientation",
  context: "A manager gives an orientation talk to new employees at a company.",
  speakers: ["Manager"],
  turns: [
    { speaker: "Manager", text: "Good morning, everyone, and welcome to Hartley Consulting. I'm going to run through some key information before you start on your teams tomorrow." },
    { speaker: "Manager", text: "The office is spread across three floors. The ground floor has reception, the main meeting rooms, and our client-facing lounge area." },
    { speaker: "Manager", text: "The second floor is where most of you will be sitting, along with the main kitchen and break area." },
    { speaker: "Manager", text: "The third floor houses the finance and HR departments, as well as a smaller quiet room for focused work or private calls." },
    { speaker: "Manager", text: "In terms of your first week, Monday is dedicated to IT setup and building access, so please bring photo identification for your security pass." },
    { speaker: "Manager", text: "Tuesday and Wednesday will involve compliance and company policy training, which is compulsory for all new starters regardless of department." },
    { speaker: "Manager", text: "Thursday, you'll meet your direct manager and begin shadowing your team, and Friday afternoon, we host a welcome lunch for all new joiners, which is entirely optional but I'd really encourage you to attend." },
    { speaker: "Manager", text: "Regarding working hours, our core hours are ten until four, meaning you need to be present during that window, but you can flex your start and end time between eight and six." },
    { speaker: "Manager", text: "For holiday, you're entitled to twenty-five days a year, plus public holidays, and requests should be submitted at least two weeks in advance through the online system." },
    { speaker: "Manager", text: "One last thing: our dress code is smart casual, except on days when you have a client meeting, in which case formal business attire is expected." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which floor is each of the following located on?",
      options: [
        { letter: "A", label: "Ground floor" },
        { letter: "B", label: "Second floor" },
        { letter: "C", label: "Third floor" },
      ],
      questions: [
        { id: "t3s2q11", number: 11, prompt: "Reception", correctAnswer: "A" },
        { id: "t3s2q12", number: 12, prompt: "Main kitchen", correctAnswer: "B" },
        { id: "t3s2q13", number: 13, prompt: "HR department", correctAnswer: "C" },
        { id: "t3s2q14", number: 14, prompt: "Quiet room", correctAnswer: "C" },
        { id: "t3s2q15", number: 15, prompt: "Client lounge", correctAnswer: "A" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t3s2q16", number: 16, prompt: "What should new employees bring on Monday?", options: ["a laptop", "photo identification", "a signed contract", "lunch"], correctAnswer: "photo identification" },
        { id: "t3s2q17", number: 17, prompt: "What happens Tuesday and Wednesday?", options: ["team shadowing", "compliance and policy training", "the welcome lunch", "IT setup"], correctAnswer: "compliance and policy training" },
        { id: "t3s2q18", number: 18, prompt: "What are the core working hours?", options: ["8am to 6pm", "9am to 5pm", "10am to 4pm", "7am to 3pm"], correctAnswer: "10am to 4pm" },
        { id: "t3s2q19", number: 19, prompt: "How many days of holiday are employees entitled to?", options: ["20 days", "22 days", "25 days", "30 days"], correctAnswer: "25 days" },
        { id: "t3s2q20", number: 20, prompt: "When is formal business attire required?", options: ["every Friday", "during client meetings", "the first week only", "never"], correctAnswer: "during client meetings" },
      ],
    },
  ],
};

const T3_S3 = {
  id: "lt3-s3",
  sectionNumber: 3,
  title: "Choosing Elective Courses",
  context: "A student, Sam, meets with an academic advisor, Dr. Reyes, to discuss elective course choices.",
  speakers: ["Dr. Reyes", "Sam"],
  turns: [
    { speaker: "Dr. Reyes", text: "Come in, Sam. So, you wanted to talk through your elective options for next semester?" },
    { speaker: "Sam", text: "Yes, I'm torn between a data science elective and a public speaking elective." },
    { speaker: "Dr. Reyes", text: "Both are useful, but they serve quite different purposes. What's driving your interest in each?" },
    { speaker: "Sam", text: "I think data science could help with my dissertation next year, since I'll be handling a lot of survey data." },
    { speaker: "Dr. Reyes", text: "That's a strong practical reason. And the public speaking course?" },
    { speaker: "Sam", text: "Honestly, I just find presenting quite stressful, and I thought it might help build confidence." },
    { speaker: "Dr. Reyes", text: "That's a valid reason too, though I'd note the data science course has a much heavier weekly workload, around six hours outside class, compared to about two hours for public speaking." },
    { speaker: "Sam", text: "That's good to know, my schedule is already fairly packed this semester." },
    { speaker: "Dr. Reyes", text: "Given that, and given your dissertation timeline, I'd lean toward recommending the data science course, but ultimately it's your decision." },
    { speaker: "Sam", text: "I think you're right, I'll go with data science then." },
    { speaker: "Dr. Reyes", text: "Good choice. You'll need to register by the fifteenth, and I'd also recommend attending the optional orientation session the week before term starts." },
    { speaker: "Sam", text: "I'll make sure to attend that. Is there any required reading before the course begins?" },
    { speaker: "Dr. Reyes", text: "Yes, there's a short introductory chapter the lecturer will email out, probably around a week before term." },
    { speaker: "Sam", text: "Great, I'll look out for that. Thank you for your help." },
    { speaker: "Dr. Reyes", text: "You're welcome. Feel free to come back if you have any more questions before registration closes." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t3s3q21", number: 21, prompt: "Which elective does Sam decide to take?", options: ["data science", "public speaking", "both", "neither"], correctAnswer: "data science" },
        { id: "t3s3q22", number: 22, prompt: "Why was Sam initially interested in data science?", options: ["it sounds interesting", "it could help with the dissertation", "friends are taking it", "it has a light workload"], correctAnswer: "it could help with the dissertation" },
        { id: "t3s3q23", number: 23, prompt: "Why was Sam interested in public speaking?", options: ["to build confidence presenting", "for the dissertation", "it is compulsory", "for extra credit"], correctAnswer: "to build confidence presenting" },
        { id: "t3s3q24", number: 24, prompt: "How many weekly hours does the data science course require outside class?", options: ["2 hours", "4 hours", "6 hours", "8 hours"], correctAnswer: "6 hours" },
        { id: "t3s3q25", number: 25, prompt: "By when must Sam register?", options: ["the 5th", "the 10th", "the 15th", "the 20th"], correctAnswer: "the 15th" },
      ],
    },
    {
      type: "matching",
      matchingPrompt: "Match each item to how it is described.",
      options: [
        { letter: "A", label: "Optional" },
        { letter: "B", label: "Compulsory" },
      ],
      questions: [
        { id: "t3s3q26", number: 26, prompt: "The orientation session", correctAnswer: "A" },
        { id: "t3s3q27", number: 27, prompt: "Registering by the 15th", correctAnswer: "B" },
        { id: "t3s3q28", number: 28, prompt: "Reading the introductory chapter before term", correctAnswer: "A" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t3s3q29", number: 29, prompt: "What will the lecturer email out before term starts?", acceptableAnswers: ["an introductory chapter", "introductory chapter"] },
        { id: "t3s3q30", number: 30, prompt: "What can Sam do if more questions come up before registration closes?", acceptableAnswers: ["come back", "come back to dr. reyes"] },
      ],
    },
  ],
};

const T3_S4 = {
  id: "lt3-s4",
  sectionNumber: 4,
  title: "The Migration of Arctic Terns",
  context: "A lecturer describes the remarkable migratory behaviour of the Arctic tern.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture is about the Arctic tern, a small seabird responsible for what is currently understood to be the longest migration of any animal on Earth." },
    { speaker: "Lecturer", text: "Arctic terns breed in the Arctic and sub-Arctic regions during the northern summer, then migrate all the way to the waters around Antarctica for the southern summer, before making the return journey the following year." },
    { speaker: "Lecturer", text: "Tracking studies using small devices called geolocators have shown that some individual terns travel a round trip of over seventy thousand kilometres annually, an extraordinary distance for a bird weighing only around one hundred grams." },
    { speaker: "Lecturer", text: "One key reason for this migration is daylight. By moving between the Arctic and Antarctic summers, Arctic terns experience more daylight hours per year than almost any other animal, which maximises their opportunities for feeding." },
    { speaker: "Lecturer", text: "Interestingly, terns don't fly in a straight line between the two poles. Tracking data shows many follow a somewhat zigzagging route, likely to take advantage of favourable wind patterns and productive feeding areas along the way." },
    { speaker: "Lecturer", text: "The birds primarily feed on small fish and marine invertebrates, catching prey by diving from the air into the water, a hunting technique requiring excellent eyesight and precise timing." },
    { speaker: "Lecturer", text: "Arctic terns are also known for their remarkably long lifespan for a small bird, often living over twenty years, meaning a single individual may accumulate well over one million kilometres of migration over its lifetime." },
    { speaker: "Lecturer", text: "Conservation researchers are increasingly concerned about how climate change might affect this migration. Changes to ocean temperature and fish distribution could disrupt the timing and success of their journey, since terns rely heavily on predictable feeding conditions along their route." },
    { speaker: "Lecturer", text: "Researchers continue to use geolocator tracking to better understand exactly which specific routes and feeding areas are most critical, information that's increasingly important for informing marine conservation policy in the areas terns depend on." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: Arctic Tern Migration",
      summaryTemplate: "The Arctic tern is currently understood to have the longest (31)______ of any animal on Earth. It breeds in the Arctic during the northern summer and travels to waters near (32)______ for the southern summer. Small tracking devices called (33)______ have shown some individuals travel over seventy thousand kilometres per year. This migration pattern maximises the birds' exposure to (34)______, which increases feeding opportunities. Tracking data shows terns follow a (35)______ route rather than a straight line, likely to exploit favourable winds. Terns feed mainly on small fish and marine (36)______, caught by diving into the water. They are known for a long (37)______, often exceeding twenty years, meaning a single bird may migrate over one million kilometres in its life. Researchers are concerned that (38)______ could disrupt migration by affecting ocean temperature and fish distribution. Ongoing (39)______ tracking aims to identify critical routes and feeding areas to inform marine (40)______ policy.",
      questions: [
        { id: "t3s4q31", number: 31, acceptableAnswers: ["migration"] },
        { id: "t3s4q32", number: 32, acceptableAnswers: ["antarctica"] },
        { id: "t3s4q33", number: 33, acceptableAnswers: ["geolocators"] },
        { id: "t3s4q34", number: 34, acceptableAnswers: ["daylight"] },
        { id: "t3s4q35", number: 35, acceptableAnswers: ["zigzagging", "zigzag"] },
        { id: "t3s4q36", number: 36, acceptableAnswers: ["invertebrates"] },
        { id: "t3s4q37", number: 37, acceptableAnswers: ["lifespan"] },
        { id: "t3s4q38", number: 38, acceptableAnswers: ["climate change", "climate"] },
        { id: "t3s4q39", number: 39, acceptableAnswers: ["geolocator"] },
        { id: "t3s4q40", number: 40, acceptableAnswers: ["conservation"] },
      ],
    },
  ],
};

const LISTENING_TEST_3 = { id: "ltest-3", number: 3, sections: [T3_S1, T3_S2, T3_S3, T3_S4] };

/* ============================================================
   DATA: LISTENING TEST 4
   ============================================================ */
const T4_S1 = {
  id: "lt4-s1",
  sectionNumber: 1,
  title: "Booking a Restaurant Table",
  context: "A man phones a restaurant to book a table for a birthday celebration.",
  speakers: ["Host", "Caller"],
  turns: [
    { speaker: "Host", text: "Good afternoon, The Olive Tree restaurant, this is Marco." },
    { speaker: "Caller", text: "Hi, I'd like to book a table for a birthday celebration next month." },
    { speaker: "Host", text: "Of course, what date were you thinking?" },
    { speaker: "Caller", text: "The fifteenth, in the evening, ideally around seven thirty." },
    { speaker: "Host", text: "Let me check. Yes, seven thirty is available. How many guests?" },
    { speaker: "Caller", text: "We'll have fourteen people in total." },
    { speaker: "Host", text: "For a group that size, we'd need to seat you in our private dining room, which has a minimum spend of three hundred pounds." },
    { speaker: "Caller", text: "That's fine, we're planning quite a big meal anyway. Is there a deposit required?" },
    { speaker: "Host", text: "Yes, a fifty pound deposit to secure the room, which comes off your final bill." },
    { speaker: "Caller", text: "No problem. Do you cater for dietary requirements?" },
    { speaker: "Host", text: "Absolutely, we can do vegetarian, vegan, and gluten-free, just let us know numbers in advance, ideally three days before." },
    { speaker: "Caller", text: "Great, I think we'll have two vegetarians and one gluten-free guest." },
    { speaker: "Host", text: "Noted. Would you like a birthday cake arranged? We can order one from a local bakery for an extra twenty-five pounds." },
    { speaker: "Caller", text: "Yes, that would be lovely, let's add that." },
    { speaker: "Host", text: "Perfect, could I take the name for the booking? It's Daniel Ferreira, that's F-E-R-R-E-I-R-A." },
    { speaker: "Host", text: "Thank you, Daniel. And a contact number?" },
    { speaker: "Caller", text: "It's oh seven eight one, three three, five two nine four." },
    { speaker: "Host", text: "Got it. I'll email you a confirmation with the deposit payment link within the hour." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "RESTAURANT BOOKING FORM",
      questions: [
        { id: "t4s1q1", number: 1, prompt: "Booking date: the", acceptableAnswers: ["15th", "fifteenth", "15"] },
        { id: "t4s1q2", number: 2, prompt: "Time:", acceptableAnswers: ["7:30pm", "7.30pm", "seven thirty"] },
        { id: "t4s1q3", number: 3, prompt: "Number of guests:", acceptableAnswers: ["14", "fourteen"] },
        { id: "t4s1q4", number: 4, prompt: "Minimum spend for private room: £", acceptableAnswers: ["300", "three hundred"] },
        { id: "t4s1q5", number: 5, prompt: "Deposit required: £", acceptableAnswers: ["50", "fifty"] },
        { id: "t4s1q6", number: 6, prompt: "Dietary numbers needed how many days in advance:", acceptableAnswers: ["3", "three"] },
        { id: "t4s1q7", number: 7, prompt: "Number of vegetarian guests:", acceptableAnswers: ["2", "two"] },
        { id: "t4s1q8", number: 8, prompt: "Extra cost for birthday cake: £", acceptableAnswers: ["25", "twenty-five"] },
        { id: "t4s1q9", number: 9, prompt: "Customer surname:", acceptableAnswers: ["ferreira"] },
        { id: "t4s1q10", number: 10, prompt: "Contact number:", acceptableAnswers: ["0781335294", "07813 35294", "0781 33 5294"] },
      ],
    },
  ],
};

const T4_S2 = {
  id: "lt4-s2",
  sectionNumber: 2,
  title: "Science Museum Guided Tour",
  context: "A guide introduces visitors to the layout and daily events of a science museum.",
  speakers: ["Guide"],
  turns: [
    { speaker: "Guide", text: "Welcome to the National Science Museum. Before we start, let me explain how the museum is laid out." },
    { speaker: "Guide", text: "We have four main galleries. On the ground floor is the Space gallery, home to our full-size replica rocket and a real fragment of moon rock on loan from a research institute." },
    { speaker: "Guide", text: "Also on the ground floor is the Energy gallery, which explores everything from steam engines to solar power." },
    { speaker: "Guide", text: "Upstairs on the first floor, you'll find the Human Body gallery, including an interactive walk-through model of the digestive system that's especially popular with younger visitors." },
    { speaker: "Guide", text: "The first floor also houses our newest gallery, Robotics, which opened just six months ago and includes several robots visitors can actually operate themselves." },
    { speaker: "Guide", text: "In terms of daily events, we run a live science demonstration in the main atrium at eleven, one, and three o'clock, each lasting about twenty minutes." },
    { speaker: "Guide", text: "There's also a planetarium show, which requires a separate timed ticket, an extra four pounds on top of general admission, and runs on the hour every hour from ten until four." },
    { speaker: "Guide", text: "General admission is fifteen pounds for adults, but under-sixteens go free when accompanied by a paying adult." },
    { speaker: "Guide", text: "The museum shop and café are both located near the main entrance, and the café serves food until half past three, slightly earlier than the museum's five o'clock closing time." },
    { speaker: "Guide", text: "Finally, a quick safety note: flash photography is not permitted in the Space gallery, as it can interfere with some of the sensitive display equipment." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which gallery does each statement describe?",
      options: [
        { letter: "A", label: "Space" },
        { letter: "B", label: "Energy" },
        { letter: "C", label: "Human Body" },
        { letter: "D", label: "Robotics" },
      ],
      questions: [
        { id: "t4s2q11", number: 11, prompt: "Includes a genuine moon rock fragment", correctAnswer: "A" },
        { id: "t4s2q12", number: 12, prompt: "Opened six months ago", correctAnswer: "D" },
        { id: "t4s2q13", number: 13, prompt: "Includes a walk-through digestive system model", correctAnswer: "C" },
        { id: "t4s2q14", number: 14, prompt: "Explores steam engines and solar power", correctAnswer: "B" },
        { id: "t4s2q15", number: 15, prompt: "Visitors can operate the exhibits themselves", correctAnswer: "D" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t4s2q16", number: 16, prompt: "How often does the live science demonstration run?", options: ["every hour", "three times a day", "twice a day", "only on weekends"], correctAnswer: "three times a day" },
        { id: "t4s2q17", number: 17, prompt: "How much extra does a planetarium ticket cost?", options: ["£2", "£4", "£6", "it's free"], correctAnswer: "£4" },
        { id: "t4s2q18", number: 18, prompt: "What is general admission for adults?", options: ["£10", "£12", "£15", "£20"], correctAnswer: "£15" },
        { id: "t4s2q19", number: 19, prompt: "Until what time does the café serve food?", options: ["3pm", "3:30pm", "4pm", "5pm"], correctAnswer: "3:30pm" },
        { id: "t4s2q20", number: 20, prompt: "Where is flash photography not permitted?", options: ["Energy gallery", "Human Body gallery", "Space gallery", "Robotics gallery"], correctAnswer: "Space gallery" },
      ],
    },
  ],
};

const T4_S3 = {
  id: "lt4-s3",
  sectionNumber: 3,
  title: "Choosing a Dissertation Topic",
  context: "A student, Olivia, discusses two possible dissertation topics with her supervisor, Dr. Patel.",
  speakers: ["Dr. Patel", "Olivia"],
  turns: [
    { speaker: "Dr. Patel", text: "Come in, Olivia. So you wanted to discuss some dissertation topic ideas?" },
    { speaker: "Olivia", text: "Yes, I've narrowed it down to two options, but I'm struggling to decide." },
    { speaker: "Dr. Patel", text: "Go ahead, tell me both." },
    { speaker: "Olivia", text: "The first is looking at consumer trust in online reviews, and the second is about the effectiveness of loyalty programmes in retail." },
    { speaker: "Dr. Patel", text: "Both are viable. What draws you to the online reviews topic?" },
    { speaker: "Olivia", text: "I think there's more recent literature to build on, and I could design a survey fairly easily." },
    { speaker: "Dr. Patel", text: "That's true, though I'd flag that topic is quite popular, so you'll need a genuinely original angle to stand out." },
    { speaker: "Olivia", text: "That's a fair point. What about the loyalty programmes topic?" },
    { speaker: "Dr. Patel", text: "That one has less existing research, which could work in your favour, but it might be harder to get access to real company data." },
    { speaker: "Olivia", text: "I hadn't thought about the data access issue." },
    { speaker: "Dr. Patel", text: "It's worth considering, since without real data you might be limited to a smaller-scale survey rather than analysing actual purchase behaviour." },
    { speaker: "Olivia", text: "Given that, I think I'll go with the online reviews topic, and just make sure I find a distinctive angle." },
    { speaker: "Dr. Patel", text: "Good decision. I'd suggest focusing specifically on how review length affects trust, that's a narrower and more original angle than reviews in general." },
    { speaker: "Olivia", text: "That's really helpful, thank you." },
    { speaker: "Dr. Patel", text: "You'll need to submit your topic approval form by the end of next week." },
    { speaker: "Olivia", text: "Understood. Should I also submit a draft literature review at the same time?" },
    { speaker: "Dr. Patel", text: "Not required yet, but it wouldn't hurt to start collecting sources now so you're not rushing later." },
    { speaker: "Olivia", text: "I'll start on that this weekend." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t4s3q21", number: 21, prompt: "Which topic does Olivia choose?", options: ["online reviews", "loyalty programmes", "both", "neither"], correctAnswer: "online reviews" },
        { id: "t4s3q22", number: 22, prompt: "Why was Olivia initially drawn to the online reviews topic?", options: ["more recent literature and easier survey design", "more funding available", "her supervisor suggested it", "it requires no data"], correctAnswer: "more recent literature and easier survey design" },
        { id: "t4s3q23", number: 23, prompt: "What is a potential problem with the loyalty programmes topic?", options: ["too much existing research", "difficulty accessing real company data", "it's not interesting", "no supervisor available"], correctAnswer: "difficulty accessing real company data" },
        { id: "t4s3q24", number: 24, prompt: "What angle does Dr. Patel suggest for the reviews topic?", options: ["review length and trust", "review platforms comparison", "reviews in general", "fake reviews only"], correctAnswer: "review length and trust" },
        { id: "t4s3q25", number: 25, prompt: "By when must Olivia submit her topic approval form?", options: ["end of this week", "end of next week", "end of the month", "end of term"], correctAnswer: "end of next week" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t4s3q26", number: 26, prompt: "What must Olivia submit by the deadline?", acceptableAnswers: ["approval form", "topic approval form"] },
        { id: "t4s3q27", number: 27, prompt: "What did Dr. Patel say is not required yet?", acceptableAnswers: ["a draft literature review", "literature review"] },
        { id: "t4s3q28", number: 28, prompt: "What does Dr. Patel suggest Olivia start doing now?", acceptableAnswers: ["collecting sources"] },
        { id: "t4s3q29", number: 29, prompt: "What is the second topic Olivia considered, besides online reviews?", acceptableAnswers: ["loyalty programmes"] },
        { id: "t4s3q30", number: 30, prompt: "What would allow analysis of actual purchase behaviour, rather than a survey?", acceptableAnswers: ["real data", "real company data"] },
      ],
    },
  ],
};

const T4_S4 = {
  id: "lt4-s4",
  sectionNumber: 4,
  title: "The History of Paper Money",
  context: "A lecturer traces the origins and spread of paper currency.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture continues our series on monetary history, and I want to focus specifically on the origins of paper money." },
    { speaker: "Lecturer", text: "Paper currency first emerged in China, during the Tang dynasty, around the seventh century." },
    { speaker: "Lecturer", text: "Early Chinese paper money wasn't really currency in the modern sense. It functioned more like a certificate of deposit, essentially a promissory note representing coins that merchants had deposited elsewhere for safekeeping." },
    { speaker: "Lecturer", text: "This system developed partly out of necessity. Carrying large quantities of heavy metal coins over long trade distances was impractical, so merchants began using these lighter paper certificates instead." },
    { speaker: "Lecturer", text: "True government-issued paper currency, intended to circulate as money in its own right rather than merely representing deposited coins, developed further during the subsequent Song dynasty, driven significantly by a genuine shortage of copper for minting sufficient coins." },
    { speaker: "Lecturer", text: "Marco Polo famously wrote about Chinese paper money during his travels in the thirteenth century, describing the system in some detail to a European audience largely unfamiliar with the concept." },
    { speaker: "Lecturer", text: "Despite this early exposure, paper currency didn't become common in Europe until many centuries later. Sweden is often credited with issuing Europe's first paper banknotes, in sixteen sixty-one." },
    { speaker: "Lecturer", text: "Early European paper money faced considerable public scepticism, since, unlike a gold or silver coin, a piece of paper has essentially no inherent material value of its own." },
    { speaker: "Lecturer", text: "Trust in paper currency was gradually built through the promise of convertibility, meaning the paper could, in principle, always be exchanged for a fixed amount of gold or silver on demand at a bank." },
    { speaker: "Lecturer", text: "This convertibility principle, known as the gold standard when specifically tied to gold, persisted in various forms in many countries well into the twentieth century." },
    { speaker: "Lecturer", text: "Most major economies eventually abandoned the gold standard entirely during the twentieth century, moving instead to today's fiat currency system, in which money's value rests on government backing and public trust rather than any convertibility promise to a physical commodity." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: The Origins of Paper Money",
      summaryTemplate: "Paper money first emerged in China during the (31)______ dynasty, around the seventh century. Early paper notes functioned as a certificate of (32)______ representing coins held elsewhere. This addressed the practical problem of carrying heavy (33)______ over long trade distances. True government-issued currency developed further during the (34)______ dynasty, driven by a shortage of (35)______ for minting coins. The explorer Marco (36)______ described Chinese paper money to a European audience in the thirteenth century. (37)______ is often credited with issuing Europe's first paper banknotes, in 1661. Public trust was built through the promise of (38)______, meaning paper could be exchanged for gold or silver. This principle, tied specifically to gold, became known as the gold (39)______. Most economies eventually moved to today's (40)______ currency system, based on government backing rather than a physical commodity.",
      questions: [
        { id: "t4s4q31", number: 31, acceptableAnswers: ["tang"] },
        { id: "t4s4q32", number: 32, acceptableAnswers: ["deposit"] },
        { id: "t4s4q33", number: 33, acceptableAnswers: ["coins"] },
        { id: "t4s4q34", number: 34, acceptableAnswers: ["song"] },
        { id: "t4s4q35", number: 35, acceptableAnswers: ["copper"] },
        { id: "t4s4q36", number: 36, acceptableAnswers: ["polo"] },
        { id: "t4s4q37", number: 37, acceptableAnswers: ["sweden"] },
        { id: "t4s4q38", number: 38, acceptableAnswers: ["convertibility"] },
        { id: "t4s4q39", number: 39, acceptableAnswers: ["standard"] },
        { id: "t4s4q40", number: 40, acceptableAnswers: ["fiat"] },
      ],
    },
  ],
};

const LISTENING_TEST_4 = { id: "ltest-4", number: 4, sections: [T4_S1, T4_S2, T4_S3, T4_S4] };

/* ============================================================
   DATA: LISTENING TEST 5
   ============================================================ */
const T5_S1 = {
  id: "lt5-s1",
  sectionNumber: 1,
  title: "Enquiring About a Language Course",
  context: "A woman phones a language school to enquire about learning Spanish.",
  speakers: ["Advisor", "Caller"],
  turns: [
    { speaker: "Advisor", text: "Good morning, Lingua Language School, this is Sophie." },
    { speaker: "Caller", text: "Hi, I'm interested in learning Spanish and wanted to find out about your courses." },
    { speaker: "Advisor", text: "Great, we offer three levels: beginner, intermediate, and advanced. Which would suit you?" },
    { speaker: "Caller", text: "I'm a complete beginner, so I think the beginner course." },
    { speaker: "Advisor", text: "Perfect. That course runs for ten weeks, with classes twice a week, on Monday and Wednesday evenings from six to eight." },
    { speaker: "Caller", text: "And when does the next course start?" },
    { speaker: "Advisor", text: "The next intake begins on the third of next month." },
    { speaker: "Caller", text: "How much does it cost?" },
    { speaker: "Advisor", text: "It's two hundred and forty pounds for the full ten weeks, and that includes the course textbook." },
    { speaker: "Caller", text: "Is there a smaller class size, or could it be quite large?" },
    { speaker: "Advisor", text: "We cap beginner classes at ten students to keep it manageable for the teacher." },
    { speaker: "Caller", text: "That sounds good. Do you offer a trial class before committing?" },
    { speaker: "Advisor", text: "Yes, we offer one free trial class, though you'd need to book that at least a week in advance since spaces are limited." },
    { speaker: "Caller", text: "I'll take you up on that. Could I also ask if online classes are available?" },
    { speaker: "Advisor", text: "We do offer an online option, but the price is slightly different: two hundred pounds instead of two hundred and forty, since there's no printed textbook included." },
    { speaker: "Caller", text: "I think I'll go with the in-person class actually. Could I book my trial class? It's Isabelle Moreau, that's M-O-R-E-A-U." },
    { speaker: "Advisor", text: "Thank you, Isabelle. And could I get your email address?" },
    { speaker: "Caller", text: "It's isabelle dot moreau, at gmail dot com." },
    { speaker: "Advisor", text: "Got it. I'll send you a confirmation with the trial class date shortly." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "LANGUAGE COURSE ENQUIRY FORM",
      questions: [
        { id: "t5s1q1", number: 1, prompt: "Course level chosen:", acceptableAnswers: ["beginner"] },
        { id: "t5s1q2", number: 2, prompt: "Course duration:", acceptableAnswers: ["10 weeks", "ten weeks"] },
        { id: "t5s1q3", number: 3, prompt: "Class days: Monday and", acceptableAnswers: ["wednesday"] },
        { id: "t5s1q4", number: 4, prompt: "Class time:", acceptableAnswers: ["6-8pm", "six to eight", "6 to 8pm"] },
        { id: "t5s1q5", number: 5, prompt: "Course fee: £", acceptableAnswers: ["240", "two hundred and forty"] },
        { id: "t5s1q6", number: 6, prompt: "Maximum class size:", acceptableAnswers: ["10", "ten"] },
        { id: "t5s1q7", number: 7, prompt: "Trial class must be booked how far in advance:", acceptableAnswers: ["a week", "one week"] },
        { id: "t5s1q8", number: 8, prompt: "Online course price: £", acceptableAnswers: ["200", "two hundred"] },
        { id: "t5s1q9", number: 9, prompt: "Customer surname:", acceptableAnswers: ["moreau"] },
        { id: "t5s1q10", number: 10, prompt: "Course start date: the", acceptableAnswers: ["3rd", "third", "3"] },
      ],
    },
  ],
};

const T5_S2 = {
  id: "lt5-s2",
  sectionNumber: 2,
  title: "University Halls of Residence Orientation",
  context: "A hall warden gives an orientation talk to new students moving into halls of residence.",
  speakers: ["Warden"],
  turns: [
    { speaker: "Warden", text: "Hello everyone, and welcome to Elmwood Halls. I'm going to run through a few essential things before you settle in." },
    { speaker: "Warden", text: "The building has four floors. Ground floor has the common room, laundry facilities, and the warden's office, which is mine." },
    { speaker: "Warden", text: "Floors one and two are standard single rooms, and floor three is our slightly larger en-suite rooms, which have a private bathroom attached." },
    { speaker: "Warden", text: "The kitchen is shared per floor, so each floor has its own kitchen. Please remember to label your food, as unlabelled items in the fridge do get thrown out weekly." },
    { speaker: "Warden", text: "For laundry, the machines take coins or a contactless card, and it's two pounds fifty per wash cycle, with drying costing an additional pound." },
    { speaker: "Warden", text: "Wifi is included in your accommodation fee, and the network name and password are on the card in your welcome pack." },
    { speaker: "Warden", text: "In terms of quiet hours, we ask that noise be kept to a minimum after ten pm on weeknights, and after midnight on weekends." },
    { speaker: "Warden", text: "If you have any maintenance issues, like a broken light or a leaking tap, please report them through the online portal rather than coming to my office directly, as that helps us track and prioritise repairs properly." },
    { speaker: "Warden", text: "For emergencies outside office hours, there's a twenty-four hour security line, and that number is also on your welcome pack card." },
    { speaker: "Warden", text: "Finally, a fire drill will be held in the first week, usually within the first three days, so please don't be alarmed when the alarm goes off, it is just a test." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Where is each of the following located?",
      options: [
        { letter: "A", label: "Ground floor" },
        { letter: "B", label: "Floors 1–2" },
        { letter: "C", label: "Floor 3" },
      ],
      questions: [
        { id: "t5s2q11", number: 11, prompt: "Common room", correctAnswer: "A" },
        { id: "t5s2q12", number: 12, prompt: "Standard single rooms", correctAnswer: "B" },
        { id: "t5s2q13", number: 13, prompt: "En-suite rooms", correctAnswer: "C" },
        { id: "t5s2q14", number: 14, prompt: "Warden's office", correctAnswer: "A" },
        { id: "t5s2q15", number: 15, prompt: "Laundry facilities", correctAnswer: "A" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t5s2q16", number: 16, prompt: "How much does one wash cycle cost?", options: ["£1.50", "£2", "£2.50", "£3"], correctAnswer: "£2.50" },
        { id: "t5s2q17", number: 17, prompt: "How much extra does drying cost?", options: ["50p", "£1", "£1.50", "£2"], correctAnswer: "£1" },
        { id: "t5s2q18", number: 18, prompt: "When should noise be kept to a minimum on weeknights?", options: ["after 9pm", "after 10pm", "after 11pm", "after midnight"], correctAnswer: "after 10pm" },
        { id: "t5s2q19", number: 19, prompt: "How should maintenance issues be reported?", options: ["call the warden directly", "through the online portal", "email the university", "leave a note on the door"], correctAnswer: "through the online portal" },
        { id: "t5s2q20", number: 20, prompt: "When will the fire drill be held?", options: ["within the first week", "after one month", "only if requested", "never during term"], correctAnswer: "within the first week" },
      ],
    },
  ],
};

const T5_S3 = {
  id: "lt5-s3",
  sectionNumber: 3,
  title: "Planning a Marketing Presentation",
  context: "Two students, Leo and Mia, plan a group presentation on marketing.",
  speakers: ["Leo", "Mia"],
  turns: [
    { speaker: "Leo", text: "Hey Mia, we should sort out our marketing presentation before Friday." },
    { speaker: "Mia", text: "Yeah, I was thinking we focus on a case study rather than just general theory, it'll be more engaging." },
    { speaker: "Leo", text: "Good idea, do you have a company in mind?" },
    { speaker: "Mia", text: "I was thinking about looking at a sportswear brand's social media strategy, since we both use social media a lot ourselves." },
    { speaker: "Leo", text: "That works, but should we pick a bigger company or a smaller, newer one?" },
    { speaker: "Mia", text: "I'd lean toward a smaller brand actually, there's less existing analysis out there, so it'll feel more original." },
    { speaker: "Leo", text: "Fair point. How should we split the work?" },
    { speaker: "Mia", text: "I can research their social media content and posting strategy if you look at their overall brand positioning and target audience." },
    { speaker: "Leo", text: "Sounds good. Should we include audience engagement statistics as well?" },
    { speaker: "Mia", text: "Definitely, numbers will make our argument stronger, I can pull some data from public analytics tools." },
    { speaker: "Leo", text: "Great. How long is the presentation meant to be?" },
    { speaker: "Mia", text: "Fifteen minutes, plus five minutes for questions afterward." },
    { speaker: "Leo", text: "Okay, and do we need printed handouts, or just slides?" },
    { speaker: "Mia", text: "Just slides I believe, but we should double check with the tutor to be sure." },
    { speaker: "Leo", text: "I'll email her today to confirm." },
    { speaker: "Mia", text: "Perfect. When should we meet to rehearse?" },
    { speaker: "Leo", text: "How about Thursday evening, that gives us a day before the actual presentation." },
    { speaker: "Mia", text: "Works for me. Let's also time ourselves then, to make sure we're not running over." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t5s3q21", number: 21, prompt: "What will the presentation focus on?", options: ["general marketing theory", "a case study of a sportswear brand", "a comparison of many brands", "a survey they conducted"], correctAnswer: "a case study of a sportswear brand" },
        { id: "t5s3q22", number: 22, prompt: "Why does Mia prefer a smaller brand?", options: ["it's cheaper to research", "less existing analysis exists, more original", "it's more famous", "their tutor suggested it"], correctAnswer: "less existing analysis exists, more original" },
        { id: "t5s3q23", number: 23, prompt: "What will Mia research?", options: ["brand positioning", "social media content and posting strategy", "financial performance", "company history"], correctAnswer: "social media content and posting strategy" },
        { id: "t5s3q24", number: 24, prompt: "How long is the presentation, excluding questions?", options: ["10 minutes", "15 minutes", "20 minutes", "30 minutes"], correctAnswer: "15 minutes" },
        { id: "t5s3q25", number: 25, prompt: "When will they rehearse?", options: ["Wednesday", "Thursday evening", "Friday morning", "the weekend"], correctAnswer: "Thursday evening" },
      ],
    },
    {
      type: "matching",
      matchingPrompt: "Who is responsible for each task?",
      options: [
        { letter: "A", label: "Leo" },
        { letter: "B", label: "Mia" },
      ],
      questions: [
        { id: "t5s3q26", number: 26, prompt: "Researching social media content", correctAnswer: "B" },
        { id: "t5s3q27", number: 27, prompt: "Researching brand positioning and target audience", correctAnswer: "A" },
        { id: "t5s3q28", number: 28, prompt: "Pulling audience engagement data", correctAnswer: "B" },
        { id: "t5s3q29", number: 29, prompt: "Emailing the tutor to confirm handouts", correctAnswer: "A" },
        { id: "t5s3q30", number: 30, prompt: "Suggesting the rehearsal time", correctAnswer: "A" },
      ],
    },
  ],
};

const T5_S4 = {
  id: "lt5-s4",
  sectionNumber: 4,
  title: "The Physics of Rainbows",
  context: "A lecturer explains the optical processes that create a rainbow.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "This lecture is about a phenomenon most of us have seen many times but perhaps never fully understood: the rainbow." },
    { speaker: "Lecturer", text: "A rainbow forms when sunlight interacts with water droplets in the atmosphere, typically just after rainfall when both sunlight and moisture are present simultaneously." },
    { speaker: "Lecturer", text: "The process involves three distinct optical effects happening inside each individual water droplet: refraction, reflection, and a further refraction as light exits the droplet." },
    { speaker: "Lecturer", text: "When sunlight enters a raindrop, it slows down and bends, a process called refraction, because light travels at different speeds through air and water." },
    { speaker: "Lecturer", text: "This refraction also separates white sunlight into its component colours, since each different wavelength of light bends by a very slightly different amount, a phenomenon known as dispersion." },
    { speaker: "Lecturer", text: "The separated light then reflects off the inside back surface of the raindrop, before refracting a second time as it exits back out into the air, which is what ultimately sends the separated colours toward an observer's eye." },
    { speaker: "Lecturer", text: "This is why a rainbow always appears as an arc directly opposite the sun relative to the observer, since you need to be looking away from the sun, toward the droplets, for the correctly reflected light to reach your eyes." },
    { speaker: "Lecturer", text: "The specific order of colours in a rainbow, red on the outer edge and violet on the inner edge, occurs because red light bends least during refraction, and violet light bends the most." },
    { speaker: "Lecturer", text: "Sometimes you might notice a fainter, second rainbow above the primary one. This secondary rainbow occurs when light reflects twice inside the raindrop instead of once, which also reverses the colour order, so violet appears on the outside this time." },
    { speaker: "Lecturer", text: "Because a rainbow's exact position depends entirely on the specific angle between the sun, the water droplets, and the observer, no two people ever technically see exactly the same rainbow, each person's rainbow is created by a slightly different, unique set of droplets." },
    { speaker: "Lecturer", text: "Rainbows can theoretically also form from other light sources at night, using moonlight instead of sunlight, though these lunar rainbows are much fainter and consequently far less commonly observed or reported." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: How a Rainbow Forms",
      summaryTemplate: "A rainbow forms when sunlight interacts with (31)______ in the atmosphere. Three optical effects occur inside each droplet: refraction, (32)______, and a second refraction. Refraction happens because light travels at different (33)______ through air and water. The separation of white light into colours is called (34)______. The colours reflect off the (35)______ surface of the raindrop before exiting. A rainbow always appears as an arc opposite the (36)______, from the observer's position. Red light bends the (37)______ amount, which is why it appears on the outer edge. A secondary rainbow forms when light reflects (38)______ inside the raindrop, reversing the colour order. Because the rainbow's position depends on the angle between sun, droplets, and observer, no two people see exactly the same (39)______. Rainbows can also form at night using (40)______ instead of sunlight.",
      questions: [
        { id: "t5s4q31", number: 31, acceptableAnswers: ["droplets", "water droplets"] },
        { id: "t5s4q32", number: 32, acceptableAnswers: ["reflection"] },
        { id: "t5s4q33", number: 33, acceptableAnswers: ["speeds"] },
        { id: "t5s4q34", number: 34, acceptableAnswers: ["dispersion"] },
        { id: "t5s4q35", number: 35, acceptableAnswers: ["back"] },
        { id: "t5s4q36", number: 36, acceptableAnswers: ["sun"] },
        { id: "t5s4q37", number: 37, acceptableAnswers: ["least"] },
        { id: "t5s4q38", number: 38, acceptableAnswers: ["twice"] },
        { id: "t5s4q39", number: 39, acceptableAnswers: ["rainbow"] },
        { id: "t5s4q40", number: 40, acceptableAnswers: ["moonlight"] },
      ],
    },
  ],
};

const LISTENING_TEST_5 = { id: "ltest-5", number: 5, sections: [T5_S1, T5_S2, T5_S3, T5_S4] };

/* ============================================================
   DATA: LISTENING TEST 6
   ============================================================ */
const T6_S1 = {
  id: "lt6-s1",
  sectionNumber: 1,
  title: "Booking a Removal Company",
  context: "A woman phones a removal company to get a quote for a house move.",
  speakers: ["Agent", "Caller"],
  turns: [
    { speaker: "Agent", text: "Good morning, Swift Movers, this is James speaking." },
    { speaker: "Caller", text: "Hi, I'm moving house next month and need to get a quote for a removal service." },
    { speaker: "Agent", text: "Sure, could you tell me a bit about the move? Where from and to, roughly?" },
    { speaker: "Caller", text: "It's a two-bedroom flat, moving across the city, so not a huge distance." },
    { speaker: "Agent", text: "That's helpful. And do you have a specific moving date in mind?" },
    { speaker: "Caller", text: "Yes, the twenty-second, ideally in the morning." },
    { speaker: "Agent", text: "Let me check. Yes, we have a morning slot available that day. For a two-bedroom flat, we'd typically send a team of three movers with a medium-sized van." },
    { speaker: "Caller", text: "How much would that cost?" },
    { speaker: "Agent", text: "For a local move of that size, it would be around three hundred and fifty pounds, which includes loading, transport, and unloading." },
    { speaker: "Caller", text: "Does that include packing materials, like boxes?" },
    { speaker: "Agent", text: "Boxes aren't included in that price, but we do offer a packing materials bundle for an extra forty-five pounds, which covers boxes, tape, and bubble wrap." },
    { speaker: "Caller", text: "That would be helpful actually, let's add that." },
    { speaker: "Agent", text: "Great. Do you have any particularly large or fragile items, like a piano or fine art?" },
    { speaker: "Caller", text: "Just a fairly large wardrobe and a glass dining table, nothing too unusual." },
    { speaker: "Agent", text: "That should be fine within the standard quote, though I'll note the glass table so the team brings extra padding." },
    { speaker: "Caller", text: "Perfect. Is a deposit required to confirm the booking?" },
    { speaker: "Agent", text: "Yes, a deposit of seventy pounds, which is deducted from the final total on moving day." },
    { speaker: "Caller", text: "That's fine. Could I give you my details? It's Priya Kapoor, that's K-A-P-O-O-R." },
    { speaker: "Agent", text: "Thank you, Priya. And a contact number, please?" },
    { speaker: "Caller", text: "It's oh seven five five, two two, one four eight six." },
    { speaker: "Agent", text: "Got it, I'll send a written quote to confirm everything by email today." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "REMOVALS BOOKING FORM",
      questions: [
        { id: "t6s1q1", number: 1, prompt: "Property type:", acceptableAnswers: ["two-bedroom flat", "2-bedroom flat"] },
        { id: "t6s1q2", number: 2, prompt: "Moving date: the", acceptableAnswers: ["22nd", "twenty-second", "22"] },
        { id: "t6s1q3", number: 3, prompt: "Number of movers:", acceptableAnswers: ["3", "three"] },
        { id: "t6s1q4", number: 4, prompt: "Base cost of the move: £", acceptableAnswers: ["350", "three hundred and fifty"] },
        { id: "t6s1q5", number: 5, prompt: "Extra cost for packing materials bundle: £", acceptableAnswers: ["45", "forty-five"] },
        { id: "t6s1q6", number: 6, prompt: "Large fragile item noted: a glass", acceptableAnswers: ["table", "dining table"] },
        { id: "t6s1q7", number: 7, prompt: "Deposit required: £", acceptableAnswers: ["70", "seventy"] },
        { id: "t6s1q8", number: 8, prompt: "Customer surname:", acceptableAnswers: ["kapoor"] },
        { id: "t6s1q9", number: 9, prompt: "Contact number:", acceptableAnswers: ["0755221486", "07552 21486", "0755 22 1486"] },
        { id: "t6s1q10", number: 10, prompt: "Time of day for move:", acceptableAnswers: ["morning"] },
      ],
    },
  ],
};

const T6_S2 = {
  id: "lt6-s2",
  sectionNumber: 2,
  title: "New Shopping Mall Facilities",
  context: "A speaker introduces visitors to a newly opened shopping centre at its grand opening.",
  speakers: ["Speaker"],
  turns: [
    { speaker: "Speaker", text: "Good afternoon and welcome to the grand opening celebration of Meridian Square, our brand new shopping centre. Let me walk you through what's on offer." },
    { speaker: "Speaker", text: "The mall has three levels. On the ground floor, you'll find our large supermarket anchor store, along with several high street fashion retailers." },
    { speaker: "Speaker", text: "The first floor is dedicated mostly to homeware and electronics stores, and also includes our customer service desk, where you can get gift wrapping and lost property assistance." },
    { speaker: "Speaker", text: "The second floor is our dining floor, with fifteen different restaurants and cafés, as well as a six-screen cinema at the far end." },
    { speaker: "Speaker", text: "Parking is available in our underground car park, which holds up to eight hundred vehicles, and the first ninety minutes are free for all shoppers." },
    { speaker: "Speaker", text: "After that initial free period, parking costs one pound fifty per hour." },
    { speaker: "Speaker", text: "We also offer a free shuttle bus service from the train station, running every twenty minutes throughout opening hours." },
    { speaker: "Speaker", text: "Opening hours are nine until nine, Monday to Saturday, and ten until six on Sundays." },
    { speaker: "Speaker", text: "For families, we have a dedicated parents' room on the first floor, with baby changing facilities and a quiet feeding area." },
    { speaker: "Speaker", text: "And finally, if you download our mall app, you can access exclusive discounts and also earn loyalty points on every purchase made in participating stores." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which floor is each of the following on?",
      options: [
        { letter: "A", label: "Ground floor" },
        { letter: "B", label: "First floor" },
        { letter: "C", label: "Second floor" },
      ],
      questions: [
        { id: "t6s2q11", number: 11, prompt: "Supermarket", correctAnswer: "A" },
        { id: "t6s2q12", number: 12, prompt: "Cinema", correctAnswer: "C" },
        { id: "t6s2q13", number: 13, prompt: "Customer service desk", correctAnswer: "B" },
        { id: "t6s2q14", number: 14, prompt: "Homeware and electronics stores", correctAnswer: "B" },
        { id: "t6s2q15", number: 15, prompt: "Restaurants and cafés", correctAnswer: "C" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t6s2q16", number: 16, prompt: "How many vehicles does the car park hold?", options: ["500", "600", "800", "1000"], correctAnswer: "800" },
        { id: "t6s2q17", number: 17, prompt: "How long is parking free for?", options: ["60 minutes", "90 minutes", "120 minutes", "all day"], correctAnswer: "90 minutes" },
        { id: "t6s2q18", number: 18, prompt: "How often does the shuttle bus run?", options: ["every 10 minutes", "every 15 minutes", "every 20 minutes", "every 30 minutes"], correctAnswer: "every 20 minutes" },
        { id: "t6s2q19", number: 19, prompt: "What are the Sunday opening hours?", options: ["9-9", "10-6", "10-8", "closed"], correctAnswer: "10-6" },
        { id: "t6s2q20", number: 20, prompt: "What can you earn using the mall app?", options: ["free parking", "loyalty points", "free cinema tickets", "a free shuttle pass"], correctAnswer: "loyalty points" },
      ],
    },
  ],
};

const T6_S3 = {
  id: "lt6-s3",
  sectionNumber: 3,
  title: "Internship Applications",
  context: "Two students, Jack and Chen, discuss their progress applying for summer internships.",
  speakers: ["Jack", "Chen"],
  turns: [
    { speaker: "Jack", text: "Hey Chen, have you started applying for summer internships yet?" },
    { speaker: "Chen", text: "Yeah, I've applied to a few, though I'm not sure I'm targeting the right companies." },
    { speaker: "Jack", text: "What kind of roles are you going for?" },
    { speaker: "Chen", text: "Mostly finance internships, but I'm starting to think I should widen my search to include some consulting roles too." },
    { speaker: "Jack", text: "That's not a bad idea, the skills overlap quite a bit. Have you had any interviews yet?" },
    { speaker: "Chen", text: "One so far, with a mid-size accounting firm, but I think it went only okay." },
    { speaker: "Jack", text: "What made you think that?" },
    { speaker: "Chen", text: "I struggled a bit with one of their technical questions about financial modelling, I hadn't prepared enough for that specific area." },
    { speaker: "Jack", text: "That happens, at least you know for next time. Are you doing mock interviews with the careers service?" },
    { speaker: "Chen", text: "Not yet, actually. Is that something you'd recommend?" },
    { speaker: "Jack", text: "Definitely, I did one last week and it really helped me identify weak points in how I answer behavioural questions." },
    { speaker: "Chen", text: "I'll book one this week then. Do you know how far in advance I need to book?" },
    { speaker: "Jack", text: "I think it's about five working days, so don't leave it too late." },
    { speaker: "Chen", text: "Good to know. What about you, how's your search going?" },
    { speaker: "Jack", text: "I've actually already accepted an offer, a marketing internship at a tech startup." },
    { speaker: "Chen", text: "That's great! When do you start?" },
    { speaker: "Jack", text: "The first week of June, for ten weeks total." },
    { speaker: "Chen", text: "Congratulations. Any tips for improving my applications generally?" },
    { speaker: "Jack", text: "Honestly, tailoring your cover letter specifically to each company made the biggest difference for me, rather than sending a generic one." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t6s3q21", number: 21, prompt: "What type of internships has Chen mostly applied for?", options: ["marketing", "finance", "consulting", "technology"], correctAnswer: "finance" },
        { id: "t6s3q22", number: 22, prompt: "What did Chen struggle with in the interview?", options: ["a question about company history", "a technical question about financial modelling", "a personality test", "a group exercise"], correctAnswer: "a technical question about financial modelling" },
        { id: "t6s3q23", number: 23, prompt: "What does Jack recommend Chen do?", options: ["apply to more companies", "do mock interviews with the careers service", "change her degree", "contact the company again"], correctAnswer: "do mock interviews with the careers service" },
        { id: "t6s3q24", number: 24, prompt: "How far in advance must mock interviews be booked?", options: ["2 working days", "5 working days", "10 working days", "3 weeks"], correctAnswer: "5 working days" },
        { id: "t6s3q25", number: 25, prompt: "What internship has Jack already accepted?", options: ["finance", "consulting", "marketing at a tech startup", "accounting"], correctAnswer: "marketing at a tech startup" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t6s3q26", number: 26, prompt: "How long is Jack's internship?", acceptableAnswers: ["ten weeks", "10 weeks"] },
        { id: "t6s3q27", number: 27, prompt: "When does Jack's internship start?", acceptableAnswers: ["the first week of june", "first week of june"] },
        { id: "t6s3q28", number: 28, prompt: "What did the mock interview help Jack identify?", acceptableAnswers: ["weak points", "weaknesses in behavioural questions"] },
        { id: "t6s3q29", number: 29, prompt: "What does Jack say made the biggest difference to his applications?", acceptableAnswers: ["tailoring the cover letter", "a tailored cover letter"] },
        { id: "t6s3q30", number: 30, prompt: "What field is Chen now considering widening her search to include?", acceptableAnswers: ["consulting"] },
      ],
    },
  ],
};

const T6_S4 = {
  id: "lt6-s4",
  sectionNumber: 4,
  title: "The Psychology of Memory and Forgetting",
  context: "A lecturer explains key theories of why people forget information.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today I want to talk about forgetting, which, perhaps surprisingly, is just as actively studied in psychology as remembering itself." },
    { speaker: "Lecturer", text: "One of the earliest and most influential researchers in this area was Hermann Ebbinghaus, a German psychologist working in the late nineteenth century, who studied his own memory using lists of meaningless syllables." },
    { speaker: "Lecturer", text: "Ebbinghaus discovered what's now called the forgetting curve, which shows that memory loss happens most rapidly shortly after learning, then gradually levels off over time." },
    { speaker: "Lecturer", text: "According to his early findings, without any reinforcement, a person might forget over half of newly learned information within just a single day." },
    { speaker: "Lecturer", text: "One major theory explaining forgetting is decay theory, which proposes that memories fade gradually over time simply because the underlying neural trace weakens if it isn't accessed or used." },
    { speaker: "Lecturer", text: "An alternative explanation is interference theory, which suggests that other memories, rather than pure time itself, actively compete with and disrupt our ability to retrieve a specific memory." },
    { speaker: "Lecturer", text: "Interference is generally split into two types. Proactive interference is when older memories interfere with learning new information, and retroactive interference is the reverse, when newly learned information interferes with recalling older memories." },
    { speaker: "Lecturer", text: "A classic everyday example of retroactive interference is learning a new phone number and consequently finding it harder to recall your previous one." },
    { speaker: "Lecturer", text: "Retrieval failure represents a further distinct explanation, suggesting that a memory may still genuinely exist in storage, but we simply lack the right cues needed to successfully access it." },
    { speaker: "Lecturer", text: "This is why being back in the specific location where something happened can often suddenly trigger a memory you thought was completely lost, a phenomenon known as context-dependent memory." },
    { speaker: "Lecturer", text: "Understanding these different mechanisms has significant genuinely practical applications, particularly for developing more effective study techniques, such as spaced repetition, which deliberately exploits the forgetting curve by reviewing material at gradually increasing intervals." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: Theories of Forgetting",
      summaryTemplate: "Hermann (31)______ was an early researcher who studied memory using lists of meaningless syllables. He discovered the forgetting (32)______, which shows memory loss is fastest soon after learning. Decay theory proposes that memories fade because the neural (33)______ weakens without use. Interference theory suggests other memories (34)______ with our ability to retrieve a specific memory. (35)______ interference is when older memories disrupt new learning, while (36)______ interference is when new information disrupts older memories. Retrieval failure suggests a memory still exists, but the right (37)______ are missing to access it. Being in the same (38)______ where something happened can trigger a memory, known as context-dependent memory. A practical technique called spaced (39)______ exploits the forgetting curve by reviewing material at increasing (40)______.",
      questions: [
        { id: "t6s4q31", number: 31, acceptableAnswers: ["ebbinghaus"] },
        { id: "t6s4q32", number: 32, acceptableAnswers: ["curve"] },
        { id: "t6s4q33", number: 33, acceptableAnswers: ["trace"] },
        { id: "t6s4q34", number: 34, acceptableAnswers: ["compete"] },
        { id: "t6s4q35", number: 35, acceptableAnswers: ["proactive"] },
        { id: "t6s4q36", number: 36, acceptableAnswers: ["retroactive"] },
        { id: "t6s4q37", number: 37, acceptableAnswers: ["cues"] },
        { id: "t6s4q38", number: 38, acceptableAnswers: ["location"] },
        { id: "t6s4q39", number: 39, acceptableAnswers: ["repetition"] },
        { id: "t6s4q40", number: 40, acceptableAnswers: ["intervals"] },
      ],
    },
  ],
};

const LISTENING_TEST_6 = { id: "ltest-6", number: 6, sections: [T6_S1, T6_S2, T6_S3, T6_S4] };

/* ============================================================
   DATA: LISTENING TEST 7
   ============================================================ */
const T7_S1 = {
  id: "lt7-s1",
  sectionNumber: 1,
  title: "Signing Up for a Gym Membership",
  context: "A man phones a fitness centre to ask about membership options.",
  speakers: ["Staff", "Caller"],
  turns: [
    { speaker: "Staff", text: "Good morning, PowerHouse Fitness, this is Ryan." },
    { speaker: "Caller", text: "Hi, I'm interested in joining the gym and wanted to ask about your membership options." },
    { speaker: "Staff", text: "Sure. We have three main tiers: Basic, which is gym floor access only, Standard, which adds classes, and Premium, which adds the pool and sauna." },
    { speaker: "Caller", text: "I think Standard sounds right for me. How much is that per month?" },
    { speaker: "Staff", text: "Standard is thirty-eight pounds a month, on a rolling monthly contract with no long-term commitment." },
    { speaker: "Caller", text: "That's good to know. Is there a joining fee?" },
    { speaker: "Staff", text: "Normally there's a twenty-five pound joining fee, but we're waiving that this month as part of a promotion." },
    { speaker: "Caller", text: "Perfect timing then. What are your opening hours?" },
    { speaker: "Staff", text: "We're open six am to eleven pm on weekdays, and eight am to eight pm on weekends." },
    { speaker: "Caller", text: "Great. Do I need to book classes in advance?" },
    { speaker: "Staff", text: "Yes, classes need to be booked through our app, and we recommend booking at least twenty-four hours ahead since popular classes fill up fast." },
    { speaker: "Caller", text: "Understood. Is there parking available on site?" },
    { speaker: "Staff", text: "Yes, we have a small car park, free for members, though it does get busy during peak evening hours." },
    { speaker: "Caller", text: "That's fine. Could I sign up now over the phone?" },
    { speaker: "Staff", text: "Of course, could I take your name?" },
    { speaker: "Caller", text: "It's Owen Bradley, that's B-R-A-D-L-E-Y." },
    { speaker: "Staff", text: "Thanks, Owen. And your date of birth, for our records?" },
    { speaker: "Caller", text: "It's the eleventh of March." },
    { speaker: "Staff", text: "Got it. And finally, would you like to nominate an emergency contact?" },
    { speaker: "Caller", text: "Yes, please put down my sister, Claire Bradley." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "GYM MEMBERSHIP APPLICATION FORM",
      questions: [
        { id: "t7s1q1", number: 1, prompt: "Membership tier chosen:", acceptableAnswers: ["standard"] },
        { id: "t7s1q2", number: 2, prompt: "Monthly fee: £", acceptableAnswers: ["38", "thirty-eight"] },
        { id: "t7s1q3", number: 3, prompt: "Contract type:", acceptableAnswers: ["rolling monthly", "monthly"] },
        { id: "t7s1q4", number: 4, prompt: "Normal joining fee (currently waived): £", acceptableAnswers: ["25", "twenty-five"] },
        { id: "t7s1q5", number: 5, prompt: "Weekday opening hours: 6am to", acceptableAnswers: ["11pm", "eleven pm"] },
        { id: "t7s1q6", number: 6, prompt: "Classes must be booked how far ahead:", acceptableAnswers: ["24 hours", "twenty-four hours"] },
        { id: "t7s1q7", number: 7, prompt: "Where are classes booked:", acceptableAnswers: ["the app", "app"] },
        { id: "t7s1q8", number: 8, prompt: "Customer surname:", acceptableAnswers: ["bradley"] },
        { id: "t7s1q9", number: 9, prompt: "Date of birth: the", acceptableAnswers: ["11th of march", "eleventh of march", "11 march"] },
        { id: "t7s1q10", number: 10, prompt: "Emergency contact:", acceptableAnswers: ["claire bradley", "his sister claire"] },
      ],
    },
  ],
};

const T7_S2 = {
  id: "lt7-s2",
  sectionNumber: 2,
  title: "Introduction to a Co-working Space",
  context: "A staff member introduces a new co-working space's layout and membership plans.",
  speakers: ["Staff"],
  turns: [
    { speaker: "Staff", text: "Welcome to Hubspace, thanks for coming to today's tour. Let me show you around and explain how everything works." },
    { speaker: "Staff", text: "We're spread across two floors. The ground floor is our open-plan hot-desking area, where you can sit anywhere available on a first-come basis." },
    { speaker: "Staff", text: "The first floor has our private meeting rooms and dedicated desks, which are reserved specifically for members on our higher membership tiers." },
    { speaker: "Staff", text: "There's also a quiet phone booth area on the first floor for private calls, since the open desks can get a bit noisy." },
    { speaker: "Staff", text: "In terms of membership, our Flex plan is ninety pounds a month and gives access to hot desks for up to fifteen days per month." },
    { speaker: "Staff", text: "Our Unlimited plan is one hundred and eighty pounds a month, with unlimited hot desk access plus two free meeting room hours included each month." },
    { speaker: "Staff", text: "And for teams, we offer a dedicated desk plan starting at three hundred and twenty pounds a month per desk, which reserves that exact desk permanently for one person." },
    { speaker: "Staff", text: "All plans include high-speed wifi, printing up to fifty pages a month, and unlimited coffee and tea from our kitchen area." },
    { speaker: "Staff", text: "The space is accessible twenty-four seven using a keycard, though staffed reception hours are just nine until six on weekdays." },
    { speaker: "Staff", text: "One last thing: we run a free networking event on the last Thursday of every month, which is open to all members regardless of plan." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which floor is each of the following on?",
      options: [
        { letter: "A", label: "Ground floor" },
        { letter: "B", label: "First floor" },
      ],
      questions: [
        { id: "t7s2q11", number: 11, prompt: "Hot-desking area", correctAnswer: "A" },
        { id: "t7s2q12", number: 12, prompt: "Private meeting rooms", correctAnswer: "B" },
        { id: "t7s2q13", number: 13, prompt: "Dedicated desks", correctAnswer: "B" },
        { id: "t7s2q14", number: 14, prompt: "Phone booth area", correctAnswer: "B" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t7s2q15", number: 15, prompt: "How much is the Flex plan per month?", options: ["£60", "£90", "£120", "£180"], correctAnswer: "£90" },
        { id: "t7s2q16", number: 16, prompt: "How many hot desk days does the Flex plan include?", options: ["10 days", "15 days", "20 days", "unlimited"], correctAnswer: "15 days" },
        { id: "t7s2q17", number: 17, prompt: "How many free meeting room hours does the Unlimited plan include monthly?", options: ["1 hour", "2 hours", "4 hours", "none"], correctAnswer: "2 hours" },
        { id: "t7s2q18", number: 18, prompt: "How many pages of printing are included per month?", options: ["20 pages", "50 pages", "100 pages", "unlimited"], correctAnswer: "50 pages" },
        { id: "t7s2q19", number: 19, prompt: "What are staffed reception hours?", options: ["24/7", "9am-6pm weekdays", "8am-8pm daily", "10am-4pm weekdays"], correctAnswer: "9am-6pm weekdays" },
        { id: "t7s2q20", number: 20, prompt: "When is the free networking event held?", options: ["first Monday of the month", "last Thursday of the month", "every Friday", "once a year"], correctAnswer: "last Thursday of the month" },
      ],
    },
  ],
};

const T7_S3 = {
  id: "lt7-s3",
  sectionNumber: 3,
  title: "Preparing for a Class Debate",
  context: "Two students, Nadia and Oscar, prepare for an upcoming class debate.",
  speakers: ["Nadia", "Oscar"],
  turns: [
    { speaker: "Nadia", text: "Hey Oscar, have you looked at the debate motion for next week yet?" },
    { speaker: "Oscar", text: "Yeah, it's about whether social media companies should be legally responsible for misinformation on their platforms." },
    { speaker: "Nadia", text: "Right, and we've been assigned the opposing side, arguing against holding them responsible." },
    { speaker: "Oscar", text: "That's going to be tricky since I personally think they probably should be more accountable." },
    { speaker: "Nadia", text: "I know, but that's actually good debate practice, arguing a position you don't necessarily hold yourself." },
    { speaker: "Oscar", text: "True. What arguments do you think we should focus on?" },
    { speaker: "Nadia", text: "I think free speech concerns are a strong angle, plus the practical difficulty of moderating such enormous volumes of content." },
    { speaker: "Oscar", text: "Good points. Should we also mention the risk of over-censorship if platforms become too cautious?" },
    { speaker: "Nadia", text: "Definitely, that's a strong supporting point. I'll research some real examples of platforms over-removing legitimate content." },
    { speaker: "Oscar", text: "I'll focus on the free speech legal arguments then, and find some relevant court cases." },
    { speaker: "Nadia", text: "Sounds good. Should we also prepare responses to likely counterarguments?" },
    { speaker: "Oscar", text: "Yes, I think the other side will argue that platforms already act like publishers in some ways, so should have similar responsibilities." },
    { speaker: "Nadia", text: "Good point, we should prepare a rebuttal to that specifically." },
    { speaker: "Oscar", text: "I'll draft that rebuttal since I'm handling the legal side anyway." },
    { speaker: "Nadia", text: "Perfect. When should we do a practice run before the actual debate?" },
    { speaker: "Oscar", text: "How about Tuesday lunchtime? We could use one of the seminar rooms." },
    { speaker: "Nadia", text: "Works for me, I'll book the room this afternoon." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t7s3q21", number: 21, prompt: "What is the debate motion about?", options: ["online privacy laws", "social media companies' responsibility for misinformation", "internet censorship in general", "advertising regulations"], correctAnswer: "social media companies' responsibility for misinformation" },
        { id: "t7s3q22", number: 22, prompt: "Which side have Nadia and Oscar been assigned?", options: ["for holding companies responsible", "against holding companies responsible", "a neutral position", "undecided"], correctAnswer: "against holding companies responsible" },
        { id: "t7s3q23", number: 23, prompt: "What does Nadia suggest as a strong supporting point?", options: ["cost concerns", "risk of over-censorship", "user privacy", "advertising revenue"], correctAnswer: "risk of over-censorship" },
        { id: "t7s3q24", number: 24, prompt: "What counterargument do they expect from the other side?", options: ["platforms already act like publishers", "platforms make too much profit", "users don't read terms and conditions", "governments should regulate more"], correctAnswer: "platforms already act like publishers" },
        { id: "t7s3q25", number: 25, prompt: "When will they hold a practice run?", options: ["Monday morning", "Tuesday lunchtime", "Wednesday evening", "Friday afternoon"], correctAnswer: "Tuesday lunchtime" },
      ],
    },
    {
      type: "matching",
      matchingPrompt: "Who will be responsible for each task?",
      options: [
        { letter: "A", label: "Nadia" },
        { letter: "B", label: "Oscar" },
      ],
      questions: [
        { id: "t7s3q26", number: 26, prompt: "Researching over-removal of legitimate content", correctAnswer: "A" },
        { id: "t7s3q27", number: 27, prompt: "Finding relevant court cases", correctAnswer: "B" },
        { id: "t7s3q28", number: 28, prompt: "Drafting the rebuttal about publishers", correctAnswer: "B" },
        { id: "t7s3q29", number: 29, prompt: "Booking the seminar room", correctAnswer: "A" },
        { id: "t7s3q30", number: 30, prompt: "Suggesting free speech as a strong angle", correctAnswer: "A" },
      ],
    },
  ],
};

const T7_S4 = {
  id: "lt7-s4",
  sectionNumber: 4,
  title: "The Biology of Coral Reefs",
  context: "A lecturer introduces students to the biology and ecological importance of coral reefs.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture introduces coral reefs, among the most biologically productive ecosystems found anywhere on our planet." },
    { speaker: "Lecturer", text: "Corals themselves are small marine invertebrate animals called polyps, related to jellyfish and sea anemones, which live in large colonies and secrete a hard calcium carbonate skeleton." },
    { speaker: "Lecturer", text: "Over many generations, these accumulated skeletons build up to form the enormous reef structures we recognise, some of which have taken thousands of years to reach their current size." },
    { speaker: "Lecturer", text: "A defining feature of reef-building coral is its close symbiotic relationship with microscopic algae called zooxanthellae, which live directly within the coral's own tissue." },
    { speaker: "Lecturer", text: "These algae photosynthesise, converting sunlight into energy, and share the majority of that energy with their coral host, while the coral in turn provides the algae with a protected, stable environment and essential nutrients." },
    { speaker: "Lecturer", text: "This partnership is remarkably efficient, and is largely why coral reefs can thrive even in nutrient-poor tropical waters that would otherwise struggle to support such dense marine life." },
    { speaker: "Lecturer", text: "Reefs provide habitat for an estimated twenty-five percent of all known marine species, despite covering less than one percent of the ocean floor, making them extraordinarily important centres of overall marine biodiversity." },
    { speaker: "Lecturer", text: "Beyond biodiversity, reefs also provide substantial and measurable economic value to coastal communities, through fishing, tourism, and by acting as a natural barrier that reduces wave energy and coastal erosion during storms." },
    { speaker: "Lecturer", text: "Unfortunately, reefs are highly sensitive to changes in water temperature, and rising ocean temperatures linked to climate change have caused increasingly frequent coral bleaching events, in which stressed coral expels its algae and can eventually die if conditions don't improve." },
    { speaker: "Lecturer", text: "Conservation efforts now increasingly focus on identifying and protecting naturally heat-resistant coral strains, which may prove critical to helping reefs adapt to continued ocean warming in the coming decades." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: Coral Reef Biology",
      summaryTemplate: "Corals are small marine invertebrates called (31)______, related to jellyfish and anemones. They secrete a hard calcium (32)______ skeleton, which builds up over generations to form reefs. Reef-building coral has a symbiotic relationship with microscopic algae called (33)______, which live within the coral's tissue. These algae convert sunlight into energy through (34)______ and share it with the coral. In return, the coral provides the algae with protection and (35)______. This partnership allows reefs to thrive in nutrient-poor (36)______ waters. Reefs provide habitat for around 25 percent of all known marine (37)______, despite covering under 1 percent of the ocean floor. Reefs also reduce coastal (38)______ by acting as a natural barrier against waves. Rising ocean (39)______ have caused increasingly frequent coral bleaching events. Conservation efforts now focus on protecting naturally heat-resistant coral (40)______.",
      questions: [
        { id: "t7s4q31", number: 31, acceptableAnswers: ["polyps"] },
        { id: "t7s4q32", number: 32, acceptableAnswers: ["carbonate"] },
        { id: "t7s4q33", number: 33, acceptableAnswers: ["zooxanthellae"] },
        { id: "t7s4q34", number: 34, acceptableAnswers: ["photosynthesis"] },
        { id: "t7s4q35", number: 35, acceptableAnswers: ["nutrients"] },
        { id: "t7s4q36", number: 36, acceptableAnswers: ["tropical"] },
        { id: "t7s4q37", number: 37, acceptableAnswers: ["species"] },
        { id: "t7s4q38", number: 38, acceptableAnswers: ["erosion"] },
        { id: "t7s4q39", number: 39, acceptableAnswers: ["temperatures"] },
        { id: "t7s4q40", number: 40, acceptableAnswers: ["strains"] },
      ],
    },
  ],
};

const LISTENING_TEST_7 = { id: "ltest-7", number: 7, sections: [T7_S1, T7_S2, T7_S3, T7_S4] };

/* ============================================================
   DATA: LISTENING TEST 8
   ============================================================ */
const T8_S1 = {
  id: "lt8-s1",
  sectionNumber: 1,
  title: "Booking Music Festival Tickets",
  context: "A woman phones a festival box office to buy weekend tickets.",
  speakers: ["Agent", "Caller"],
  turns: [
    { speaker: "Agent", text: "Hello, Riverside Festival box office, this is Kate." },
    { speaker: "Caller", text: "Hi, I'd like to buy tickets for the festival this summer." },
    { speaker: "Agent", text: "Sure, are you looking at day tickets or the full weekend pass?" },
    { speaker: "Caller", text: "The full weekend, for two people." },
    { speaker: "Agent", text: "Great, the weekend pass is one hundred and thirty-five pounds per person, which covers all three days, Friday to Sunday." },
    { speaker: "Caller", text: "Does that include camping?" },
    { speaker: "Agent", text: "Basic camping is included, but if you'd like the upgraded quiet camping area, that's an extra twenty pounds per person." },
    { speaker: "Caller", text: "We'll take the upgrade actually, we'd prefer somewhere quieter." },
    { speaker: "Agent", text: "Good choice. Would you like car parking as well? That's a separate fifteen pound fee per vehicle for the whole weekend." },
    { speaker: "Caller", text: "Yes, we'll need parking." },
    { speaker: "Agent", text: "Alright. Do either of you require any accessibility arrangements?" },
    { speaker: "Caller", text: "No, we're both fine, thank you." },
    { speaker: "Agent", text: "Great. And will you need wristband delivery, or will you collect on arrival?" },
    { speaker: "Caller", text: "Delivery would be easier, if that's an option." },
    { speaker: "Agent", text: "It is, delivery is a flat five pound fee regardless of how many tickets. Could I take your name for the order?" },
    { speaker: "Caller", text: "It's Sophie Lindqvist, that's L-I-N-D-Q-V-I-S-T." },
    { speaker: "Agent", text: "Thank you, Sophie. And an email for the confirmation?" },
    { speaker: "Caller", text: "It's sophie dot l nine nine, at protonmail dot com." },
    { speaker: "Agent", text: "Perfect, and a contact number in case we need to reach you?" },
    { speaker: "Caller", text: "It's oh seven six three, four four, zero one two eight." },
    { speaker: "Agent", text: "All set, I'll process that now and send confirmation shortly." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "FESTIVAL TICKET ORDER FORM",
      questions: [
        { id: "t8s1q1", number: 1, prompt: "Ticket type:", acceptableAnswers: ["weekend pass", "full weekend"] },
        { id: "t8s1q2", number: 2, prompt: "Number of tickets:", acceptableAnswers: ["2", "two"] },
        { id: "t8s1q3", number: 3, prompt: "Price per person: £", acceptableAnswers: ["135", "one hundred and thirty-five"] },
        { id: "t8s1q4", number: 4, prompt: "Camping upgrade cost per person: £", acceptableAnswers: ["20", "twenty"] },
        { id: "t8s1q5", number: 5, prompt: "Parking fee per vehicle: £", acceptableAnswers: ["15", "fifteen"] },
        { id: "t8s1q6", number: 6, prompt: "Wristband delivery fee: £", acceptableAnswers: ["5", "five"] },
        { id: "t8s1q7", number: 7, prompt: "Customer surname:", acceptableAnswers: ["lindqvist"] },
        { id: "t8s1q8", number: 8, prompt: "Email starts with: sophie dot l", acceptableAnswers: ["99", "nine nine"] },
        { id: "t8s1q9", number: 9, prompt: "Contact number:", acceptableAnswers: ["0763440128", "07634 40128", "0763 44 0128"] },
        { id: "t8s1q10", number: 10, prompt: "Festival days covered:", acceptableAnswers: ["friday to sunday", "3 days", "three days"] },
      ],
    },
  ],
};

const T8_S2 = {
  id: "lt8-s2",
  sectionNumber: 2,
  title: "Local Farmers Market Talk",
  context: "A market organiser talks about how the weekly farmers market operates.",
  speakers: ["Organiser"],
  turns: [
    { speaker: "Organiser", text: "Good morning everyone, thanks for coming to learn more about our weekly farmers market." },
    { speaker: "Organiser", text: "The market runs every Saturday from eight until one, rain or shine, in the main square." },
    { speaker: "Organiser", text: "We currently host around forty stalls, roughly split between fresh produce, baked goods, and local crafts." },
    { speaker: "Organiser", text: "All our produce vendors are required to source ingredients from within a fifty mile radius, to keep things genuinely local and support nearby farms." },
    { speaker: "Organiser", text: "If you're a shopper, I'd recommend arriving early, ideally before nine, since the most popular stalls, like our organic vegetable stand, often sell out by late morning." },
    { speaker: "Organiser", text: "We also have a small seating area near the fountain if you'd like to enjoy a coffee or snack while you browse." },
    { speaker: "Organiser", text: "For payment, most stalls accept card now, though a few of the smaller craft vendors are still cash only, so it's worth carrying a little cash just in case." },
    { speaker: "Organiser", text: "If you're interested in becoming a vendor yourself, stall fees are twenty-five pounds for a half day, and applications should be submitted at least one month in advance." },
    { speaker: "Organiser", text: "We also run a special seasonal market twice a year, once in December for the holidays and once in June for midsummer, both with extended hours until four in the afternoon." },
    { speaker: "Organiser", text: "Finally, dogs are welcome at the market, but please keep them on a lead at all times given how busy it can get." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t8s2q11", number: 11, prompt: "What time does the market open?", options: ["7am", "8am", "9am", "10am"], correctAnswer: "8am" },
        { id: "t8s2q12", number: 12, prompt: "How many stalls does the market currently host?", options: ["20", "30", "40", "50"], correctAnswer: "40" },
        { id: "t8s2q13", number: 13, prompt: "What sourcing radius must produce vendors follow?", options: ["20 miles", "50 miles", "100 miles", "no restriction"], correctAnswer: "50 miles" },
        { id: "t8s2q14", number: 14, prompt: "What payment method do a few smaller vendors only accept?", options: ["card only", "cash only", "mobile payment only", "cheques"], correctAnswer: "cash only" },
        { id: "t8s2q15", number: 15, prompt: "What must dog owners do at the market?", options: ["leave dogs at home", "keep dogs on a lead", "register dogs in advance", "pay a dog fee"], correctAnswer: "keep dogs on a lead" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t8s2q16", number: 16, prompt: "Recommended arrival time to catch popular stalls: before", acceptableAnswers: ["nine", "9", "9am"] },
        { id: "t8s2q17", number: 17, prompt: "Stall fee for vendors (half day): £", acceptableAnswers: ["25", "twenty-five"] },
        { id: "t8s2q18", number: 18, prompt: "Vendor applications required how far in advance:", acceptableAnswers: ["one month", "a month"] },
        { id: "t8s2q19", number: 19, prompt: "Seasonal markets held in December and", acceptableAnswers: ["june"] },
        { id: "t8s2q20", number: 20, prompt: "Seasonal market extended hours until:", acceptableAnswers: ["four", "4pm"] },
      ],
    },
  ],
};

const T8_S3 = {
  id: "lt8-s3",
  sectionNumber: 3,
  title: "Charity Fundraising Event Planning",
  context: "Two students, Ella and Ryan, finalise plans for a charity quiz night.",
  speakers: ["Ella", "Ryan"],
  turns: [
    { speaker: "Ella", text: "Hi Ryan, we should finalise plans for the charity fundraiser before the committee meeting." },
    { speaker: "Ryan", text: "Yeah, I think we've settled on a charity quiz night, right?" },
    { speaker: "Ella", text: "Right, and I've booked the student union hall for the date, the twenty-third." },
    { speaker: "Ryan", text: "Great. How much are we charging per ticket?" },
    { speaker: "Ella", text: "I was thinking five pounds per person, with all proceeds going to the local homeless shelter." },
    { speaker: "Ryan", text: "That sounds reasonable. Should we also sell some raffle tickets on the night for extra funds?" },
    { speaker: "Ella", text: "Good idea, I can ask a few local businesses to donate raffle prizes." },
    { speaker: "Ryan", text: "I'll help with that too. What about promotion, how are we getting the word out?" },
    { speaker: "Ella", text: "I've already made a poster and I'm going to put it up around campus this week." },
    { speaker: "Ryan", text: "I can handle the social media side, posting on the student union accounts." },
    { speaker: "Ella", text: "Perfect. Do we need to arrange a quizmaster, or is one of us doing that?" },
    { speaker: "Ryan", text: "I think I'll do it, I've hosted a pub quiz before so I'm comfortable with it." },
    { speaker: "Ella", text: "Great, that saves us finding someone else. How many rounds are we planning?" },
    { speaker: "Ryan", text: "I was thinking six rounds, with a short interval halfway through for people to buy more raffle tickets." },
    { speaker: "Ella", text: "Sounds good. Should we also arrange some snacks or refreshments?" },
    { speaker: "Ryan", text: "Yes, I'll ask the union café if they can provide some snacks at cost price." },
    { speaker: "Ella", text: "Great, I'll finalise the budget and share it with the committee by Friday." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t8s3q21", number: 21, prompt: "What type of event have they decided on?", options: ["bake sale", "charity quiz night", "sponsored walk", "auction"], correctAnswer: "charity quiz night" },
        { id: "t8s3q22", number: 22, prompt: "What charity will proceeds go to?", options: ["an animal shelter", "a homeless shelter", "a children's hospital", "a wildlife fund"], correctAnswer: "a homeless shelter" },
        { id: "t8s3q23", number: 23, prompt: "How much is a ticket?", options: ["£3", "£5", "£8", "£10"], correctAnswer: "£5" },
        { id: "t8s3q24", number: 24, prompt: "Who will be the quizmaster?", options: ["Ella", "Ryan", "a hired professional", "undecided"], correctAnswer: "Ryan" },
        { id: "t8s3q25", number: 25, prompt: "How many quiz rounds are planned?", options: ["four", "five", "six", "eight"], correctAnswer: "six" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t8s3q26", number: 26, prompt: "What has Ella already made to promote the event?", acceptableAnswers: ["a poster", "poster"] },
        { id: "t8s3q27", number: 27, prompt: "What will Ryan handle for promotion?", acceptableAnswers: ["social media"] },
        { id: "t8s3q28", number: 28, prompt: "What will happen during the interval?", acceptableAnswers: ["selling raffle tickets", "buying more raffle tickets"] },
        { id: "t8s3q29", number: 29, prompt: "Who will Ryan ask about providing snacks?", acceptableAnswers: ["the union café", "union café"] },
        { id: "t8s3q30", number: 30, prompt: "By when will Ella share the budget with the committee?", acceptableAnswers: ["friday"] },
      ],
    },
  ],
};

const T8_S4 = {
  id: "lt8-s4",
  sectionNumber: 4,
  title: "The History of the Wheel",
  context: "A lecturer traces the invention and development of the wheel.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture looks at the wheel, often cited as one of humanity's most consequential inventions." },
    { speaker: "Lecturer", text: "Interestingly, the wheel appears to have been invented relatively late compared to other major technologies, well after agriculture, pottery, and even early metalworking had already been developed." },
    { speaker: "Lecturer", text: "The earliest evidence of wheeled vehicles comes from Mesopotamia, dating to roughly thirty-five hundred BCE, though the wheel itself may have first been developed for pottery, not transport." },
    { speaker: "Lecturer", text: "Early potter's wheels, used for shaping clay, likely predate wheeled carts by several centuries, suggesting the underlying rotational concept was adapted for transport only after being established elsewhere first." },
    { speaker: "Lecturer", text: "The earliest wheels for vehicles were simple solid wooden discs, cut from tree trunks, which were heavy and prone to cracking under sustained use." },
    { speaker: "Lecturer", text: "A major advance came with the development of the spoked wheel, appearing in the region of the Caucasus and Central Asia around two thousand BCE, which was considerably lighter while remaining structurally strong." },
    { speaker: "Lecturer", text: "This lighter spoked design proved especially significant for military technology, enabling much faster, more manoeuvrable horse-drawn war chariots than heavy solid wheels could ever have allowed." },
    { speaker: "Lecturer", text: "Wheeled transport spread relatively slowly across different world regions, and notably, several major civilisations in the Americas developed wheeled toys but never adopted wheels for practical transport, likely due to a lack of suitable domesticated draft animals in the region." },
    { speaker: "Lecturer", text: "The Romans later made substantial further advances in wheel and road engineering, including standardised wheel spacing across their empire, which considerably eased long-distance transport and trade throughout Roman territories." },
    { speaker: "Lecturer", text: "Modern wheel technology continued advancing well into more recent history, with the pneumatic, or air-filled, rubber tyre, patented in the eighteen forties, dramatically improving ride comfort and vehicle performance compared to solid rubber or wooden wheels." },
    { speaker: "Lecturer", text: "Today, the wheel remains fundamental to transport, industry, and machinery worldwide, and its basic underlying rotational principle also underpins countless other unrelated technologies, from clocks and gears to modern turbines and hard disk drives." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: The History of the Wheel",
      summaryTemplate: "The wheel was invented relatively (31)______ compared to other technologies such as agriculture and pottery. The earliest evidence of wheeled vehicles comes from (32)______, dating to around 3500 BCE. The wheel may have first been used for (33)______, before being adapted for transport. Early vehicle wheels were solid wooden (34)______, which were heavy and prone to cracking. The spoked wheel, developed around 2000 BCE, was much (35)______ while remaining strong. This design was especially significant for military (36)______, enabling faster war chariots. Some civilisations in the (37)______ developed wheeled toys but never used wheels for transport. The (38)______ later standardised wheel spacing across their empire. The pneumatic rubber (39)______ was patented in the 1840s, improving ride comfort. Today, the wheel's rotational principle underpins technologies such as clocks and (40)______.",
      questions: [
        { id: "t8s4q31", number: 31, acceptableAnswers: ["late"] },
        { id: "t8s4q32", number: 32, acceptableAnswers: ["mesopotamia"] },
        { id: "t8s4q33", number: 33, acceptableAnswers: ["pottery"] },
        { id: "t8s4q34", number: 34, acceptableAnswers: ["discs"] },
        { id: "t8s4q35", number: 35, acceptableAnswers: ["lighter"] },
        { id: "t8s4q36", number: 36, acceptableAnswers: ["technology"] },
        { id: "t8s4q37", number: 37, acceptableAnswers: ["americas"] },
        { id: "t8s4q38", number: 38, acceptableAnswers: ["romans"] },
        { id: "t8s4q39", number: 39, acceptableAnswers: ["tyre", "tire"] },
        { id: "t8s4q40", number: 40, acceptableAnswers: ["turbines"] },
      ],
    },
  ],
};

const LISTENING_TEST_8 = { id: "ltest-8", number: 8, sections: [T8_S1, T8_S2, T8_S3, T8_S4] };

/* ============================================================
   DATA: LISTENING TEST 9
   ============================================================ */
const T9_S1 = {
  id: "lt9-s1",
  sectionNumber: 1,
  title: "Home Broadband Installation Enquiry",
  context: "A woman phones a broadband provider to set up internet at a new flat.",
  speakers: ["Agent", "Caller"],
  turns: [
    { speaker: "Agent", text: "Good afternoon, ConnectNet, this is Harry, how can I help?" },
    { speaker: "Caller", text: "Hi, I'm moving into a new flat and need to set up broadband." },
    { speaker: "Agent", text: "No problem, do you know your new address already?" },
    { speaker: "Caller", text: "Yes, it's Flat 4, 22 Willow Street." },
    { speaker: "Agent", text: "Great, let me check availability there. Good news, fibre broadband is available at that address." },
    { speaker: "Caller", text: "What speeds do you offer?" },
    { speaker: "Agent", text: "We have two main packages: Standard Fibre at sixty-three megabits per second, and Ultra Fibre at one hundred and forty-five megabits per second." },
    { speaker: "Caller", text: "I think Standard should be enough for us. How much is that monthly?" },
    { speaker: "Agent", text: "Standard Fibre is twenty-eight pounds a month on an eighteen-month contract." },
    { speaker: "Caller", text: "Is there an installation fee?" },
    { speaker: "Agent", text: "Normally there's a forty-five pound setup fee, but that's waived if you sign up for eighteen months, which you're already considering." },
    { speaker: "Caller", text: "Great, so no installation fee then. How long does installation typically take to arrange?" },
    { speaker: "Agent", text: "Usually about ten days from signing up to an engineer visit, though it can occasionally be sooner depending on demand in your area." },
    { speaker: "Caller", text: "That's fine, we're not moving in for another two weeks anyway. Do I need to be home for the installation?" },
    { speaker: "Agent", text: "Yes, an adult needs to be present, and appointments are typically a two-hour window, either morning or afternoon." },
    { speaker: "Caller", text: "Understood. Could I book someone to come, say, in about two weeks?" },
    { speaker: "Agent", text: "Sure, could I take your name to set up the account? It's Amara Okafor, that's O-K-A-F-O-R." },
    { speaker: "Agent", text: "Thank you, Amara. And a contact number, please?" },
    { speaker: "Caller", text: "It's oh seven nine nine, one two, six six three five." },
    { speaker: "Agent", text: "Perfect, I'll get that booking arranged and email you the confirmation." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "BROADBAND INSTALLATION FORM",
      questions: [
        { id: "t9s1q1", number: 1, prompt: "New address: Flat 4, 22", acceptableAnswers: ["willow street", "willow"] },
        { id: "t9s1q2", number: 2, prompt: "Package chosen:", acceptableAnswers: ["standard fibre", "standard"] },
        { id: "t9s1q3", number: 3, prompt: "Standard Fibre speed:", acceptableAnswers: ["63 mbps", "63"] },
        { id: "t9s1q4", number: 4, prompt: "Monthly cost: £", acceptableAnswers: ["28", "twenty-eight"] },
        { id: "t9s1q5", number: 5, prompt: "Contract length:", acceptableAnswers: ["18 months", "eighteen months"] },
        { id: "t9s1q6", number: 6, prompt: "Normal installation fee (waived): £", acceptableAnswers: ["45", "forty-five"] },
        { id: "t9s1q7", number: 7, prompt: "Typical wait for engineer visit:", acceptableAnswers: ["10 days", "ten days"] },
        { id: "t9s1q8", number: 8, prompt: "Who must be present for installation:", acceptableAnswers: ["an adult", "adult"] },
        { id: "t9s1q9", number: 9, prompt: "Customer surname:", acceptableAnswers: ["okafor"] },
        { id: "t9s1q10", number: 10, prompt: "Contact number:", acceptableAnswers: ["0799126635", "07991 26635", "0799 12 6635"] },
      ],
    },
  ],
};

const T9_S2 = {
  id: "lt9-s2",
  sectionNumber: 2,
  title: "Public Library Services Introduction",
  context: "A librarian explains the layout, membership, and services of a public library.",
  speakers: ["Librarian"],
  turns: [
    { speaker: "Librarian", text: "Welcome to Fairfield Public Library, I'll take a few minutes to explain what we offer." },
    { speaker: "Librarian", text: "The library is spread across two floors. The ground floor holds our general fiction and non-fiction collections, along with the children's section at the far end." },
    { speaker: "Librarian", text: "Upstairs on the first floor, you'll find our reference section, local history archives, and several quiet study rooms available to book." },
    { speaker: "Librarian", text: "Membership is free for local residents, and you'll need proof of address to register, such as a utility bill or bank statement." },
    { speaker: "Librarian", text: "With your library card, you can borrow up to twelve items at a time, for a loan period of three weeks, with the option to renew online if nobody else has reserved the item." },
    { speaker: "Librarian", text: "We also offer free wifi throughout the building, and there are twenty public computers available on a first-come, first-served basis, with a maximum session of one hour per visit." },
    { speaker: "Librarian", text: "For printing, it's ten pence per page for black and white, and thirty pence per page for colour." },
    { speaker: "Librarian", text: "The study rooms upstairs can be booked online up to two weeks in advance, and each booking is limited to a maximum of two hours per day per person." },
    { speaker: "Librarian", text: "We run a regular programme of events too, including a weekly children's storytime on Wednesday mornings, and a monthly book club that meets on the first Tuesday evening of each month." },
    { speaker: "Librarian", text: "Finally, if you return an item late, there's a small fine of ten pence per day per item, capped at a maximum of five pounds per item." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which floor is each of the following on?",
      options: [
        { letter: "A", label: "Ground floor" },
        { letter: "B", label: "First floor" },
      ],
      questions: [
        { id: "t9s2q11", number: 11, prompt: "Fiction and non-fiction collections", correctAnswer: "A" },
        { id: "t9s2q12", number: 12, prompt: "Children's section", correctAnswer: "A" },
        { id: "t9s2q13", number: 13, prompt: "Reference section", correctAnswer: "B" },
        { id: "t9s2q14", number: 14, prompt: "Local history archives", correctAnswer: "B" },
        { id: "t9s2q15", number: 15, prompt: "Study rooms", correctAnswer: "B" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t9s2q16", number: 16, prompt: "Maximum items you can borrow at once:", acceptableAnswers: ["12", "twelve"] },
        { id: "t9s2q17", number: 17, prompt: "Loan period:", acceptableAnswers: ["3 weeks", "three weeks"] },
        { id: "t9s2q18", number: 18, prompt: "Maximum computer session length:", acceptableAnswers: ["1 hour", "one hour"] },
        { id: "t9s2q19", number: 19, prompt: "Colour printing cost per page:", acceptableAnswers: ["30p", "thirty pence", "30 pence"] },
        { id: "t9s2q20", number: 20, prompt: "Late return fine per day per item:", acceptableAnswers: ["10p", "ten pence", "10 pence"] },
      ],
    },
  ],
};

const T9_S3 = {
  id: "lt9-s3",
  sectionNumber: 3,
  title: "Planning a Robotics Competition Entry",
  context: "Two students, Felix and Grace, finalise their robot design before a competition.",
  speakers: ["Felix", "Grace"],
  turns: [
    { speaker: "Felix", text: "Hi Grace, we need to finalise our robot design before the regional competition next month." },
    { speaker: "Grace", text: "Yeah, I think we should stick with the wheeled design rather than switching to the tracked version we discussed." },
    { speaker: "Felix", text: "I agree, wheels should be faster on the smooth competition floor anyway." },
    { speaker: "Grace", text: "Good, that decision's settled then. What about the gripper arm, have you finished testing it?" },
    { speaker: "Felix", text: "Almost, it's working but it's still a bit slow picking up the smaller objects." },
    { speaker: "Grace", text: "Could we adjust the grip strength setting, or is it a hardware issue?" },
    { speaker: "Felix", text: "I think it's software, I just need to tweak the response timing in the code." },
    { speaker: "Grace", text: "Okay, I'll leave that with you then. Should we run a full practice round this week?" },
    { speaker: "Felix", text: "Definitely, how about Thursday, after our afternoon lecture?" },
    { speaker: "Grace", text: "Works for me. Do we need to book the workshop room, or is it open access?" },
    { speaker: "Felix", text: "We need to book it, I'll do that today since slots fill up fast before competitions." },
    { speaker: "Grace", text: "Thanks. Also, don't forget we need to submit our technical documentation by the fifth, that's separate from the actual competition day." },
    { speaker: "Felix", text: "Right, I'll start drafting that this weekend since it usually takes longer than expected." },
    { speaker: "Grace", text: "Good plan. And who's presenting to the judges on the day, you or me?" },
    { speaker: "Felix", text: "I think you should, you're better at explaining things clearly under pressure." },
    { speaker: "Grace", text: "Fair enough, I'll prepare some talking points in advance then." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t9s3q21", number: 21, prompt: "What design have they settled on?", options: ["tracked design", "wheeled design", "legged design", "hybrid design"], correctAnswer: "wheeled design" },
        { id: "t9s3q22", number: 22, prompt: "What issue does the gripper arm currently have?", options: ["it's too weak", "it's too slow with smaller objects", "it doesn't work at all", "it's too heavy"], correctAnswer: "it's too slow with smaller objects" },
        { id: "t9s3q23", number: 23, prompt: "What does Felix think is causing the gripper issue?", options: ["a hardware fault", "a software timing issue", "a battery problem", "a wiring fault"], correctAnswer: "a software timing issue" },
        { id: "t9s3q24", number: 24, prompt: "When will they run a full practice round?", options: ["Tuesday", "Wednesday", "Thursday", "Friday"], correctAnswer: "Thursday" },
        { id: "t9s3q25", number: 25, prompt: "By when must technical documentation be submitted?", options: ["the 1st", "the 5th", "the 10th", "the day of competition"], correctAnswer: "the 5th" },
      ],
    },
    {
      type: "matching",
      matchingPrompt: "Who is responsible for each task?",
      options: [
        { letter: "A", label: "Felix" },
        { letter: "B", label: "Grace" },
      ],
      questions: [
        { id: "t9s3q26", number: 26, prompt: "Fixing the gripper arm software", correctAnswer: "A" },
        { id: "t9s3q27", number: 27, prompt: "Booking the workshop room", correctAnswer: "A" },
        { id: "t9s3q28", number: 28, prompt: "Drafting technical documentation", correctAnswer: "A" },
        { id: "t9s3q29", number: 29, prompt: "Presenting to the judges", correctAnswer: "B" },
        { id: "t9s3q30", number: 30, prompt: "Preparing talking points", correctAnswer: "B" },
      ],
    },
  ],
};

const T9_S4 = {
  id: "lt9-s4",
  sectionNumber: 4,
  title: "The Economics of Supply and Demand",
  context: "A lecturer explains the foundational economic principles of supply and demand.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today we're returning to one of the most foundational concepts in economics: supply and demand." },
    { speaker: "Lecturer", text: "The law of demand states that, all else being equal, as the price of a good rises, the quantity that consumers are willing to buy tends to fall, and vice versa." },
    { speaker: "Lecturer", text: "This inverse relationship can be visually represented as a downward-sloping demand curve, plotting price against the quantity consumers wish to purchase at that price." },
    { speaker: "Lecturer", text: "The law of supply works in the opposite direction: as price rises, producers are generally willing to supply a greater quantity, since higher prices make production more profitable, resulting in an upward-sloping supply curve." },
    { speaker: "Lecturer", text: "The point where these two curves intersect is called the equilibrium price, the price at which the quantity consumers want to buy exactly matches the quantity producers want to sell." },
    { speaker: "Lecturer", text: "When prices are set above equilibrium, a surplus occurs, since suppliers produce more than consumers are willing to buy at that price, and this typically pushes prices back down as sellers compete to move unsold stock." },
    { speaker: "Lecturer", text: "Conversely, when prices are set below equilibrium, a shortage occurs, and this scarcity tends to push prices back upward as consumers compete for limited available supply." },
    { speaker: "Lecturer", text: "Various factors can shift these curves entirely, rather than simply moving along them. For demand, factors include changes in consumer income, tastes, or the price of related substitute or complementary goods." },
    { speaker: "Lecturer", text: "For supply, key shifting factors include production costs, technological improvements, and the number of firms actively operating within a given market." },
    { speaker: "Lecturer", text: "Economists also use the concept of elasticity to describe how responsive quantity demanded or supplied is to a change in price; goods with few available substitutes, such as essential medication, tend to have relatively inelastic demand, meaning quantity demanded doesn't change dramatically even with significant price changes." },
    { speaker: "Lecturer", text: "Understanding these fundamental dynamics helps explain a wide range of real-world phenomena, from simple everyday price fluctuations to more complex government policy debates around price controls such as rent caps or minimum wage laws." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: Supply and Demand",
      summaryTemplate: "The law of (31)______ states that as price rises, the quantity consumers are willing to buy tends to fall. This creates a downward-sloping demand (32)______. The law of supply states that as price rises, producers supply a (33)______ quantity, creating an upward-sloping curve. The point where supply and demand curves intersect is called the (34)______ price. When prices are set above this point, a (35)______ occurs, as producers supply more than is bought. When prices are set below this point, a (36)______ occurs, pushing prices back up. Demand curves can shift due to changes in consumer (37)______, tastes, or the price of related goods. Supply curves can shift due to production costs and (38)______ improvements. The concept of (39)______ describes how responsive demand or supply is to price changes. Goods with few substitutes, like essential (40)______, tend to have inelastic demand.",
      questions: [
        { id: "t9s4q31", number: 31, acceptableAnswers: ["demand"] },
        { id: "t9s4q32", number: 32, acceptableAnswers: ["curve"] },
        { id: "t9s4q33", number: 33, acceptableAnswers: ["greater", "larger"] },
        { id: "t9s4q34", number: 34, acceptableAnswers: ["equilibrium"] },
        { id: "t9s4q35", number: 35, acceptableAnswers: ["surplus"] },
        { id: "t9s4q36", number: 36, acceptableAnswers: ["shortage"] },
        { id: "t9s4q37", number: 37, acceptableAnswers: ["income"] },
        { id: "t9s4q38", number: 38, acceptableAnswers: ["technological"] },
        { id: "t9s4q39", number: 39, acceptableAnswers: ["elasticity"] },
        { id: "t9s4q40", number: 40, acceptableAnswers: ["medication"] },
      ],
    },
  ],
};

const LISTENING_TEST_9 = { id: "ltest-9", number: 9, sections: [T9_S1, T9_S2, T9_S3, T9_S4] };

/* ============================================================
   DATA: LISTENING TEST 10
   ============================================================ */
const T10_S1 = {
  id: "lt10-s1",
  sectionNumber: 1,
  title: "Booking an Airport Taxi Transfer",
  context: "A man phones a taxi company to book an airport transfer.",
  speakers: ["Operator", "Caller"],
  turns: [
    { speaker: "Operator", text: "Good evening, SkyLink Transfers, this is Ben." },
    { speaker: "Caller", text: "Hi, I need to book a taxi to the airport for an early flight next week." },
    { speaker: "Operator", text: "Sure, what date and time do you need picking up?" },
    { speaker: "Caller", text: "It's the ninth, and my flight is at seven am, so I'd like pickup at half four." },
    { speaker: "Operator", text: "Got it, four thirty on the ninth. What's the pickup address?" },
    { speaker: "Caller", text: "It's 14 Ashford Road." },
    { speaker: "Operator", text: "Thank you. Which airport and terminal are you flying from?" },
    { speaker: "Caller", text: "Gateway Airport, Terminal 2." },
    { speaker: "Operator", text: "Perfect. How many passengers, and do you have much luggage?" },
    { speaker: "Caller", text: "Just myself, with one large suitcase and a carry-on bag." },
    { speaker: "Operator", text: "That's fine for our standard car. The fare for that route is thirty-eight pounds, fixed regardless of traffic." },
    { speaker: "Caller", text: "Great, that's helpful to know in advance. Do you accept card payment in the car?" },
    { speaker: "Operator", text: "Yes, card or cash both work, though if you'd prefer, you can also prepay online and skip payment entirely on the day." },
    { speaker: "Caller", text: "I'll just pay in the car, that's easier for me. Do you provide flight tracking in case my flight time changes?" },
    { speaker: "Operator", text: "We do, just give us your flight number and we automatically adjust your pickup time if there are delays." },
    { speaker: "Caller", text: "That's great, it's flight number BA two two seven." },
    { speaker: "Operator", text: "Noted. Could I take your name for the booking?" },
    { speaker: "Caller", text: "It's Victor Nowak, that's N-O-W-A-K." },
    { speaker: "Operator", text: "Thank you, Victor, and a contact number in case the driver needs to reach you?" },
    { speaker: "Caller", text: "It's oh seven eight eight, six one, four four zero nine." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "AIRPORT TRANSFER BOOKING FORM",
      questions: [
        { id: "t10s1q1", number: 1, prompt: "Pickup date: the", acceptableAnswers: ["9th", "ninth", "9"] },
        { id: "t10s1q2", number: 2, prompt: "Pickup time:", acceptableAnswers: ["4:30am", "4.30am", "half four"] },
        { id: "t10s1q3", number: 3, prompt: "Pickup address: 14", acceptableAnswers: ["ashford road"] },
        { id: "t10s1q4", number: 4, prompt: "Airport terminal:", acceptableAnswers: ["terminal 2", "2"] },
        { id: "t10s1q5", number: 5, prompt: "Number of passengers:", acceptableAnswers: ["1", "one"] },
        { id: "t10s1q6", number: 6, prompt: "Fare for the route: £", acceptableAnswers: ["38", "thirty-eight"] },
        { id: "t10s1q7", number: 7, prompt: "Payment method chosen:", acceptableAnswers: ["pay in the car", "card or cash in car"] },
        { id: "t10s1q8", number: 8, prompt: "Flight number:", acceptableAnswers: ["ba227", "ba 227"] },
        { id: "t10s1q9", number: 9, prompt: "Customer surname:", acceptableAnswers: ["nowak"] },
        { id: "t10s1q10", number: 10, prompt: "Contact number:", acceptableAnswers: ["0788614409", "07886 14409", "0788 61 4409"] },
      ],
    },
  ],
};

const T10_S2 = {
  id: "lt10-s2",
  sectionNumber: 2,
  title: "Introduction to a Wildlife Park",
  context: "A guide introduces visitors to the layout and rules of a wildlife park.",
  speakers: ["Guide"],
  turns: [
    { speaker: "Guide", text: "Welcome to Oakridge Wildlife Park. Before you head off exploring, let me explain the layout and a few important rules." },
    { speaker: "Guide", text: "The park is divided into four zones. The African Savannah zone is straight ahead from the entrance, home to our giraffes, zebras, and rhinos." },
    { speaker: "Guide", text: "To the left of that is the Asian Forest zone, where you'll find our tigers and red pandas." },
    { speaker: "Guide", text: "Further along, past the lake, is the Australian Outback zone, featuring kangaroos and our newest arrivals, a pair of koalas." },
    { speaker: "Guide", text: "And finally, at the far end of the park is the Reptile House, an indoor exhibit that's especially popular on rainy days since it's fully undercover." },
    { speaker: "Guide", text: "We run keeper talks throughout the day, with the tiger talk at eleven, giraffe feeding at one, and the reptile handling session at half past two." },
    { speaker: "Guide", text: "Please note that the safari train, which takes visitors around the African Savannah zone, requires a separate ticket, an extra three pounds per person." },
    { speaker: "Guide", text: "General admission is eighteen pounds for adults and twelve pounds for children under sixteen." },
    { speaker: "Guide", text: "There are picnic areas near the lake, but please don't feed any animals your own food, only keeper-approved feed is allowed, available to purchase at feeding stations." },
    { speaker: "Guide", text: "Finally, the park closes at five thirty, but the last entry is at four, so please plan your visit accordingly." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which zone is each animal found in?",
      options: [
        { letter: "A", label: "African Savannah" },
        { letter: "B", label: "Asian Forest" },
        { letter: "C", label: "Australian Outback" },
      ],
      questions: [
        { id: "t10s2q11", number: 11, prompt: "Giraffes", correctAnswer: "A" },
        { id: "t10s2q12", number: 12, prompt: "Tigers", correctAnswer: "B" },
        { id: "t10s2q13", number: 13, prompt: "Koalas", correctAnswer: "C" },
        { id: "t10s2q14", number: 14, prompt: "Red pandas", correctAnswer: "B" },
        { id: "t10s2q15", number: 15, prompt: "Rhinos", correctAnswer: "A" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t10s2q16", number: 16, prompt: "What time is the giraffe feeding?", options: ["11am", "12pm", "1pm", "2:30pm"], correctAnswer: "1pm" },
        { id: "t10s2q17", number: 17, prompt: "How much extra does the safari train cost?", options: ["£2", "£3", "£5", "it's free"], correctAnswer: "£3" },
        { id: "t10s2q18", number: 18, prompt: "What is adult admission?", options: ["£12", "£15", "£18", "£20"], correctAnswer: "£18" },
        { id: "t10s2q19", number: 19, prompt: "What can visitors feed the animals?", options: ["any food they bring", "only keeper-approved feed", "nothing at all", "only fruit"], correctAnswer: "only keeper-approved feed" },
        { id: "t10s2q20", number: 20, prompt: "What time is the last entry to the park?", options: ["3pm", "4pm", "4:30pm", "5:30pm"], correctAnswer: "4pm" },
      ],
    },
  ],
};

const T10_S3 = {
  id: "lt10-s3",
  sectionNumber: 3,
  title: "Preparing for an Academic Conference Submission",
  context: "Two postgraduate students, Hana and Marcus, discuss submitting a paper to an academic conference.",
  speakers: ["Hana", "Marcus"],
  turns: [
    { speaker: "Hana", text: "Marcus, have you looked at the submission guidelines for the conference yet?" },
    { speaker: "Marcus", text: "Yes, the abstract needs to be under three hundred words, and the deadline is the twentieth." },
    { speaker: "Hana", text: "Okay, that gives us about two weeks. Should we submit our current dataset findings, or wait for the follow-up results?" },
    { speaker: "Marcus", text: "I think we should submit now with current findings, we can always present updated results at the conference itself if they're ready by then." },
    { speaker: "Hana", text: "That makes sense, waiting could mean missing the deadline entirely." },
    { speaker: "Marcus", text: "Agreed. Who's drafting the abstract, you or me?" },
    { speaker: "Hana", text: "I can do a first draft since I'm most familiar with the methodology section." },
    { speaker: "Marcus", text: "Perfect, I'll focus on drafting the results summary since I ran the statistical analysis." },
    { speaker: "Hana", text: "Sounds good. Should we ask our supervisor to review it before submitting?" },
    { speaker: "Marcus", text: "Definitely, I think that's actually required by the department anyway before any conference submission." },
    { speaker: "Hana", text: "Right, I forgot about that policy. Let's aim to have a draft ready three days before the deadline, to leave time for her feedback." },
    { speaker: "Marcus", text: "Good idea. Also, do we need to register for the conference separately from submitting the abstract?" },
    { speaker: "Hana", text: "Yes, registration is separate, and it's not required until after acceptance is confirmed." },
    { speaker: "Marcus", text: "That's a relief, one less thing to worry about right now." },
    { speaker: "Hana", text: "Agreed. I'll email our supervisor today to let her know a draft is coming." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t10s3q21", number: 21, prompt: "What is the maximum abstract word count?", options: ["200 words", "250 words", "300 words", "500 words"], correctAnswer: "300 words" },
        { id: "t10s3q22", number: 22, prompt: "What did they decide about the dataset?", options: ["wait for follow-up results", "submit now with current findings", "cancel the submission", "use last year's data"], correctAnswer: "submit now with current findings" },
        { id: "t10s3q23", number: 23, prompt: "Why must their supervisor review the abstract?", options: ["it's a personal preference", "it's required by the department", "the conference requires it", "it's optional but recommended"], correctAnswer: "it's required by the department" },
        { id: "t10s3q24", number: 24, prompt: "How many days before the deadline do they want a draft ready?", options: ["1 day", "3 days", "5 days", "7 days"], correctAnswer: "3 days" },
        { id: "t10s3q25", number: 25, prompt: "When is conference registration required?", options: ["before submitting the abstract", "after acceptance is confirmed", "on the day of the conference", "it's not required"], correctAnswer: "after acceptance is confirmed" },
      ],
    },
    {
      type: "matching",
      matchingPrompt: "Who will draft each section?",
      options: [
        { letter: "A", label: "Hana" },
        { letter: "B", label: "Marcus" },
      ],
      questions: [
        { id: "t10s3q26", number: 26, prompt: "Abstract first draft", correctAnswer: "A" },
        { id: "t10s3q27", number: 27, prompt: "Results summary", correctAnswer: "B" },
        { id: "t10s3q28", number: 28, prompt: "Emailing the supervisor", correctAnswer: "A" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t10s3q29", number: 29, prompt: "What is the submission deadline date?", acceptableAnswers: ["the 20th", "20th"] },
        { id: "t10s3q30", number: 30, prompt: "Why is Hana drafting the abstract rather than Marcus?", acceptableAnswers: ["familiar with methodology", "she knows the methodology"] },
      ],
    },
  ],
};

const T10_S4 = {
  id: "lt10-s4",
  sectionNumber: 4,
  title: "The History of the Telescope",
  context: "A lecturer traces the development and impact of the telescope.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "This lecture covers the history of the telescope, an instrument that fundamentally transformed our understanding of the universe." },
    { speaker: "Lecturer", text: "The first practical telescopes appeared in the Netherlands in the early seventeenth century, generally credited to spectacle maker Hans Lippershey, who applied for a patent in sixteen oh eight." },
    { speaker: "Lecturer", text: "These earliest telescopes used simple glass lenses, and are now known as refracting telescopes, since they work by refracting, or bending, light through curved glass to magnify a distant image." },
    { speaker: "Lecturer", text: "Galileo Galilei heard about this new invention and, without ever having seen an actual working example, built his own improved version within roughly a year, achieving considerably higher magnification than the original Dutch design." },
    { speaker: "Lecturer", text: "Galileo was among the first to turn a telescope toward the night sky, and his observations, including craters on the Moon and four moons orbiting Jupiter, provided compelling evidence against the then-dominant view that all celestial bodies orbited the Earth." },
    { speaker: "Lecturer", text: "Early refracting telescopes suffered from a significant optical flaw called chromatic aberration, in which different colours of light focus at slightly different points, producing a blurred, colour-fringed image." },
    { speaker: "Lecturer", text: "Isaac Newton addressed this problem in sixteen sixty-eight by inventing the reflecting telescope, which uses a curved mirror instead of a lens to gather and focus light, largely avoiding the chromatic aberration problem entirely." },
    { speaker: "Lecturer", text: "Reflecting telescope designs subsequently became dominant for large astronomical instruments, since mirrors can be manufactured considerably larger than lenses without sagging or distorting under their own weight." },
    { speaker: "Lecturer", text: "The twentieth century saw the launch of space-based telescopes, most famously the Hubble Space Telescope in nineteen ninety, which avoids the image-blurring effects of Earth's atmosphere entirely by observing from orbit." },
    { speaker: "Lecturer", text: "More recently, the James Webb Space Telescope, launched in twenty twenty-two, uses infrared observation capabilities to see even further back in cosmic time than Hubble, observing some of the earliest galaxies that formed after the Big Bang." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: The History of the Telescope",
      summaryTemplate: "The first practical telescopes appeared in the Netherlands, credited to spectacle maker Hans (31)______, who applied for a patent in 1608. Early telescopes used glass lenses and are known as (32)______ telescopes. Galileo built an improved version and observed craters on the Moon and four moons orbiting (33)______. His observations challenged the view that all celestial bodies orbited the (34)______. Early telescopes suffered from a flaw called chromatic (35)______, causing blurred, colour-fringed images. Isaac Newton addressed this in 1668 by inventing the (36)______ telescope, which uses a mirror instead of a lens. Mirrors can be made larger than lenses without (37)______ under their own weight. The Hubble Space Telescope launched in (38)______ and avoids atmospheric blurring by observing from orbit. The James Webb Space Telescope, launched in 2022, uses (39)______ observation to see further back in cosmic time. It has observed some of the earliest (40)______ formed after the Big Bang.",
      questions: [
        { id: "t10s4q31", number: 31, acceptableAnswers: ["lippershey"] },
        { id: "t10s4q32", number: 32, acceptableAnswers: ["refracting"] },
        { id: "t10s4q33", number: 33, acceptableAnswers: ["jupiter"] },
        { id: "t10s4q34", number: 34, acceptableAnswers: ["earth"] },
        { id: "t10s4q35", number: 35, acceptableAnswers: ["aberration"] },
        { id: "t10s4q36", number: 36, acceptableAnswers: ["reflecting"] },
        { id: "t10s4q37", number: 37, acceptableAnswers: ["sagging"] },
        { id: "t10s4q38", number: 38, acceptableAnswers: ["1990"] },
        { id: "t10s4q39", number: 39, acceptableAnswers: ["infrared"] },
        { id: "t10s4q40", number: 40, acceptableAnswers: ["galaxies"] },
      ],
    },
  ],
};

const LISTENING_TEST_10 = { id: "ltest-10", number: 10, sections: [T10_S1, T10_S2, T10_S3, T10_S4] };

/* ============================================================
   DATA: LISTENING TEST 11
   ============================================================ */
const T11_S1 = {
  id: "lt11-s1",
  sectionNumber: 1,
  title: "Registering for Summer Camp",
  context: "A parent phones a summer camp to register her son for a week.",
  speakers: ["Coordinator", "Caller"],
  turns: [
    { speaker: "Coordinator", text: "Hello, Camp Willowbrook, this is Sarah speaking." },
    { speaker: "Caller", text: "Hi, I'd like to register my son for one of your summer camp weeks." },
    { speaker: "Coordinator", text: "Great, how old is he?" },
    { speaker: "Caller", text: "He's nine." },
    { speaker: "Coordinator", text: "Perfect, that fits our Explorer group, which is for ages eight to eleven. Which week were you thinking?" },
    { speaker: "Caller", text: "The week of the fourteenth, if there's space." },
    { speaker: "Coordinator", text: "Let me check. Yes, there's space that week. It runs Monday to Friday, nine until four each day." },
    { speaker: "Caller", text: "How much does that cost?" },
    { speaker: "Coordinator", text: "It's one hundred and eighty pounds for the full week, and that includes all activities and lunch each day." },
    { speaker: "Caller", text: "Is there an option for before or after-care, since I can't always get there for nine or pick up right at four?" },
    { speaker: "Coordinator", text: "Yes, we offer early drop-off from eight, and late pick-up until five thirty, for an extra twenty pounds for the week covering both." },
    { speaker: "Caller", text: "That would help a lot, let's add that." },
    { speaker: "Coordinator", text: "No problem. Does your son have any allergies or medical conditions we should be aware of?" },
    { speaker: "Caller", text: "Yes, he has a mild nut allergy, so please make sure that's noted for the kitchen staff." },
    { speaker: "Coordinator", text: "Absolutely, I'll flag that clearly on his file. He should also bring a swimming costume and towel for our Wednesday pool session." },
    { speaker: "Caller", text: "Got it, I'll make sure he has that. Could I give you his details? His name is Leo Whitfield, that's W-H-I-T-F-I-E-L-D." },
    { speaker: "Coordinator", text: "Thank you. And a parent contact number in case we need to reach you during camp?" },
    { speaker: "Caller", text: "It's oh seven nine zero, three three, eight one seven five." },
    { speaker: "Coordinator", text: "Perfect, I'll get him registered for that week now." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "SUMMER CAMP REGISTRATION FORM",
      questions: [
        { id: "t11s1q1", number: 1, prompt: "Child's age:", acceptableAnswers: ["9", "nine"] },
        { id: "t11s1q2", number: 2, prompt: "Group assigned:", acceptableAnswers: ["explorer"] },
        { id: "t11s1q3", number: 3, prompt: "Camp week: the week of the", acceptableAnswers: ["14th", "fourteenth", "14"] },
        { id: "t11s1q4", number: 4, prompt: "Daily start time:", acceptableAnswers: ["9am", "nine"] },
        { id: "t11s1q5", number: 5, prompt: "Full week cost: £", acceptableAnswers: ["180", "one hundred and eighty"] },
        { id: "t11s1q6", number: 6, prompt: "Extended care extra cost for the week: £", acceptableAnswers: ["20", "twenty"] },
        { id: "t11s1q7", number: 7, prompt: "Extended late pick-up time:", acceptableAnswers: ["5:30pm", "half five"] },
        { id: "t11s1q8", number: 8, prompt: "Allergy noted:", acceptableAnswers: ["nut allergy", "nuts"] },
        { id: "t11s1q9", number: 9, prompt: "Item to bring for Wednesday: swimming costume and", acceptableAnswers: ["towel"] },
        { id: "t11s1q10", number: 10, prompt: "Child's surname:", acceptableAnswers: ["whitfield"] },
      ],
    },
  ],
};

const T11_S2 = {
  id: "lt11-s2",
  sectionNumber: 2,
  title: "Recycling Centre Services Talk",
  context: "A speaker explains how a local recycling centre is organised and how to use it.",
  speakers: ["Speaker"],
  turns: [
    { speaker: "Speaker", text: "Good morning, thank you for coming to this short talk about how our recycling centre operates." },
    { speaker: "Speaker", text: "The centre is organised into clearly marked zones for different material types, to make sorting as straightforward as possible for visitors." },
    { speaker: "Speaker", text: "As you enter, the first zone on your right is for general household recycling, things like paper, cardboard, and plastic bottles." },
    { speaker: "Speaker", text: "Straight ahead is our garden waste zone, where you can drop off grass cuttings, branches, and other organic garden material." },
    { speaker: "Speaker", text: "To the left is our electronics and appliances zone, for anything from old phones to washing machines, and I should mention that section requires staff assistance, so please don't attempt to unload large appliances yourself." },
    { speaker: "Speaker", text: "At the far end of the site is our hazardous waste zone, for items like paint, batteries, and chemicals, which need to be handled with particular care." },
    { speaker: "Speaker", text: "The centre is open seven days a week, from eight until six in summer, and eight until four in winter, when daylight hours are shorter." },
    { speaker: "Speaker", text: "Most items can be dropped off completely free of charge, though there is a small fee for certain construction materials, such as rubble or plasterboard, which is five pounds per standard bag." },
    { speaker: "Speaker", text: "We do ask that visitors sort items into the correct zone before arriving if possible, since this significantly speeds up processing for everyone." },
    { speaker: "Speaker", text: "Finally, please note that vehicles are limited to a maximum of three visits per month, to prevent the site becoming overwhelmed by frequent commercial use." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which zone does each item belong in?",
      options: [
        { letter: "A", label: "General household" },
        { letter: "B", label: "Garden waste" },
        { letter: "C", label: "Electronics/appliances" },
        { letter: "D", label: "Hazardous waste" },
      ],
      questions: [
        { id: "t11s2q11", number: 11, prompt: "Grass cuttings and branches", correctAnswer: "B" },
        { id: "t11s2q12", number: 12, prompt: "Old phones", correctAnswer: "C" },
        { id: "t11s2q13", number: 13, prompt: "Paper and cardboard", correctAnswer: "A" },
        { id: "t11s2q14", number: 14, prompt: "Batteries", correctAnswer: "D" },
        { id: "t11s2q15", number: 15, prompt: "Washing machines", correctAnswer: "C" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t11s2q16", number: 16, prompt: "What must visitors not do in the electronics zone?", options: ["enter without permission", "unload large appliances themselves", "bring old phones", "take photos"], correctAnswer: "unload large appliances themselves" },
        { id: "t11s2q17", number: 17, prompt: "What are summer opening hours?", options: ["8-4", "8-6", "9-5", "9-6"], correctAnswer: "8-6" },
        { id: "t11s2q18", number: 18, prompt: "What is the fee for construction materials like rubble?", options: ["£2 per bag", "£5 per bag", "£10 per bag", "free"], correctAnswer: "£5 per bag" },
        { id: "t11s2q19", number: 19, prompt: "What does the speaker ask visitors to do before arriving?", options: ["call ahead", "sort items into correct zones", "weigh their items", "book a time slot"], correctAnswer: "sort items into correct zones" },
        { id: "t11s2q20", number: 20, prompt: "How many visits per month are vehicles limited to?", options: ["1", "2", "3", "unlimited"], correctAnswer: "3" },
      ],
    },
  ],
};

const T11_S3 = {
  id: "lt11-s3",
  sectionNumber: 3,
  title: "Research Ethics Application",
  context: "A student, Zara, discusses her research ethics application with her supervisor, Professor Lindgren.",
  speakers: ["Professor Lindgren", "Zara"],
  turns: [
    { speaker: "Professor Lindgren", text: "Come in, Zara. I understand you wanted to discuss your ethics application before submitting it." },
    { speaker: "Zara", text: "Yes, I've drafted it, but I'm not sure I've covered everything the committee will want to see." },
    { speaker: "Professor Lindgren", text: "That's a common concern. Talk me through your research design first." },
    { speaker: "Zara", text: "I'm planning to interview around twenty participants about their experiences with remote work, using semi-structured interviews." },
    { speaker: "Professor Lindgren", text: "Good, and how are you handling informed consent?" },
    { speaker: "Zara", text: "I've drafted a consent form, and I plan to explain the study verbally as well before each interview begins." },
    { speaker: "Professor Lindgren", text: "That's solid. Have you addressed how you'll anonymise the data in your write-up?" },
    { speaker: "Zara", text: "I was planning to use pseudonyms, but I haven't specified that clearly in the application document itself yet." },
    { speaker: "Professor Lindgren", text: "You'll need to add that explicitly, the committee will definitely ask about it if it's missing." },
    { speaker: "Zara", text: "I'll add a paragraph on anonymisation procedures today." },
    { speaker: "Professor Lindgren", text: "Good. What about data storage? Where will the recordings be kept?" },
    { speaker: "Zara", text: "On a password-protected university drive, and I'll delete the audio files once transcription is complete." },
    { speaker: "Professor Lindgren", text: "That should satisfy the committee's requirements. One more thing, have you considered any potential risks to participants?" },
    { speaker: "Zara", text: "I hadn't really thought there would be significant risks, since it's just an interview about work experiences." },
    { speaker: "Professor Lindgren", text: "It's still worth including a brief risk section, even if you conclude the risk is minimal, the committee expects to see that you've actively considered it." },
    { speaker: "Zara", text: "I'll add that section as well then." },
    { speaker: "Professor Lindgren", text: "Good. Once you've made those changes, send it to me again and I'll do a final check before you submit." },
    { speaker: "Zara", text: "Thank you, I'll have the revised version to you by tomorrow." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t11s3q21", number: 21, prompt: "How many participants does Zara plan to interview?", options: ["10", "15", "20", "25"], correctAnswer: "20" },
        { id: "t11s3q22", number: 22, prompt: "What method will Zara use to collect data?", options: ["surveys", "semi-structured interviews", "focus groups", "observation"], correctAnswer: "semi-structured interviews" },
        { id: "t11s3q23", number: 23, prompt: "What was missing from the application regarding anonymisation?", options: ["a consent form", "explicit mention of pseudonyms in the document", "participant numbers", "interview questions"], correctAnswer: "explicit mention of pseudonyms in the document" },
        { id: "t11s3q24", number: 24, prompt: "Where will recordings be stored?", options: ["on a personal laptop", "on a password-protected university drive", "on a USB stick", "they won't be recorded"], correctAnswer: "on a password-protected university drive" },
        { id: "t11s3q25", number: 25, prompt: "What does Professor Lindgren say the committee expects regarding risk?", options: ["proof there is no risk", "evidence that risk has been actively considered", "a legal waiver", "participant insurance"], correctAnswer: "evidence that risk has been actively considered" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t11s3q26", number: 26, prompt: "What will happen to audio files after transcription?", acceptableAnswers: ["deleted", "they will be deleted"] },
        { id: "t11s3q27", number: 27, prompt: "What method of consent will Zara use, besides a written form?", acceptableAnswers: ["verbal explanation"] },
        { id: "t11s3q28", number: 28, prompt: "What will Zara add to address anonymisation?", acceptableAnswers: ["a paragraph", "a paragraph on anonymisation"] },
        { id: "t11s3q29", number: 29, prompt: "What will Professor Lindgren do once changes are made?", acceptableAnswers: ["a final check"] },
        { id: "t11s3q30", number: 30, prompt: "By when will Zara send the revised version?", acceptableAnswers: ["tomorrow"] },
      ],
    },
  ],
};

const T11_S4 = {
  id: "lt11-s4",
  sectionNumber: 4,
  title: "The History of Vaccination",
  context: "A lecturer traces the history of vaccination from early practices to modern technology.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture traces the history of vaccination, from its earliest origins to the modern immunisation programmes we rely on today." },
    { speaker: "Lecturer", text: "Long before formal vaccination existed, a practice called variolation was used in parts of Asia and Africa, deliberately exposing individuals to material from mild smallpox cases to induce immunity, though this carried genuine risk of causing severe illness itself." },
    { speaker: "Lecturer", text: "The pivotal moment in vaccination's formal history came in seventeen ninety-six, when English physician Edward Jenner observed that milkmaids who had previously contracted cowpox, a much milder disease, appeared to be protected from smallpox." },
    { speaker: "Lecturer", text: "Jenner tested this observation by deliberately inoculating a young boy with material from a cowpox sore, then later exposing him to smallpox, finding the boy remained protected, an experiment that, by modern ethical standards, would never be permitted today." },
    { speaker: "Lecturer", text: "The word vaccination itself derives from vacca, the Latin word for cow, directly reflecting this cowpox origin." },
    { speaker: "Lecturer", text: "Jenner's approach spread relatively quickly across Europe, and smallpox vaccination eventually became widely, and in many places compulsorily, adopted throughout the nineteenth century." },
    { speaker: "Lecturer", text: "Louis Pasteur made further foundational advances in the eighteen eighties, developing vaccines for both chicken cholera and rabies, and importantly established the broader underlying scientific principle that weakened or modified pathogens could safely trigger protective immunity against a range of diseases beyond just smallpox." },
    { speaker: "Lecturer", text: "The twentieth century saw an accelerating pace of vaccine development, including vaccines for diphtheria, whooping cough, and, significantly, Jonas Salk's polio vaccine in nineteen fifty-five, which dramatically reduced polio cases worldwide within just a few years of its introduction." },
    { speaker: "Lecturer", text: "Smallpox itself was ultimately declared fully eradicated by the World Health Organization in nineteen eighty, remaining to this day the only human disease ever completely eliminated worldwide through vaccination efforts." },
    { speaker: "Lecturer", text: "More recently, mRNA vaccine technology, developed and refined over several preceding decades of research, gained widespread public attention and rapid deployment during the COVID-19 pandemic, representing a genuinely significant technological shift in how vaccines can be designed and manufactured." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: The History of Vaccination",
      summaryTemplate: "Before formal vaccination, a practice called (31)______ was used in parts of Asia and Africa to induce smallpox immunity. In 1796, English physician Edward (32)______ observed that milkmaids who had contracted cowpox seemed protected from smallpox. The word vaccination comes from the Latin word for (33)______, reflecting this origin. In the 1880s, Louis (34)______ developed vaccines for chicken cholera and rabies. He established that weakened (35)______ could safely trigger immunity against disease. Jonas Salk developed a vaccine for (36)______ in 1955, dramatically reducing cases worldwide. Smallpox was declared fully (37)______ by the World Health Organization in 1980. It remains the only human disease ever completely eliminated through (38)______. More recently, (39)______ vaccine technology gained attention during the COVID-19 pandemic. This represented a significant shift in how vaccines can be (40)______.",
      questions: [
        { id: "t11s4q31", number: 31, acceptableAnswers: ["variolation"] },
        { id: "t11s4q32", number: 32, acceptableAnswers: ["jenner"] },
        { id: "t11s4q33", number: 33, acceptableAnswers: ["cow"] },
        { id: "t11s4q34", number: 34, acceptableAnswers: ["pasteur"] },
        { id: "t11s4q35", number: 35, acceptableAnswers: ["pathogens"] },
        { id: "t11s4q36", number: 36, acceptableAnswers: ["polio"] },
        { id: "t11s4q37", number: 37, acceptableAnswers: ["eradicated"] },
        { id: "t11s4q38", number: 38, acceptableAnswers: ["vaccination"] },
        { id: "t11s4q39", number: 39, acceptableAnswers: ["mrna"] },
        { id: "t11s4q40", number: 40, acceptableAnswers: ["manufactured", "designed"] },
      ],
    },
  ],
};

const LISTENING_TEST_11 = { id: "ltest-11", number: 11, sections: [T11_S1, T11_S2, T11_S3, T11_S4] };

/* ============================================================
   DATA: LISTENING TEST 12
   ============================================================ */
const T12_S1 = {
  id: "lt12-s1",
  sectionNumber: 1,
  title: "Enquiring About Storage Unit Rental",
  context: "A woman phones a storage company to rent a unit while between houses.",
  speakers: ["Agent", "Caller"],
  turns: [
    { speaker: "Agent", text: "Good afternoon, SecureSpace Storage, this is Nathan." },
    { speaker: "Caller", text: "Hi, I need to rent a storage unit for a few months while I'm between houses." },
    { speaker: "Agent", text: "Sure, roughly how much space do you think you'll need?" },
    { speaker: "Caller", text: "I have furniture from a one-bedroom flat, so maybe a medium unit?" },
    { speaker: "Agent", text: "That should work well. Our medium units are fifty square feet, and that's forty-two pounds a week." },
    { speaker: "Caller", text: "How long is the minimum rental period?" },
    { speaker: "Agent", text: "Minimum is four weeks, but there's no maximum, you can extend month to month as needed." },
    { speaker: "Caller", text: "That's flexible, good. Is there a deposit?" },
    { speaker: "Agent", text: "Yes, a refundable deposit of thirty pounds, returned when you vacate the unit in good condition." },
    { speaker: "Caller", text: "Understood. Can I access the unit any time, or only certain hours?" },
    { speaker: "Agent", text: "Access is six am to ten pm daily, using your own personal access code." },
    { speaker: "Caller", text: "Great. Do you sell packing boxes on site, in case I need extra?" },
    { speaker: "Agent", text: "We do, boxes start at one pound twenty each, and we also sell bubble wrap and tape." },
    { speaker: "Caller", text: "That's handy. Is the unit climate controlled? I have some wooden furniture I'm a bit worried about." },
    { speaker: "Agent", text: "Yes, all our units are climate controlled, so temperature and humidity stay fairly stable year-round." },
    { speaker: "Caller", text: "Perfect, that puts my mind at ease. Could I book a unit starting next Monday? It's Rosa Almeida, that's A-L-M-E-I-D-A." },
    { speaker: "Agent", text: "Thank you, Rosa. And a contact number?" },
    { speaker: "Caller", text: "It's oh seven eight four, five five, two nine one three." },
    { speaker: "Agent", text: "Perfect, I'll get that unit reserved for you starting Monday." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "STORAGE UNIT BOOKING FORM",
      questions: [
        { id: "t12s1q1", number: 1, prompt: "Unit size chosen:", acceptableAnswers: ["medium"] },
        { id: "t12s1q2", number: 2, prompt: "Unit size in square feet:", acceptableAnswers: ["50", "fifty"] },
        { id: "t12s1q3", number: 3, prompt: "Weekly cost: £", acceptableAnswers: ["42", "forty-two"] },
        { id: "t12s1q4", number: 4, prompt: "Minimum rental period:", acceptableAnswers: ["4 weeks", "four weeks"] },
        { id: "t12s1q5", number: 5, prompt: "Deposit (refundable): £", acceptableAnswers: ["30", "thirty"] },
        { id: "t12s1q6", number: 6, prompt: "Access hours: 6am to", acceptableAnswers: ["10pm", "ten pm"] },
        { id: "t12s1q7", number: 7, prompt: "Starting price for boxes: £", acceptableAnswers: ["1.20", "one twenty"] },
        { id: "t12s1q8", number: 8, prompt: "Feature that reassures the customer about furniture: units are", acceptableAnswers: ["climate controlled", "climate-controlled"] },
        { id: "t12s1q9", number: 9, prompt: "Customer surname:", acceptableAnswers: ["almeida"] },
        { id: "t12s1q10", number: 10, prompt: "Contact number:", acceptableAnswers: ["0784552913", "07845 52913", "0784 55 2913"] },
      ],
    },
  ],
};

const T12_S2 = {
  id: "lt12-s2",
  sectionNumber: 2,
  title: "Introduction to a Ski Resort",
  context: "A speaker gives visitors an overview of a ski resort's slopes and facilities.",
  speakers: ["Speaker"],
  turns: [
    { speaker: "Speaker", text: "Welcome to Frostpeak Ski Resort, let me give you a quick overview before you hit the slopes." },
    { speaker: "Speaker", text: "The resort has slopes for all levels. Beginners should head to the lower green slopes, located right next to the main lodge." },
    { speaker: "Speaker", text: "Intermediate skiers will find the blue slopes on the eastern side of the mountain, accessible via the number two chairlift." },
    { speaker: "Speaker", text: "For more advanced skiers, the red and black slopes are on the western side, served by the summit chairlift, which also offers the best panoramic views of the valley." },
    { speaker: "Speaker", text: "We also have a dedicated snowboarding park on the northern side, with jumps and rails for various skill levels." },
    { speaker: "Speaker", text: "Ski passes are sold in different lengths: a day pass is fifty-five pounds, and a full weekend pass is ninety-five pounds, offering a modest saving compared to buying two separate day passes." },
    { speaker: "Speaker", text: "Equipment rental is available at the base lodge, and a full ski set, including boots and poles, is twenty-eight pounds per day." },
    { speaker: "Speaker", text: "For beginners, we strongly recommend booking a lesson before attempting any slopes alone, and group lessons start at thirty-five pounds for a two-hour session." },
    { speaker: "Speaker", text: "The main lodge has a café, equipment shop, and first aid station, and mountain rescue can also be contacted directly via the emergency phones located at intervals along every major slope." },
    { speaker: "Speaker", text: "Finally, please note that lifts close at four thirty each day, even though the slopes technically remain open until five, so please plan your last run accordingly." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which area does each statement describe?",
      options: [
        { letter: "A", label: "Green slopes" },
        { letter: "B", label: "Blue slopes" },
        { letter: "C", label: "Red/black slopes" },
        { letter: "D", label: "Snowboard park" },
      ],
      questions: [
        { id: "t12s2q11", number: 11, prompt: "Located near the main lodge", correctAnswer: "A" },
        { id: "t12s2q12", number: 12, prompt: "Accessible via chairlift 2", correctAnswer: "B" },
        { id: "t12s2q13", number: 13, prompt: "Served by the summit chairlift", correctAnswer: "C" },
        { id: "t12s2q14", number: 14, prompt: "Has jumps and rails", correctAnswer: "D" },
        { id: "t12s2q15", number: 15, prompt: "Offers the best panoramic views", correctAnswer: "C" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t12s2q16", number: 16, prompt: "How much is a full weekend pass?", options: ["£55", "£75", "£95", "£110"], correctAnswer: "£95" },
        { id: "t12s2q17", number: 17, prompt: "How much is full ski equipment rental per day?", options: ["£18", "£22", "£28", "£35"], correctAnswer: "£28" },
        { id: "t12s2q18", number: 18, prompt: "How much does a group lesson cost?", options: ["£25", "£35", "£45", "£55"], correctAnswer: "£35" },
        { id: "t12s2q19", number: 19, prompt: "How long is a group lesson?", options: ["1 hour", "90 minutes", "2 hours", "3 hours"], correctAnswer: "2 hours" },
        { id: "t12s2q20", number: 20, prompt: "What time do lifts close?", options: ["4pm", "4:30pm", "5pm", "5:30pm"], correctAnswer: "4:30pm" },
      ],
    },
  ],
};

const T12_S3 = {
  id: "lt12-s3",
  sectionNumber: 3,
  title: "Planning a Student Newspaper Article",
  context: "Two student journalists, Ivy and Callum, plan an article about campus mental health services.",
  speakers: ["Ivy", "Callum"],
  turns: [
    { speaker: "Ivy", text: "Hi Callum, the editor wants our article on campus mental health services by next week." },
    { speaker: "Callum", text: "Right, have you thought about the angle we should take?" },
    { speaker: "Ivy", text: "I was thinking we focus on waiting times for counselling appointments, since that seems to be the biggest complaint from students." },
    { speaker: "Callum", text: "Good idea, that's definitely something readers will care about. Should we interview students directly?" },
    { speaker: "Ivy", text: "Yes, I think we need at least three or four student perspectives to make it feel grounded in real experience." },
    { speaker: "Callum", text: "I can help find some willing interviewees through the student union." },
    { speaker: "Ivy", text: "That would help a lot. I'll reach out to the counselling service directly for an official comment and some statistics." },
    { speaker: "Callum", text: "Good, official numbers will really strengthen the piece. Should we also mention any pressure they might be under, like unclear funding?" },
    { speaker: "Ivy", text: "Definitely, I heard their budget hasn't increased in three years despite rising demand, we should verify that though." },
    { speaker: "Callum", text: "I'll try to confirm that figure with the finance office." },
    { speaker: "Ivy", text: "Perfect. What length is the editor expecting?" },
    { speaker: "Callum", text: "I think around eight hundred words, that's our usual feature length." },
    { speaker: "Ivy", text: "Okay, and do we need photos, or does the newspaper handle that separately?" },
    { speaker: "Callum", text: "We should suggest at least one photo, maybe of the counselling centre building itself." },
    { speaker: "Ivy", text: "I'll take that photo when I go in for the interview." },
    { speaker: "Callum", text: "Great, let's aim to have a first draft by Thursday so we have time to edit before the actual deadline." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t12s3q21", number: 21, prompt: "What angle will the article focus on?", options: ["funding cuts only", "waiting times for counselling", "staff shortages", "student satisfaction surveys"], correctAnswer: "waiting times for counselling" },
        { id: "t12s3q22", number: 22, prompt: "How many student interviews do they want?", options: ["one or two", "three or four", "five or six", "ten"], correctAnswer: "three or four" },
        { id: "t12s3q23", number: 23, prompt: "What length article is expected?", options: ["500 words", "800 words", "1000 words", "1500 words"], correctAnswer: "800 words" },
        { id: "t12s3q24", number: 24, prompt: "What will Callum try to confirm with the finance office?", options: ["student numbers", "a budget figure", "staff salaries", "building costs"], correctAnswer: "a budget figure" },
        { id: "t12s3q25", number: 25, prompt: "By when do they want a first draft?", options: ["Monday", "Tuesday", "Wednesday", "Thursday"], correctAnswer: "Thursday" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t12s3q26", number: 26, prompt: "Where will Callum look for willing interviewees?", acceptableAnswers: ["the student union", "student union"] },
        { id: "t12s3q27", number: 27, prompt: "What will Ivy request from the counselling service?", acceptableAnswers: ["an official comment and statistics", "official comment"] },
        { id: "t12s3q28", number: 28, prompt: "What photo do they plan to include?", acceptableAnswers: ["the counselling centre", "counselling centre building"] },
        { id: "t12s3q29", number: 29, prompt: "Who will take the photo?", acceptableAnswers: ["ivy"] },
        { id: "t12s3q30", number: 30, prompt: "According to Ivy, how long has the budget stayed the same?", acceptableAnswers: ["three years", "3 years"] },
      ],
    },
  ],
};

const T12_S4 = {
  id: "lt12-s4",
  sectionNumber: 4,
  title: "The Physics of Sound Waves",
  context: "A lecturer explains the fundamental physics of how sound waves work.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture introduces the physics of sound, a topic relevant to fields ranging from music to engineering to medicine." },
    { speaker: "Lecturer", text: "Sound is fundamentally a mechanical wave, meaning it requires a physical medium, like air, water, or a solid material, to travel through, unlike light, which can also travel through a vacuum." },
    { speaker: "Lecturer", text: "Specifically, sound travels as a longitudinal wave, meaning the particles of the medium vibrate back and forth in the same direction the wave itself is travelling, creating alternating regions of compressed and stretched, or rarefied, particles." },
    { speaker: "Lecturer", text: "The frequency of a sound wave, measured in hertz, determines its pitch, with higher frequencies producing higher-pitched sounds and lower frequencies producing lower-pitched sounds." },
    { speaker: "Lecturer", text: "Human hearing typically ranges from around twenty hertz up to twenty thousand hertz, though this upper range tends to decrease gradually with age." },
    { speaker: "Lecturer", text: "The amplitude of a sound wave, essentially how large the vibration is, determines the sound's loudness, which we measure in decibels using a logarithmic scale." },
    { speaker: "Lecturer", text: "This logarithmic scale means that a relatively small increase in decibels actually represents a considerably larger increase in the sound's genuine underlying intensity, which is worth understanding when considering hearing safety around loud noise sources." },
    { speaker: "Lecturer", text: "The speed at which sound travels depends heavily on the medium it's passing through; sound travels considerably faster through denser materials like water or solids, compared to a less dense medium such as air." },
    { speaker: "Lecturer", text: "In dry air at room temperature, sound travels at approximately three hundred and forty-three metres per second, though this speed increases somewhat as air temperature rises." },
    { speaker: "Lecturer", text: "The Doppler effect describes the perceived change in a sound's frequency when its source is moving relative to the listener, explaining why an ambulance siren sounds higher-pitched as it approaches and noticeably lower-pitched as it moves away." },
    { speaker: "Lecturer", text: "Understanding these fundamental principles underpins many practical technologies, including medical ultrasound imaging, architectural acoustic design for concert halls, and active noise-cancelling headphone technology." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY OR A NUMBER",
      summaryTitle: "Notes: The Physics of Sound",
      summaryTemplate: "Sound is a mechanical wave, requiring a physical (31)______ to travel through, unlike light. Sound travels as a (32)______ wave, meaning particles vibrate in the same direction as the wave. The (33)______ of a sound wave determines its pitch, measured in hertz. Human hearing typically ranges from 20 hertz to around (34)______ hertz. The (35)______ of a wave determines loudness, measured in decibels on a logarithmic scale. Sound travels faster through denser materials such as (36)______ or solids than through air. In dry air at room temperature, sound travels at approximately (37)______ metres per second. The (38)______ effect describes the perceived change in frequency when a sound source is moving relative to the listener. This explains why an ambulance siren sounds higher-pitched as it (39)______. These principles underpin technologies such as medical ultrasound and noise-(40)______ headphones.",
      questions: [
        { id: "t12s4q31", number: 31, acceptableAnswers: ["medium"] },
        { id: "t12s4q32", number: 32, acceptableAnswers: ["longitudinal"] },
        { id: "t12s4q33", number: 33, acceptableAnswers: ["frequency"] },
        { id: "t12s4q34", number: 34, acceptableAnswers: ["20000", "twenty thousand"] },
        { id: "t12s4q35", number: 35, acceptableAnswers: ["amplitude"] },
        { id: "t12s4q36", number: 36, acceptableAnswers: ["water"] },
        { id: "t12s4q37", number: 37, acceptableAnswers: ["343"] },
        { id: "t12s4q38", number: 38, acceptableAnswers: ["doppler"] },
        { id: "t12s4q39", number: 39, acceptableAnswers: ["approaches"] },
        { id: "t12s4q40", number: 40, acceptableAnswers: ["cancelling", "canceling"] },
      ],
    },
  ],
};

const LISTENING_TEST_12 = { id: "ltest-12", number: 12, sections: [T12_S1, T12_S2, T12_S3, T12_S4] };

/* ============================================================
   DATA: LISTENING TEST 13
   ============================================================ */
const T13_S1 = {
  id: "lt13-s1",
  sectionNumber: 1,
  title: "Booking a Car Service",
  context: "A man phones a garage to book his car in for an MOT and service.",
  speakers: ["Receptionist", "Caller"],
  turns: [
    { speaker: "Receptionist", text: "Good morning, Hillside Garage, this is Dan." },
    { speaker: "Caller", text: "Hi, I need to book my car in for its MOT, and probably a service at the same time." },
    { speaker: "Receptionist", text: "No problem, what make and model is it?" },
    { speaker: "Caller", text: "It's a Honda Civic, a twenty nineteen model." },
    { speaker: "Receptionist", text: "Great, and when does the MOT need to be done by?" },
    { speaker: "Caller", text: "By the end of next month, so any time before then really." },
    { speaker: "Receptionist", text: "We have a slot on the sixth, would that work?" },
    { speaker: "Caller", text: "Yes, that's perfect." },
    { speaker: "Receptionist", text: "Great. The MOT alone is fifty-four pounds ninety-nine, and a full service on top of that would be an additional one hundred and twenty pounds." },
    { speaker: "Caller", text: "Let's do both together then." },
    { speaker: "Receptionist", text: "Sure. Do you need a courtesy car while yours is being worked on?" },
    { speaker: "Caller", text: "That would be helpful actually, if it's available." },
    { speaker: "Receptionist", text: "It is, there's a fifteen pound charge for the day though." },
    { speaker: "Caller", text: "That's fine. How long will the work take?" },
    { speaker: "Receptionist", text: "For an MOT and full service together, we usually need the car for the whole day, so please drop it off first thing, ideally by nine." },
    { speaker: "Caller", text: "Understood. Could I give you my details? It's Patrick Doyle, that's D-O-Y-L-E." },
    { speaker: "Receptionist", text: "Thank you, Patrick. And a contact number?" },
    { speaker: "Caller", text: "It's oh seven nine two, six six, three eight zero five." },
    { speaker: "Receptionist", text: "Great, and lastly could I get your car's registration number?" },
    { speaker: "Caller", text: "It's LK nineteen, W R T." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "GARAGE BOOKING FORM",
      questions: [
        { id: "t13s1q1", number: 1, prompt: "Car make and model:", acceptableAnswers: ["honda civic"] },
        { id: "t13s1q2", number: 2, prompt: "Booking date: the", acceptableAnswers: ["6th", "sixth", "6"] },
        { id: "t13s1q3", number: 3, prompt: "MOT cost: £", acceptableAnswers: ["54.99"] },
        { id: "t13s1q4", number: 4, prompt: "Additional cost for full service: £", acceptableAnswers: ["120", "one hundred and twenty"] },
        { id: "t13s1q5", number: 5, prompt: "Courtesy car charge for the day: £", acceptableAnswers: ["15", "fifteen"] },
        { id: "t13s1q6", number: 6, prompt: "Recommended drop-off time:", acceptableAnswers: ["9am", "nine"] },
        { id: "t13s1q7", number: 7, prompt: "Customer surname:", acceptableAnswers: ["doyle"] },
        { id: "t13s1q8", number: 8, prompt: "Contact number:", acceptableAnswers: ["0792663805", "07926 63805", "0792 66 3805"] },
        { id: "t13s1q9", number: 9, prompt: "Car registration:", acceptableAnswers: ["lk19wrt", "lk19 wrt"] },
        { id: "t13s1q10", number: 10, prompt: "Services booked:", acceptableAnswers: ["mot and full service", "mot and service"] },
      ],
    },
  ],
};

const T13_S2 = {
  id: "lt13-s2",
  sectionNumber: 2,
  title: "Introduction to a Theme Park",
  context: "A staff member introduces visitors to the layout and rules of a theme park.",
  speakers: ["Staff"],
  turns: [
    { speaker: "Staff", text: "Welcome to Thunder Valley Theme Park. Before you head off, let me quickly explain how the park is organised." },
    { speaker: "Staff", text: "The park is split into four themed areas. Right by the entrance is Adventure Cove, home to our water rides, perfect for a hot day." },
    { speaker: "Staff", text: "Moving further in, you'll reach Thrill Peak, where our tallest roller coaster, the Skyrocket, is located." },
    { speaker: "Staff", text: "To the east of Thrill Peak is Kids Kingdom, designed specifically for younger children, with gentler rides and a small petting zoo." },
    { speaker: "Staff", text: "And at the far end of the park is Retro Land, featuring classic rides like the carousel and a vintage ferris wheel." },
    { speaker: "Staff", text: "For height restrictions, the Skyrocket requires riders to be at least one metre forty tall, while most rides in Kids Kingdom have no height restriction at all." },
    { speaker: "Staff", text: "We offer a fast-track pass for an extra twenty-five pounds, which lets you skip the standard queue on our five most popular rides." },
    { speaker: "Staff", text: "General admission is thirty-eight pounds for adults and twenty-eight pounds for children under twelve." },
    { speaker: "Staff", text: "Lockers are available near Adventure Cove for four pounds a day, useful if you're going on the water rides and don't want to carry belongings." },
    { speaker: "Staff", text: "Finally, the park closes at seven, but the last entry to Thrill Peak specifically is six, since that area takes longest to fully evacuate safely at closing." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which area does each feature belong to?",
      options: [
        { letter: "A", label: "Adventure Cove" },
        { letter: "B", label: "Thrill Peak" },
        { letter: "C", label: "Kids Kingdom" },
        { letter: "D", label: "Retro Land" },
      ],
      questions: [
        { id: "t13s2q11", number: 11, prompt: "Water rides", correctAnswer: "A" },
        { id: "t13s2q12", number: 12, prompt: "The Skyrocket roller coaster", correctAnswer: "B" },
        { id: "t13s2q13", number: 13, prompt: "The petting zoo", correctAnswer: "C" },
        { id: "t13s2q14", number: 14, prompt: "The vintage ferris wheel", correctAnswer: "D" },
        { id: "t13s2q15", number: 15, prompt: "The carousel", correctAnswer: "D" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t13s2q16", number: 16, prompt: "What is the minimum height for the Skyrocket?", options: ["1.20m", "1.30m", "1.40m", "1.50m"], correctAnswer: "1.40m" },
        { id: "t13s2q17", number: 17, prompt: "How much does the fast-track pass cost?", options: ["£15", "£20", "£25", "£30"], correctAnswer: "£25" },
        { id: "t13s2q18", number: 18, prompt: "What is adult admission?", options: ["£28", "£32", "£38", "£45"], correctAnswer: "£38" },
        { id: "t13s2q19", number: 19, prompt: "How much do lockers cost per day?", options: ["£2", "£4", "£6", "£8"], correctAnswer: "£4" },
        { id: "t13s2q20", number: 20, prompt: "What time is the last entry to Thrill Peak?", options: ["5pm", "6pm", "6:30pm", "7pm"], correctAnswer: "6pm" },
      ],
    },
  ],
};

const T13_S3 = {
  id: "lt13-s3",
  sectionNumber: 3,
  title: "Applying for a Scholarship",
  context: "Two students, Nora and Theo, discuss applying for a postgraduate scholarship.",
  speakers: ["Nora", "Theo"],
  turns: [
    { speaker: "Nora", text: "Theo, have you started your scholarship application yet?" },
    { speaker: "Theo", text: "I've made a start, but the personal statement section is proving harder than I expected." },
    { speaker: "Nora", text: "Same here. What angle are you taking for yours?" },
    { speaker: "Theo", text: "I'm focusing on my research project from this year, and how it connects to what I want to study for my masters." },
    { speaker: "Nora", text: "That sounds strong. I was thinking of focusing more on my volunteering experience instead." },
    { speaker: "Theo", text: "That could work too, though I'd suggest connecting it clearly back to your academic goals, otherwise it might feel a bit disconnected from the rest of the application." },
    { speaker: "Nora", text: "That's a fair point, I'll make sure to tie it in properly." },
    { speaker: "Theo", text: "Have you got your references sorted yet?" },
    { speaker: "Nora", text: "Not yet, I need to ask my dissertation supervisor and one more person." },
    { speaker: "Theo", text: "I'd ask soon, references sometimes take a couple of weeks to come through." },
    { speaker: "Nora", text: "Good point, I'll email mine today. What's the actual deadline again?" },
    { speaker: "Theo", text: "It's the thirtieth, so about three weeks from now." },
    { speaker: "Nora", text: "Okay, that gives us enough time if we don't leave everything to the last minute." },
    { speaker: "Theo", text: "Agreed. Should we swap drafts once we've each written something, to give feedback?" },
    { speaker: "Nora", text: "That would be really helpful, extra eyes always catch things you miss yourself." },
    { speaker: "Theo", text: "Let's aim to have a rough draft by next Friday then, and swap over the weekend." },
    { speaker: "Nora", text: "Sounds like a plan." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t13s3q21", number: 21, prompt: "What is Theo focusing his personal statement on?", options: ["volunteering experience", "his research project this year", "his part-time job", "a gap year experience"], correctAnswer: "his research project this year" },
        { id: "t13s3q22", number: 22, prompt: "What is Nora considering focusing on?", options: ["her research project", "her volunteering experience", "a study abroad trip", "a sports achievement"], correctAnswer: "her volunteering experience" },
        { id: "t13s3q23", number: 23, prompt: "What does Theo suggest Nora do with her chosen angle?", options: ["remove it entirely", "connect it to her academic goals", "make it shorter", "focus only on grades"], correctAnswer: "connect it to her academic goals" },
        { id: "t13s3q24", number: 24, prompt: "How many references does Nora still need to arrange?", options: ["one", "two", "three", "none"], correctAnswer: "two" },
        { id: "t13s3q25", number: 25, prompt: "What is the scholarship application deadline?", options: ["the 20th", "the 25th", "the 30th", "the 5th"], correctAnswer: "the 30th" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t13s3q26", number: 26, prompt: "Why does Theo suggest asking for references soon?", acceptableAnswers: ["they take a couple of weeks", "references take time"] },
        { id: "t13s3q27", number: 27, prompt: "What will Nora do today regarding references?", acceptableAnswers: ["email her referees", "email them"] },
        { id: "t13s3q28", number: 28, prompt: "What have Nora and Theo agreed to do with their drafts?", acceptableAnswers: ["swap them for feedback", "swap drafts"] },
        { id: "t13s3q29", number: 29, prompt: "By when do they want a rough draft ready?", acceptableAnswers: ["next friday", "friday"] },
        { id: "t13s3q30", number: 30, prompt: "When will they swap drafts?", acceptableAnswers: ["the weekend", "over the weekend"] },
      ],
    },
  ],
};

const T13_S4 = {
  id: "lt13-s4",
  sectionNumber: 4,
  title: "The Science of Volcanoes",
  context: "A lecturer explains how volcanoes form and erupt.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture covers volcanoes, one of the most visually dramatic expressions of processes happening deep within the Earth." },
    { speaker: "Lecturer", text: "Volcanoes form primarily where molten rock, called magma, is able to rise up through the Earth's crust and reach the surface, where it's then referred to as lava." },
    { speaker: "Lecturer", text: "Most volcanic activity occurs at the boundaries between tectonic plates, the large rigid sections that make up the Earth's outer shell." },
    { speaker: "Lecturer", text: "At divergent boundaries, where two plates are moving apart, magma rises up to fill the resulting gap, often creating volcanic activity along mid-ocean ridges beneath the sea." },
    { speaker: "Lecturer", text: "At convergent boundaries, where one plate is forced beneath another in a process called subduction, water and other materials carried down with the sinking plate can lower the melting point of surrounding rock, generating magma that then rises to form volcanoes." },
    { speaker: "Lecturer", text: "A smaller number of volcanoes form over what are called hotspots, isolated areas of unusually intense volcanic activity not directly associated with a plate boundary, with the Hawaiian Islands representing perhaps the most famous example." },
    { speaker: "Lecturer", text: "The specific characteristics of a volcanic eruption depend heavily on magma composition, particularly its silica content and dissolved gas content." },
    { speaker: "Lecturer", text: "Magma with lower silica content tends to be more fluid, producing relatively gentle, effusive eruptions with slow-moving lava flows, as commonly seen in Hawaii." },
    { speaker: "Lecturer", text: "Magma with higher silica content is considerably more viscous, trapping dissolved gases under pressure, which can lead to significantly more violent, explosive eruptions, as historically seen at volcanoes such as Mount Vesuvius." },
    { speaker: "Lecturer", text: "Volcanologists monitor active volcanoes using a range of tools, including seismographs to detect underground earthquake activity, gas sensors to track changing emissions, and satellite imagery to detect ground deformation, all of which can help provide early warning before a significant eruption." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: How Volcanoes Form",
      summaryTemplate: "Volcanoes form where molten rock, called (31)______, rises through the Earth's crust and reaches the surface, where it becomes (32)______. Most volcanic activity occurs at boundaries between tectonic (33)______. At divergent boundaries, magma rises to fill the gap as plates move (34)______. At convergent boundaries, one plate sinks beneath another in a process called (35)______, generating magma. Some volcanoes form over isolated hotspots, such as the (36)______ Islands. Eruption style depends on magma's silica and gas (37)______. Lower silica magma produces gentle, effusive eruptions with slow lava (38)______. Higher silica magma is more (39)______, trapping gases and causing explosive eruptions. Volcanologists use tools such as (40)______ to detect underground earthquake activity for early warning.",
      questions: [
        { id: "t13s4q31", number: 31, acceptableAnswers: ["magma"] },
        { id: "t13s4q32", number: 32, acceptableAnswers: ["lava"] },
        { id: "t13s4q33", number: 33, acceptableAnswers: ["plates"] },
        { id: "t13s4q34", number: 34, acceptableAnswers: ["apart"] },
        { id: "t13s4q35", number: 35, acceptableAnswers: ["subduction"] },
        { id: "t13s4q36", number: 36, acceptableAnswers: ["hawaiian"] },
        { id: "t13s4q37", number: 37, acceptableAnswers: ["content"] },
        { id: "t13s4q38", number: 38, acceptableAnswers: ["flows"] },
        { id: "t13s4q39", number: 39, acceptableAnswers: ["viscous"] },
        { id: "t13s4q40", number: 40, acceptableAnswers: ["seismographs"] },
      ],
    },
  ],
};

const LISTENING_TEST_13 = { id: "ltest-13", number: 13, sections: [T13_S1, T13_S2, T13_S3, T13_S4] };

/* ============================================================
   DATA: LISTENING TEST 14
   ============================================================ */
const T14_S1 = {
  id: "lt14-s1",
  sectionNumber: 1,
  title: "Signing Up for a Dance Class",
  context: "A woman phones a dance studio to sign up for a beginner salsa class.",
  speakers: ["Instructor", "Caller"],
  turns: [
    { speaker: "Instructor", text: "Hello, Rhythm Dance Studio, this is Maya." },
    { speaker: "Caller", text: "Hi, I'm interested in signing up for a dance class, salsa specifically." },
    { speaker: "Instructor", text: "Great choice, we have a beginner salsa class running currently. It's every Tuesday evening, seven till eight." },
    { speaker: "Caller", text: "Do I need a partner, or can I come alone?" },
    { speaker: "Instructor", text: "You're welcome either way, we rotate partners throughout the class, so coming alone is completely fine." },
    { speaker: "Caller", text: "That's good to know. How many weeks does the course run for?" },
    { speaker: "Instructor", text: "It's an eight week course, and then you can continue on a rolling basis afterward if you enjoy it." },
    { speaker: "Caller", text: "How much does it cost?" },
    { speaker: "Instructor", text: "It's seventy pounds for the eight weeks, or you can pay ten pounds per single drop-in class if you're not ready to commit." },
    { speaker: "Caller", text: "I think I'll commit to the full eight weeks. When does the next course start?" },
    { speaker: "Instructor", text: "The next intake begins on the ninth of next month." },
    { speaker: "Caller", text: "Perfect. What should I wear?" },
    { speaker: "Instructor", text: "Comfortable clothing you can move in, and flat, smooth-soled shoes work best, trainers with too much grip can actually make turns harder." },
    { speaker: "Caller", text: "Good tip, thank you. Is there a discount for students?" },
    { speaker: "Instructor", text: "Yes, students get fifteen percent off with valid ID." },
    { speaker: "Caller", text: "I am a student, so that helps. Could I book my place now? It's Jasmine Cole, that's C-O-L-E." },
    { speaker: "Instructor", text: "Thank you, Jasmine, and a contact number please?" },
    { speaker: "Caller", text: "It's oh seven six one, four four, nine two five zero." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "DANCE CLASS REGISTRATION FORM",
      questions: [
        { id: "t14s1q1", number: 1, prompt: "Class chosen:", acceptableAnswers: ["beginner salsa", "salsa"] },
        { id: "t14s1q2", number: 2, prompt: "Class day:", acceptableAnswers: ["tuesday"] },
        { id: "t14s1q3", number: 3, prompt: "Class time:", acceptableAnswers: ["7-8pm", "seven till eight"] },
        { id: "t14s1q4", number: 4, prompt: "Course length:", acceptableAnswers: ["8 weeks", "eight weeks"] },
        { id: "t14s1q5", number: 5, prompt: "Full course cost: £", acceptableAnswers: ["70", "seventy"] },
        { id: "t14s1q6", number: 6, prompt: "Drop-in class cost: £", acceptableAnswers: ["10", "ten"] },
        { id: "t14s1q7", number: 7, prompt: "Course start date: the", acceptableAnswers: ["9th", "ninth", "9"] },
        { id: "t14s1q8", number: 8, prompt: "Recommended footwear: flat,", acceptableAnswers: ["smooth-soled shoes", "smooth soled shoes"] },
        { id: "t14s1q9", number: 9, prompt: "Student discount:", acceptableAnswers: ["15%", "fifteen percent"] },
        { id: "t14s1q10", number: 10, prompt: "Customer surname:", acceptableAnswers: ["cole"] },
      ],
    },
  ],
};

const T14_S2 = {
  id: "lt14-s2",
  sectionNumber: 2,
  title: "Introduction to a Farm Visitor Site",
  context: "A speaker introduces visitors to the facilities and activities at a working farm.",
  speakers: ["Speaker"],
  turns: [
    { speaker: "Speaker", text: "Welcome to Green Meadows Farm, thanks for visiting today. Let me explain what's on offer around the site." },
    { speaker: "Speaker", text: "Right by the entrance is our farm shop, selling fresh produce, and to the right of that is the café, which serves food made using our own farm ingredients where possible." },
    { speaker: "Speaker", text: "Heading further into the farm, you'll reach the animal paddocks, where you can see and feed our sheep, goats, and a couple of friendly donkeys." },
    { speaker: "Speaker", text: "Beyond the paddocks is the orchard, which is open for fruit picking during the appropriate season, currently apples, though that changes throughout the year." },
    { speaker: "Speaker", text: "At the far end of the farm is our adventure play area, with a straw bale maze and a large trampoline zone, popular with younger visitors." },
    { speaker: "Speaker", text: "Animal feed for the paddocks can be purchased at the entrance kiosk, one pound fifty per small bag." },
    { speaker: "Speaker", text: "Fruit picking in the orchard is charged by weight, currently three pounds fifty per kilogram of apples picked." },
    { speaker: "Speaker", text: "General entry to the farm is six pounds per person, though children under two go free." },
    { speaker: "Speaker", text: "Tractor rides run every hour, on the hour, starting from ten, and take you on a short loop around the wider farm fields." },
    { speaker: "Speaker", text: "Finally, please note the farm is a working site, so we do ask that visitors stay on marked paths at all times for both safety and biosecurity reasons." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which area does each feature belong to?",
      options: [
        { letter: "A", label: "Farm shop area" },
        { letter: "B", label: "Animal paddocks" },
        { letter: "C", label: "Orchard" },
        { letter: "D", label: "Adventure play area" },
      ],
      questions: [
        { id: "t14s2q11", number: 11, prompt: "Sheep and goats", correctAnswer: "B" },
        { id: "t14s2q12", number: 12, prompt: "Straw bale maze", correctAnswer: "D" },
        { id: "t14s2q13", number: 13, prompt: "Café", correctAnswer: "A" },
        { id: "t14s2q14", number: 14, prompt: "Apple picking", correctAnswer: "C" },
        { id: "t14s2q15", number: 15, prompt: "Trampoline zone", correctAnswer: "D" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t14s2q16", number: 16, prompt: "How much is a small bag of animal feed?", options: ["£1", "£1.50", "£2", "£2.50"], correctAnswer: "£1.50" },
        { id: "t14s2q17", number: 17, prompt: "How is fruit picking charged?", options: ["flat fee", "by weight", "by time", "free"], correctAnswer: "by weight" },
        { id: "t14s2q18", number: 18, prompt: "What is the cost of apple picking per kilogram?", options: ["£2.50", "£3", "£3.50", "£4"], correctAnswer: "£3.50" },
        { id: "t14s2q19", number: 19, prompt: "Who gets free entry?", options: ["students", "children under 2", "seniors", "large groups"], correctAnswer: "children under 2" },
        { id: "t14s2q20", number: 20, prompt: "How often do tractor rides run?", options: ["every 30 minutes", "every hour", "twice a day", "only on weekends"], correctAnswer: "every hour" },
      ],
    },
  ],
};

const T14_S3 = {
  id: "lt14-s3",
  sectionNumber: 3,
  title: "Planning a Group Coding Project",
  context: "Two students, Ahmed and Sofia, plan their final project for a coding module.",
  speakers: ["Ahmed", "Sofia"],
  turns: [
    { speaker: "Ahmed", text: "Sofia, we need to decide on our final project idea for the coding module soon." },
    { speaker: "Sofia", text: "I know, the proposal is due next week. What are you thinking?" },
    { speaker: "Ahmed", text: "I was considering a simple budgeting app, something people could use to track personal spending." },
    { speaker: "Sofia", text: "That's a solid idea, practical and not overly complex for the time we have. Should we add any specific features to make it stand out?" },
    { speaker: "Ahmed", text: "Maybe a feature that categorises spending automatically, based on the transaction description." },
    { speaker: "Sofia", text: "That would definitely make it more impressive, though it might require some more advanced text processing than we've covered in class." },
    { speaker: "Ahmed", text: "True, we might need to research that separately. Should we split the work by front-end and back-end, like we usually do?" },
    { speaker: "Sofia", text: "That's worked well before, I'll take the back-end again if that's alright with you." },
    { speaker: "Ahmed", text: "Sounds good, I'll handle the front-end interface then." },
    { speaker: "Sofia", text: "What about the database, who's setting that up?" },
    { speaker: "Ahmed", text: "I think that naturally falls under your back-end work, if that's fine." },
    { speaker: "Sofia", text: "Yeah, that makes sense, I'll set that up early so you can start connecting the interface to it." },
    { speaker: "Ahmed", text: "Perfect. When should we aim to have a basic working version ready?" },
    { speaker: "Sofia", text: "I think two weeks before the final deadline would give us enough time to test and fix any bugs." },
    { speaker: "Ahmed", text: "Agreed. Should we also prepare a short demo video for the submission?" },
    { speaker: "Sofia", text: "Yes, I believe that's actually a requirement this year, not just optional." },
    { speaker: "Ahmed", text: "Good thing you checked, I'll start planning what to include in that once the app is mostly working." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t14s3q21", number: 21, prompt: "What is their project idea?", options: ["a to-do list app", "a budgeting app", "a weather app", "a recipe app"], correctAnswer: "a budgeting app" },
        { id: "t14s3q22", number: 22, prompt: "What feature would make the app stand out?", options: ["dark mode", "automatic spending categorisation", "social sharing", "voice commands"], correctAnswer: "automatic spending categorisation" },
        { id: "t14s3q23", number: 23, prompt: "What challenge might the categorisation feature require?", options: ["more storage space", "more advanced text processing", "a bigger team", "more funding"], correctAnswer: "more advanced text processing" },
        { id: "t14s3q24", number: 24, prompt: "Who will handle the database?", options: ["Ahmed", "Sofia", "both equally", "neither"], correctAnswer: "Sofia" },
        { id: "t14s3q25", number: 25, prompt: "When do they want a basic working version ready?", options: ["1 week before deadline", "2 weeks before deadline", "on the deadline", "1 month before deadline"], correctAnswer: "2 weeks before deadline" },
      ],
    },
    {
      type: "matching",
      matchingPrompt: "Who is responsible for each task?",
      options: [
        { letter: "A", label: "Ahmed" },
        { letter: "B", label: "Sofia" },
      ],
      questions: [
        { id: "t14s3q26", number: 26, prompt: "Front-end interface", correctAnswer: "A" },
        { id: "t14s3q27", number: 27, prompt: "Back-end development", correctAnswer: "B" },
        { id: "t14s3q28", number: 28, prompt: "Setting up the database", correctAnswer: "B" },
        { id: "t14s3q29", number: 29, prompt: "Planning the demo video", correctAnswer: "A" },
        { id: "t14s3q30", number: 30, prompt: "Suggesting the original app idea", correctAnswer: "A" },
      ],
    },
  ],
};

const T14_S4 = {
  id: "lt14-s4",
  sectionNumber: 4,
  title: "The History of Glass-Making",
  context: "A lecturer traces the development of glass-making from ancient times to today.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture traces the history of glass-making, a technology with a surprisingly long and continuous history." },
    { speaker: "Lecturer", text: "The earliest known glass objects date to around thirty-five hundred BCE in Mesopotamia and ancient Egypt, though these were initially small beads and decorative items rather than practical vessels." },
    { speaker: "Lecturer", text: "True glassblowing, the technique of inflating molten glass using a hollow tube, is generally credited to Syrian craftsmen around the first century BCE, a genuinely transformative innovation." },
    { speaker: "Lecturer", text: "Glassblowing dramatically increased production speed and allowed for the creation of much thinner, lighter vessels than earlier casting or core-forming methods had ever permitted." },
    { speaker: "Lecturer", text: "This technique spread rapidly throughout the Roman Empire, and glass vessels, once an exclusive luxury item, became considerably more widely available and affordable, even to comparatively ordinary Roman households." },
    { speaker: "Lecturer", text: "Following the fall of Rome, glass-making expertise and production largely continued and further developed in the Islamic world and in Venice, which became particularly famous for exceptionally high-quality glass production from the medieval period onward." },
    { speaker: "Lecturer", text: "Venetian glassmakers on the island of Murano developed closely guarded techniques for producing exceptionally clear, refined glass, and were, for a considerable period, legally forbidden from leaving the city, in order to protect these valuable trade secrets from foreign competitors." },
    { speaker: "Lecturer", text: "A major later innovation came in the seventeenth century with the development of lead crystal glass in England, which was more brilliant, refractive, and easier to cut decoratively than earlier standard glass formulations." },
    { speaker: "Lecturer", text: "The nineteenth and twentieth centuries brought further transformative industrial innovations, including automated glass-bottle manufacturing machinery and, significantly, the float glass process, developed in the nineteen fifties, which enabled the mass production of the flat, perfectly uniform glass sheets we now use in windows worldwide." },
    { speaker: "Lecturer", text: "Modern glass science continues to advance further still, with specialised glass types now engineered for smartphone screens, fibre optic cables, and advanced spacecraft windows, demonstrating the material's continued and remarkable technological relevance today." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: The History of Glass-Making",
      summaryTemplate: "The earliest known glass objects date to around 3500 BCE in Mesopotamia and (31)______. True glassblowing is credited to (32)______ craftsmen around the first century BCE. This technique allowed for much thinner and lighter (33)______ than earlier methods. Glassblowing spread throughout the (34)______ Empire, making glass more widely available. After Rome's fall, expertise continued in the Islamic world and in (35)______, famous for high-quality glass. Glassmakers on the island of (36)______ were forbidden from leaving the city to protect trade secrets. In the seventeenth century, (37)______ crystal glass was developed in England, more brilliant and easier to cut. The (38)______ glass process, developed in the 1950s, enabled mass production of flat glass sheets. Modern glass is now engineered for smartphone screens and fibre (39)______ cables. This shows the material's continued technological (40)______ today.",
      questions: [
        { id: "t14s4q31", number: 31, acceptableAnswers: ["egypt"] },
        { id: "t14s4q32", number: 32, acceptableAnswers: ["syrian"] },
        { id: "t14s4q33", number: 33, acceptableAnswers: ["vessels"] },
        { id: "t14s4q34", number: 34, acceptableAnswers: ["roman"] },
        { id: "t14s4q35", number: 35, acceptableAnswers: ["venice"] },
        { id: "t14s4q36", number: 36, acceptableAnswers: ["murano"] },
        { id: "t14s4q37", number: 37, acceptableAnswers: ["lead"] },
        { id: "t14s4q38", number: 38, acceptableAnswers: ["float"] },
        { id: "t14s4q39", number: 39, acceptableAnswers: ["optic"] },
        { id: "t14s4q40", number: 40, acceptableAnswers: ["relevance"] },
      ],
    },
  ],
};

const LISTENING_TEST_14 = { id: "ltest-14", number: 14, sections: [T14_S1, T14_S2, T14_S3, T14_S4] };

/* ============================================================
   DATA: LISTENING TEST 15
   ============================================================ */
const T15_S1 = {
  id: "lt15-s1",
  sectionNumber: 1,
  title: "Enquiring About Event Catering",
  context: "A man phones a caterer to arrange food for a retirement party.",
  speakers: ["Caterer", "Caller"],
  turns: [
    { speaker: "Caterer", text: "Good afternoon, Willow Catering, this is Grace." },
    { speaker: "Caller", text: "Hi, I'm organising a work event and wanted to ask about catering options." },
    { speaker: "Caterer", text: "Sure, what kind of event is it?" },
    { speaker: "Caller", text: "It's a retirement party, for around forty people." },
    { speaker: "Caterer", text: "Lovely, and did you have a food style in mind, or would you like some suggestions?" },
    { speaker: "Caller", text: "I think a buffet would work best for that many people." },
    { speaker: "Caterer", text: "Good choice, our standard buffet package is fourteen pounds fifty per person, and includes a mix of hot and cold options." },
    { speaker: "Caller", text: "That sounds reasonable. Does that include desserts?" },
    { speaker: "Caterer", text: "Desserts are separate, an additional three pounds fifty per person if you'd like to add that." },
    { speaker: "Caller", text: "Let's add that, a retirement party needs cake and desserts." },
    { speaker: "Caterer", text: "Great choice. Do you have any dietary requirements to consider?" },
    { speaker: "Caller", text: "Yes, we'll have two vegetarians and one person who's gluten-free." },
    { speaker: "Caterer", text: "No problem, we can easily accommodate that within the standard package at no extra cost." },
    { speaker: "Caller", text: "Perfect. What about drinks, is that included, or separate?" },
    { speaker: "Caterer", text: "Drinks are separate, we offer a soft drinks package at two pounds per person, or you can arrange your own drinks if you prefer." },
    { speaker: "Caller", text: "We'll take the soft drinks package too, that's simpler for us." },
    { speaker: "Caterer", text: "Great. And when is the event?" },
    { speaker: "Caller", text: "It's on the twenty-eighth, starting at one in the afternoon." },
    { speaker: "Caterer", text: "Understood, we'd need setup access from about eleven thirty that morning. Could I take your name for the booking?" },
    { speaker: "Caller", text: "It's Malcolm Reid, that's R-E-I-D." },
    { speaker: "Caterer", text: "Thank you, Malcolm, and a contact number please?" },
    { speaker: "Caller", text: "It's oh seven eight eight, two two, five five one six." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "EVENT CATERING BOOKING FORM",
      questions: [
        { id: "t15s1q1", number: 1, prompt: "Event type:", acceptableAnswers: ["retirement party"] },
        { id: "t15s1q2", number: 2, prompt: "Number of guests:", acceptableAnswers: ["40", "forty"] },
        { id: "t15s1q3", number: 3, prompt: "Food style chosen:", acceptableAnswers: ["buffet"] },
        { id: "t15s1q4", number: 4, prompt: "Standard buffet cost per person: £", acceptableAnswers: ["14.50"] },
        { id: "t15s1q5", number: 5, prompt: "Dessert cost per person: £", acceptableAnswers: ["3.50"] },
        { id: "t15s1q6", number: 6, prompt: "Number of vegetarian guests:", acceptableAnswers: ["2", "two"] },
        { id: "t15s1q7", number: 7, prompt: "Soft drinks package cost per person: £", acceptableAnswers: ["2", "two"] },
        { id: "t15s1q8", number: 8, prompt: "Event date: the", acceptableAnswers: ["28th", "twenty-eighth", "28"] },
        { id: "t15s1q9", number: 9, prompt: "Setup access needed from:", acceptableAnswers: ["11:30am", "half eleven"] },
        { id: "t15s1q10", number: 10, prompt: "Customer surname:", acceptableAnswers: ["reid"] },
      ],
    },
  ],
};

const T15_S2 = {
  id: "lt15-s2",
  sectionNumber: 2,
  title: "A Guide to a Historical Castle",
  context: "A tour guide introduces visitors to the different areas of a historical castle.",
  speakers: ["Guide"],
  turns: [
    { speaker: "Guide", text: "Welcome to Ravenscroft Castle, built originally in the twelfth century. Let me take you through what you'll see today." },
    { speaker: "Guide", text: "We'll start in the Great Hall, which was used historically for banquets and important ceremonial gatherings, and still contains some of the original medieval stonework." },
    { speaker: "Guide", text: "From there, we move to the Keep, the castle's oldest and most fortified section, which served as the final defensive stronghold if outer walls were ever breached." },
    { speaker: "Guide", text: "The Keep now houses a small museum displaying weapons and armour recovered during archaeological excavations conducted on the site during the nineteen sixties." },
    { speaker: "Guide", text: "Next, we'll visit the Chapel, added somewhat later in the fourteenth century, notable for its surviving stained glass, remarkably intact despite the castle's otherwise turbulent history." },
    { speaker: "Guide", text: "Finally, we'll walk the castle walls themselves, offering excellent views over the surrounding countryside, though I should mention there are quite a few steps, so please let me know now if that's a concern." },
    { speaker: "Guide", text: "The castle grounds also include a walled garden, restored relatively recently based on original historical planting records discovered in the castle archives." },
    { speaker: "Guide", text: "Photography is permitted throughout the castle, except within the Chapel, where flash photography specifically is restricted to help protect the fragile historic glass." },
    { speaker: "Guide", text: "The full tour typically takes around ninety minutes, though you're welcome to explore at your own pace afterward if you'd like to revisit anything." },
    { speaker: "Guide", text: "Finally, the gift shop and café are both located near the main entrance, and I'd recommend the café's scones, which are made fresh on site daily." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which area does each statement describe?",
      options: [
        { letter: "A", label: "Great Hall" },
        { letter: "B", label: "Keep" },
        { letter: "C", label: "Chapel" },
        { letter: "D", label: "Castle walls" },
      ],
      questions: [
        { id: "t15s2q11", number: 11, prompt: "Used for banquets historically", correctAnswer: "A" },
        { id: "t15s2q12", number: 12, prompt: "Houses a small museum", correctAnswer: "B" },
        { id: "t15s2q13", number: 13, prompt: "Has surviving stained glass", correctAnswer: "C" },
        { id: "t15s2q14", number: 14, prompt: "Offers views over the countryside", correctAnswer: "D" },
        { id: "t15s2q15", number: 15, prompt: "Was the final defensive stronghold", correctAnswer: "B" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t15s2q16", number: 16, prompt: "When was the Chapel added?", options: ["12th century", "13th century", "14th century", "15th century"], correctAnswer: "14th century" },
        { id: "t15s2q17", number: 17, prompt: "When were the museum's artefacts excavated?", options: ["1940s", "1960s", "1980s", "2000s"], correctAnswer: "1960s" },
        { id: "t15s2q18", number: 18, prompt: "Where is flash photography restricted?", options: ["the Keep", "the Great Hall", "the Chapel", "the castle walls"], correctAnswer: "the Chapel" },
        { id: "t15s2q19", number: 19, prompt: "How long does the full tour take?", options: ["45 minutes", "60 minutes", "90 minutes", "120 minutes"], correctAnswer: "90 minutes" },
        { id: "t15s2q20", number: 20, prompt: "What does the guide recommend from the café?", options: ["sandwiches", "scones", "soup", "cake"], correctAnswer: "scones" },
      ],
    },
  ],
};

const T15_S3 = {
  id: "lt15-s3",
  sectionNumber: 3,
  title: "Planning a Debate Competition Team",
  context: "A teacher, Mr. Osei, and a student, Amelia, plan a school debate team.",
  speakers: ["Mr. Osei", "Amelia"],
  turns: [
    { speaker: "Mr. Osei", text: "Amelia, thanks for coming to discuss the debate competition team. Have you thought about who else should join?" },
    { speaker: "Amelia", text: "Yes, I think Ben would be a strong choice, he's confident speaking and good under pressure." },
    { speaker: "Mr. Osei", text: "I agree, he did well in the class debates earlier this term. Anyone else in mind?" },
    { speaker: "Amelia", text: "I was also thinking about Priya, she's really good at research, even if she's a bit quieter when actually speaking." },
    { speaker: "Mr. Osei", text: "That's a good balance actually, strong research paired with strong delivery from Ben." },
    { speaker: "Amelia", text: "Should the team have four members total, or is three enough?" },
    { speaker: "Mr. Osei", text: "Three should be fine for this particular competition format, based on last year's rules." },
    { speaker: "Amelia", text: "Okay, I'll ask Ben and Priya today then. When's the first practice session?" },
    { speaker: "Mr. Osei", text: "I was thinking next Monday after school, in room twelve." },
    { speaker: "Amelia", text: "That should work for both of them, I'll confirm with them directly." },
    { speaker: "Mr. Osei", text: "Great. We'll also need to choose our first practice topic, any preference?" },
    { speaker: "Amelia", text: "Maybe something related to school uniforms, it's a topic everyone can relate to easily." },
    { speaker: "Mr. Osei", text: "Good choice for a first practice round. I'll prepare some research materials on that beforehand." },
    { speaker: "Amelia", text: "Thank you. Also, do we need to register the team formally somewhere?" },
    { speaker: "Mr. Osei", text: "Yes, I'll handle the official registration with the competition organisers this week." },
    { speaker: "Amelia", text: "Great, let me know if you need anything from us for that." },
    { speaker: "Mr. Osei", text: "I'll just need everyone's full names and year groups, I'll email you a form to fill in." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t15s3q21", number: 21, prompt: "How many team members will there be in total?", options: ["two", "three", "four", "five"], correctAnswer: "three" },
        { id: "t15s3q22", number: 22, prompt: "What is Ben known for?", options: ["research skills", "confident speaking under pressure", "writing skills", "time management"], correctAnswer: "confident speaking under pressure" },
        { id: "t15s3q23", number: 23, prompt: "What is Priya known for?", options: ["confident speaking", "research skills", "leadership", "debating experience"], correctAnswer: "research skills" },
        { id: "t15s3q24", number: 24, prompt: "When is the first practice session?", options: ["Monday after school", "Tuesday morning", "Wednesday lunchtime", "Friday afternoon"], correctAnswer: "Monday after school" },
        { id: "t15s3q25", number: 25, prompt: "What topic will they practise with first?", options: ["climate change", "school uniforms", "social media", "voting age"], correctAnswer: "school uniforms" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t15s3q26", number: 26, prompt: "Who will confirm participation with Ben and Priya?", acceptableAnswers: ["amelia"] },
        { id: "t15s3q27", number: 27, prompt: "Who will register the team officially?", acceptableAnswers: ["mr. osei", "mr osei"] },
        { id: "t15s3q28", number: 28, prompt: "What will Mr. Osei prepare before the first practice?", acceptableAnswers: ["research materials"] },
        { id: "t15s3q29", number: 29, prompt: "What information does Mr. Osei need for registration?", acceptableAnswers: ["full names and year groups", "names and year groups"] },
        { id: "t15s3q30", number: 30, prompt: "Where will the first practice be held?", acceptableAnswers: ["room twelve", "room 12"] },
      ],
    },
  ],
};

const T15_S4 = {
  id: "lt15-s4",
  sectionNumber: 4,
  title: "The Psychology of Colour Perception",
  context: "A lecturer discusses the biological and cultural dimensions of how we perceive colour.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture explores colour perception, examining both the underlying biological mechanisms and some surprisingly significant psychological and cultural dimensions." },
    { speaker: "Lecturer", text: "Colour perception begins in the retina, where specialised cells called cones detect different wavelengths of light. Most humans possess three distinct types of cones, each maximally sensitive to roughly red, green, or blue wavelengths." },
    { speaker: "Lecturer", text: "The brain then combines and interprets signals from these three cone types to construct our overall subjective experience of colour, a considerably more complex neural process than simply passively detecting incoming wavelengths." },
    { speaker: "Lecturer", text: "Colour blindness typically results from one or more cone types being absent or functioning abnormally, with red-green colour blindness representing by far the most common form, affecting a notably higher proportion of men than women due to the specific genetics involved." },
    { speaker: "Lecturer", text: "Interestingly, colour perception isn't purely a fixed biological given; it's also measurably influenced by context and surrounding colours, a well-documented phenomenon known as simultaneous colour contrast, where the same exact colour can appear noticeably different depending on what colours immediately surround it." },
    { speaker: "Lecturer", text: "Culture and language also appear to meaningfully shape colour perception and categorisation in interesting ways. Some languages have considerably fewer basic colour terms than English, and speakers of those languages sometimes categorise and even distinguish between colours somewhat differently as a direct result." },
    { speaker: "Lecturer", text: "Colour also carries strong psychological and emotional associations, though researchers caution that many popular claims about colour psychology, such as specific claims that a particular colour reliably increases appetite or productivity, are considerably less robustly scientifically supported than commonly assumed in popular media." },
    { speaker: "Lecturer", text: "What does appear to be more robustly established is that colour associations are often heavily culturally specific rather than universal; white, for example, is strongly associated with mourning in some cultures, while being equally strongly associated with purity and weddings in others." },
    { speaker: "Lecturer", text: "Marketing and design industries nonetheless invest heavily in colour psychology research, given colour's evident and measurable influence on consumer perception, brand recognition, and purchasing decisions, even where the precise underlying causal mechanisms genuinely remain incompletely understood." },
    { speaker: "Lecturer", text: "Understanding these combined biological, psychological, and cultural dimensions of colour helps explain why colour perception, though it feels entirely simple and automatic to us as individuals, is actually a remarkably complex, multilayered phenomenon." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: How We Perceive Colour",
      summaryTemplate: "Colour perception begins in the retina, where cells called (31)______ detect different wavelengths of light. Most humans have three types of cones, sensitive to red, green, or (32)______ wavelengths. Colour blindness usually results from one or more cone types being (33)______ or functioning abnormally. Red-green colour blindness affects more (34)______ than women due to genetics. Colour perception is influenced by surrounding colours, a phenomenon called simultaneous colour (35)______. Some languages have fewer basic colour (36)______ than English, affecting how speakers categorise colours. Many popular claims about colour psychology are less scientifically (37)______ than commonly assumed. Colour associations are often heavily (38)______ specific rather than universal. White is associated with mourning in some cultures and with (39)______ in others. Marketing industries invest heavily in colour psychology due to its influence on consumer (40)______.",
      questions: [
        { id: "t15s4q31", number: 31, acceptableAnswers: ["cones"] },
        { id: "t15s4q32", number: 32, acceptableAnswers: ["blue"] },
        { id: "t15s4q33", number: 33, acceptableAnswers: ["absent"] },
        { id: "t15s4q34", number: 34, acceptableAnswers: ["men"] },
        { id: "t15s4q35", number: 35, acceptableAnswers: ["contrast"] },
        { id: "t15s4q36", number: 36, acceptableAnswers: ["terms"] },
        { id: "t15s4q37", number: 37, acceptableAnswers: ["supported"] },
        { id: "t15s4q38", number: 38, acceptableAnswers: ["culturally"] },
        { id: "t15s4q39", number: 39, acceptableAnswers: ["purity", "weddings"] },
        { id: "t15s4q40", number: 40, acceptableAnswers: ["perception", "purchasing"] },
      ],
    },
  ],
};

const LISTENING_TEST_15 = { id: "ltest-15", number: 15, sections: [T15_S1, T15_S2, T15_S3, T15_S4] };

/* ============================================================
   DATA: LISTENING TEST 16
   ============================================================ */
const T16_S1 = {
  id: "lt16-s1",
  sectionNumber: 1,
  title: "Enquiring About Bike Rental",
  context: "A woman phones a bike rental shop to enquire about renting bikes for a weekend.",
  speakers: ["Staff", "Caller"],
  turns: [
    { speaker: "Staff", text: "Good morning, Pedal Power Rentals, this is Josh." },
    { speaker: "Caller", text: "Hi, I'd like to rent a couple of bikes for a weekend trip." },
    { speaker: "Staff", text: "Sure, how many bikes and for how long?" },
    { speaker: "Caller", text: "Two bikes, from Saturday morning to Sunday evening." },
    { speaker: "Staff", text: "That's a two day rental then. Standard bikes are fifteen pounds a day each, or we have hybrid bikes at twenty-two pounds a day if you want something a bit more versatile." },
    { speaker: "Caller", text: "I think standard bikes will be fine for us." },
    { speaker: "Staff", text: "Good choice. Would you like helmets included? That's an extra three pounds per helmet for the whole rental period." },
    { speaker: "Caller", text: "Yes, we'll take two helmets please." },
    { speaker: "Staff", text: "No problem. Do you need any accessories, like a bike lock or pannier bags?" },
    { speaker: "Caller", text: "A lock would be useful actually." },
    { speaker: "Staff", text: "Sure, locks are two pounds fifty each for the rental period." },
    { speaker: "Caller", text: "Let's add one lock, we can share it between the two of us." },
    { speaker: "Staff", text: "Understood. Is there a deposit required?" },
    { speaker: "Staff", text: "Yes, a fifty pound deposit per bike, fully refunded when the bikes are returned undamaged." },
    { speaker: "Caller", text: "That's fine. What time can we collect them on Saturday?" },
    { speaker: "Staff", text: "We open at nine, so any time after that." },
    { speaker: "Caller", text: "Great, we'll aim for around nine thirty then. Could I give you my details? It's Naomi Fischer, that's F-I-S-C-H-E-R." },
    { speaker: "Staff", text: "Thank you, Naomi. And a contact number?" },
    { speaker: "Caller", text: "It's oh seven six five, three three, one nine four two." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "BIKE RENTAL BOOKING FORM",
      questions: [
        { id: "t16s1q1", number: 1, prompt: "Number of bikes:", acceptableAnswers: ["2", "two"] },
        { id: "t16s1q2", number: 2, prompt: "Rental duration:", acceptableAnswers: ["2 days", "two days"] },
        { id: "t16s1q3", number: 3, prompt: "Bike type chosen:", acceptableAnswers: ["standard"] },
        { id: "t16s1q4", number: 4, prompt: "Standard bike cost per day: £", acceptableAnswers: ["15", "fifteen"] },
        { id: "t16s1q5", number: 5, prompt: "Extra cost per helmet: £", acceptableAnswers: ["3", "three"] },
        { id: "t16s1q6", number: 6, prompt: "Number of locks needed:", acceptableAnswers: ["1", "one"] },
        { id: "t16s1q7", number: 7, prompt: "Lock cost: £", acceptableAnswers: ["2.50", "two fifty"] },
        { id: "t16s1q8", number: 8, prompt: "Deposit per bike: £", acceptableAnswers: ["50", "fifty"] },
        { id: "t16s1q9", number: 9, prompt: "Customer surname:", acceptableAnswers: ["fischer"] },
        { id: "t16s1q10", number: 10, prompt: "Contact number:", acceptableAnswers: ["0765331942", "07653 31942", "0765 33 1942"] },
      ],
    },
  ],
};

const T16_S2 = {
  id: "lt16-s2",
  sectionNumber: 2,
  title: "Introduction to an Escape Room Venue",
  context: "A staff member introduces visitors to an escape room venue's rooms and rules.",
  speakers: ["Staff"],
  turns: [
    { speaker: "Staff", text: "Welcome to Puzzle Chambers, thanks for booking with us today. Let me explain how everything works before you head into your room." },
    { speaker: "Staff", text: "We currently have three rooms running. The Haunted Manor is our most popular, suitable for beginners, with a good mix of puzzles and light spooky theming." },
    { speaker: "Staff", text: "The Bank Heist room is our medium difficulty option, more puzzle-focused and less reliant on searching for hidden objects." },
    { speaker: "Staff", text: "And our hardest room, Spaceship Escape, is recommended only for experienced escape room players, since the puzzles are considerably more complex and less guided." },
    { speaker: "Staff", text: "Each room takes a maximum of sixty minutes, and groups can range from two to six players depending on the specific room." },
    { speaker: "Staff", text: "If you get stuck, there's a hint system, you can request up to three hints per session using a button located inside the room." },
    { speaker: "Staff", text: "Prices vary by group size: for two to three players it's twenty-eight pounds per person, and for four to six players it drops to twenty-two pounds per person." },
    { speaker: "Staff", text: "We recommend arriving at least fifteen minutes before your booked slot, since late arrivals may have reduced time inside the actual room." },
    { speaker: "Staff", text: "Lockers are available free of charge for storing bags and coats before you enter." },
    { speaker: "Staff", text: "Finally, please note that due to the physical nature of some puzzles, Spaceship Escape isn't recommended for anyone with mobility difficulties, though our other two rooms are fully accessible." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which room does each statement describe?",
      options: [
        { letter: "A", label: "Haunted Manor" },
        { letter: "B", label: "Bank Heist" },
        { letter: "C", label: "Spaceship Escape" },
      ],
      questions: [
        { id: "t16s2q11", number: 11, prompt: "Suitable for beginners", correctAnswer: "A" },
        { id: "t16s2q12", number: 12, prompt: "Recommended only for experienced players", correctAnswer: "C" },
        { id: "t16s2q13", number: 13, prompt: "More puzzle-focused, less object-searching", correctAnswer: "B" },
        { id: "t16s2q14", number: 14, prompt: "Not recommended for anyone with mobility difficulties", correctAnswer: "C" },
        { id: "t16s2q15", number: 15, prompt: "The most popular room", correctAnswer: "A" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t16s2q16", number: 16, prompt: "What is the maximum time for a room?", options: ["45 minutes", "60 minutes", "75 minutes", "90 minutes"], correctAnswer: "60 minutes" },
        { id: "t16s2q17", number: 17, prompt: "How many hints can a group request per session?", options: ["one", "two", "three", "unlimited"], correctAnswer: "three" },
        { id: "t16s2q18", number: 18, prompt: "What is the price per person for 4-6 players?", options: ["£18", "£22", "£25", "£28"], correctAnswer: "£22" },
        { id: "t16s2q19", number: 19, prompt: "How early should visitors arrive?", options: ["5 minutes", "10 minutes", "15 minutes", "30 minutes"], correctAnswer: "15 minutes" },
        { id: "t16s2q20", number: 20, prompt: "How much do lockers cost?", options: ["£1", "£2", "£5", "free"], correctAnswer: "free" },
      ],
    },
  ],
};

const T16_S3 = {
  id: "lt16-s3",
  sectionNumber: 3,
  title: "Discussing a Translation Project",
  context: "Two language students, Yusuf and Elena, plan a collaborative translation project.",
  speakers: ["Yusuf", "Elena"],
  turns: [
    { speaker: "Yusuf", text: "Elena, we need to pick the text we're translating for our final project soon." },
    { speaker: "Elena", text: "I know, I was thinking maybe a short story rather than something like a technical document, more interesting to work with." },
    { speaker: "Yusuf", text: "I agree, though a short story might have more idiomatic language that's genuinely tricky to translate accurately." },
    { speaker: "Elena", text: "True, but that's actually a good thing for demonstrating our skills, dealing with tricky idioms is exactly what the assessment is looking for." },
    { speaker: "Yusuf", text: "Fair point. Do you have a specific story in mind?" },
    { speaker: "Elena", text: "I found a contemporary short story by a lesser-known author, it's not been translated into English before as far as I can tell." },
    { speaker: "Yusuf", text: "That's actually ideal, since we won't be able to accidentally reference an existing translation." },
    { speaker: "Elena", text: "Exactly what I thought too. How should we split the work? Alternate paragraphs, or each translate half the story separately?" },
    { speaker: "Yusuf", text: "I think alternating paragraphs might create inconsistency in tone, maybe we should each do a full first draft of the whole story independently, then compare and merge the best version together." },
    { speaker: "Elena", text: "That's more work, but probably produces a better, more consistent final result." },
    { speaker: "Yusuf", text: "Agreed, let's do that then. When should we have our individual drafts done by?" },
    { speaker: "Elena", text: "How about two weeks from now, that gives us time to properly compare and merge afterward." },
    { speaker: "Yusuf", text: "Sounds good. Should we also include a short translator's commentary explaining our key decisions?" },
    { speaker: "Elena", text: "Yes, I believe that's actually a required part of the submission, not optional." },
    { speaker: "Yusuf", text: "Right, I'll double check the assignment brief just to be certain, but I'm fairly sure you're right." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t16s3q21", number: 21, prompt: "What type of text are they translating?", options: ["a technical document", "a short story", "a poem", "a news article"], correctAnswer: "a short story" },
        { id: "t16s3q22", number: 22, prompt: "Why is Elena's chosen story a good option?", options: ["it's very famous", "it hasn't been translated before", "it's very short", "it's easy to translate"], correctAnswer: "it hasn't been translated before" },
        { id: "t16s3q23", number: 23, prompt: "How will they split the translation work?", options: ["alternate paragraphs", "each translate the whole story independently, then merge", "one person does it all", "randomly assign sections"], correctAnswer: "each translate the whole story independently, then merge" },
        { id: "t16s3q24", number: 24, prompt: "Why did they reject alternating paragraphs?", options: ["it takes too long", "it might create inconsistency in tone", "it's against the rules", "it's too easy"], correctAnswer: "it might create inconsistency in tone" },
        { id: "t16s3q25", number: 25, prompt: "When do they want individual drafts finished?", options: ["one week", "two weeks", "three weeks", "one month"], correctAnswer: "two weeks" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t16s3q26", number: 26, prompt: "What must accompany the translation, according to Elena?", acceptableAnswers: ["a translator's commentary", "translator's commentary"] },
        { id: "t16s3q27", number: 27, prompt: "What will the commentary explain?", acceptableAnswers: ["key decisions", "their key decisions"] },
        { id: "t16s3q28", number: 28, prompt: "What will Yusuf check to confirm the commentary requirement?", acceptableAnswers: ["the assignment brief"] },
        { id: "t16s3q29", number: 29, prompt: "What kind of language did Yusuf worry a short story might contain?", acceptableAnswers: ["idiomatic language", "idioms"] },
        { id: "t16s3q30", number: 30, prompt: "What will happen after both drafts are complete?", acceptableAnswers: ["compare and merge them", "they will be merged"] },
      ],
    },
  ],
};

const T16_S4 = {
  id: "lt16-s4",
  sectionNumber: 4,
  title: "The Biology of Photosynthesis",
  context: "A lecturer explains the process and importance of photosynthesis.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture covers photosynthesis, the fundamental process that ultimately sustains almost all life on Earth." },
    { speaker: "Lecturer", text: "Photosynthesis is the process by which plants, algae, and certain bacteria convert light energy, water, and carbon dioxide into glucose and oxygen." },
    { speaker: "Lecturer", text: "This process occurs primarily within specialised structures called chloroplasts, found in plant cells, which contain the green pigment chlorophyll responsible for absorbing light energy." },
    { speaker: "Lecturer", text: "Photosynthesis can be broadly divided into two main stages: the light-dependent reactions and the light-independent reactions, sometimes called the Calvin cycle." },
    { speaker: "Lecturer", text: "During the light-dependent reactions, which occur within the chloroplast's internal membranes, absorbed light energy is used to split water molecules, releasing oxygen as a byproduct and generating energy-carrying molecules used in the subsequent stage." },
    { speaker: "Lecturer", text: "The light-independent Calvin cycle then uses this generated energy, along with absorbed carbon dioxide, to synthesise glucose through a series of enzyme-driven chemical reactions, notably without requiring light directly for this particular stage itself." },
    { speaker: "Lecturer", text: "The overall chemical equation for photosynthesis can be summarised as carbon dioxide plus water, in the presence of light energy, producing glucose plus oxygen." },
    { speaker: "Lecturer", text: "Photosynthesis is fundamentally important for two major interconnected reasons: it produces the vast majority of atmospheric oxygen that most life on Earth depends on for respiration, and it forms the foundational base of nearly all food chains, since plants serve as primary producers that other organisms ultimately depend on for energy." },
    { speaker: "Lecturer", text: "Various environmental factors influence the overall rate of photosynthesis, including light intensity, carbon dioxide concentration, and temperature, with each factor potentially becoming a limiting factor if it falls below the level a plant needs for optimal photosynthetic activity." },
    { speaker: "Lecturer", text: "Understanding photosynthesis has significant practical agricultural applications, since optimising these various environmental factors within greenhouse growing conditions can substantially increase crop yields for commercial food production." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: How Photosynthesis Works",
      summaryTemplate: "Photosynthesis converts light energy, water, and carbon dioxide into glucose and (31)______. This process occurs mainly within structures called (32)______, which contain the pigment chlorophyll. Photosynthesis has two stages: the light-dependent reactions and the light-independent reactions, also called the (33)______ cycle. During the light-dependent reactions, light energy is used to split (34)______ molecules, releasing oxygen. The Calvin cycle uses this energy along with absorbed carbon dioxide to synthesise (35)______. Photosynthesis produces most of the Earth's atmospheric (36)______, which most life depends on for respiration. It also forms the base of nearly all food (37)______, since plants are primary producers. The rate of photosynthesis is influenced by light intensity, carbon dioxide concentration, and (38)______. Any of these factors can become a (39)______ factor if too low. Optimising these factors in greenhouses can increase crop (40)______ for food production.",
      questions: [
        { id: "t16s4q31", number: 31, acceptableAnswers: ["oxygen"] },
        { id: "t16s4q32", number: 32, acceptableAnswers: ["chloroplasts"] },
        { id: "t16s4q33", number: 33, acceptableAnswers: ["calvin"] },
        { id: "t16s4q34", number: 34, acceptableAnswers: ["water"] },
        { id: "t16s4q35", number: 35, acceptableAnswers: ["glucose"] },
        { id: "t16s4q36", number: 36, acceptableAnswers: ["oxygen"] },
        { id: "t16s4q37", number: 37, acceptableAnswers: ["chains"] },
        { id: "t16s4q38", number: 38, acceptableAnswers: ["temperature"] },
        { id: "t16s4q39", number: 39, acceptableAnswers: ["limiting"] },
        { id: "t16s4q40", number: 40, acceptableAnswers: ["yields"] },
      ],
    },
  ],
};

const LISTENING_TEST_16 = { id: "ltest-16", number: 16, sections: [T16_S1, T16_S2, T16_S3, T16_S4] };

/* ============================================================
   DATA: LISTENING TEST 17
   ============================================================ */
const T17_S1 = {
  id: "lt17-s1",
  sectionNumber: 1,
  title: "Booking a Moving Truck",
  context: "A woman phones a van rental company to book a truck for moving flat.",
  speakers: ["Agent", "Caller"],
  turns: [
    { speaker: "Agent", text: "Good afternoon, QuickHaul Van Rental, this is Terry." },
    { speaker: "Caller", text: "Hi, I need to rent a moving truck for the weekend, I'm moving flat." },
    { speaker: "Agent", text: "Sure, what size load are we talking about, roughly?" },
    { speaker: "Caller", text: "Just a studio flat, so not much furniture really." },
    { speaker: "Agent", text: "In that case, our small van should be more than enough, that's twelve pounds ninety-five per hour, with a three hour minimum." },
    { speaker: "Caller", text: "That sounds reasonable. Saturday, ideally picking up around ten in the morning." },
    { speaker: "Agent", text: "Let me check. Yes, that slot's available. Do you have a valid driving licence?" },
    { speaker: "Caller", text: "Yes, I've had mine for six years." },
    { speaker: "Agent", text: "Great, we do need to see the physical licence at pickup, along with one proof of address." },
    { speaker: "Caller", text: "No problem, I'll bring both. Is fuel included in the price?" },
    { speaker: "Agent", text: "No, fuel is separate, you return it with the same fuel level as when you collected it, or there's a refuelling charge." },
    { speaker: "Caller", text: "Understood. Is insurance included?" },
    { speaker: "Agent", text: "Basic insurance is included, but there's an optional damage waiver for an extra eight pounds, which reduces your excess if anything happens." },
    { speaker: "Caller", text: "I'll add that just in case, better safe than sorry." },
    { speaker: "Agent", text: "Good call. Yes, a hundred pound deposit is required, held on your card and released once the van's returned undamaged." },
    { speaker: "Caller", text: "That's fine. Could I book that now? It's Julia Kowalski, that's K-O-W-A-L-S-K-I." },
    { speaker: "Agent", text: "Thank you, Julia. And a contact number?" },
    { speaker: "Caller", text: "It's oh seven eight nine, four four, zero two one seven." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "VAN RENTAL BOOKING FORM",
      questions: [
        { id: "t17s1q1", number: 1, prompt: "Van size chosen:", acceptableAnswers: ["small"] },
        { id: "t17s1q2", number: 2, prompt: "Hourly rate: £", acceptableAnswers: ["12.95"] },
        { id: "t17s1q3", number: 3, prompt: "Minimum hire period:", acceptableAnswers: ["3 hours", "three hours"] },
        { id: "t17s1q4", number: 4, prompt: "Pickup day:", acceptableAnswers: ["saturday"] },
        { id: "t17s1q5", number: 5, prompt: "Pickup time:", acceptableAnswers: ["10am", "ten"] },
        { id: "t17s1q6", number: 6, prompt: "Must be shown at pickup besides licence: proof of", acceptableAnswers: ["address"] },
        { id: "t17s1q7", number: 7, prompt: "Damage waiver extra cost: £", acceptableAnswers: ["8", "eight"] },
        { id: "t17s1q8", number: 8, prompt: "Deposit required: £", acceptableAnswers: ["100", "one hundred"] },
        { id: "t17s1q9", number: 9, prompt: "Customer surname:", acceptableAnswers: ["kowalski"] },
        { id: "t17s1q10", number: 10, prompt: "Contact number:", acceptableAnswers: ["0789440217", "07894 40217", "0789 44 0217"] },
      ],
    },
  ],
};

const T17_S2 = {
  id: "lt17-s2",
  sectionNumber: 2,
  title: "Marina and Boat Club Facilities Talk",
  context: "A speaker introduces new members to the facilities and rules of a marina.",
  speakers: ["Speaker"],
  turns: [
    { speaker: "Speaker", text: "Good afternoon, welcome to Bayview Marina, thank you for coming to this brief introduction session for new members." },
    { speaker: "Speaker", text: "The marina has berths for around one hundred and twenty boats, split between our main pontoon and a smaller, more sheltered section for smaller vessels." },
    { speaker: "Speaker", text: "The clubhouse, located just behind the main pontoon, includes a members' lounge, a small bar, and changing rooms with showers." },
    { speaker: "Speaker", text: "Fuel is available at our pontoon fuel station, open daily from eight until six, and diesel is currently one pound forty-five per litre." },
    { speaker: "Speaker", text: "For membership, we offer an annual berth fee based on boat length, calculated at one hundred and eighty pounds per metre per year." },
    { speaker: "Speaker", text: "Members also have access to a boat lift service for essential maintenance work, which is included free of charge up to twice a year, with additional lifts charged at forty pounds each." },
    { speaker: "Speaker", text: "We run a sailing club every Sunday morning for members interested in racing or simply improving their sailing skills together." },
    { speaker: "Speaker", text: "Security is taken seriously here, with the marina gates operating on a keycard system, accessible twenty-four hours a day for members only." },
    { speaker: "Speaker", text: "Visitor moorings are also available for members' guests, at a daily rate of twenty-five pounds, though these should be booked in advance with the harbourmaster." },
    { speaker: "Speaker", text: "Finally, please note that any significant works on your boat, beyond routine cleaning, require prior notification to the harbourmaster's office for safety and insurance reasons." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t17s2q11", number: 11, prompt: "How many boat berths does the marina have?", options: ["80", "100", "120", "150"], correctAnswer: "120" },
        { id: "t17s2q12", number: 12, prompt: "What is included in the clubhouse?", options: ["a gym", "a members' lounge, bar, and changing rooms", "a swimming pool", "a restaurant only"], correctAnswer: "a members' lounge, bar, and changing rooms" },
        { id: "t17s2q13", number: 13, prompt: "What is the current diesel price per litre?", options: ["£1.25", "£1.35", "£1.45", "£1.55"], correctAnswer: "£1.45" },
        { id: "t17s2q14", number: 14, prompt: "How is the annual berth fee calculated?", options: ["flat rate", "per metre of boat length", "per boat type", "per visit"], correctAnswer: "per metre of boat length" },
        { id: "t17s2q15", number: 15, prompt: "How many free boat lifts are included per year?", options: ["1", "2", "3", "unlimited"], correctAnswer: "2" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t17s2q16", number: 16, prompt: "Sailing club runs every", acceptableAnswers: ["sunday morning", "sunday"] },
        { id: "t17s2q17", number: 17, prompt: "Additional boat lift cost: £", acceptableAnswers: ["40", "forty"] },
        { id: "t17s2q18", number: 18, prompt: "Marina gates use a", acceptableAnswers: ["keycard system", "keycard"] },
        { id: "t17s2q19", number: 19, prompt: "Visitor mooring daily rate: £", acceptableAnswers: ["25", "twenty-five"] },
        { id: "t17s2q20", number: 20, prompt: "Significant boat works require prior notification to the", acceptableAnswers: ["harbourmaster"] },
      ],
    },
  ],
};

const T17_S3 = {
  id: "lt17-s3",
  sectionNumber: 3,
  title: "Analysing a Business Case Study",
  context: "Two students, Diego and Fatima, discuss a business case study assignment.",
  speakers: ["Diego", "Fatima"],
  turns: [
    { speaker: "Diego", text: "Fatima, have you looked at the business case study we need to analyse for next week?" },
    { speaker: "Fatima", text: "Yes, it's about a retail company that expanded too quickly into international markets and ran into serious financial trouble." },
    { speaker: "Diego", text: "Right, what do you think was their main mistake?" },
    { speaker: "Fatima", text: "I think it was expanding into too many countries at once, rather than testing one or two markets first before scaling up further." },
    { speaker: "Diego", text: "That's a fair point. I noticed they also didn't adapt their product line much for local markets, which probably didn't help either." },
    { speaker: "Fatima", text: "Good catch, I hadn't focused on that as much. We should include both points in our analysis." },
    { speaker: "Diego", text: "Agreed. How should we structure our written response, chronologically or by theme?" },
    { speaker: "Fatima", text: "I think by theme would work better, maybe sections on market entry strategy, financial management, and organisational structure." },
    { speaker: "Diego", text: "That sounds like a solid structure. Should we each write one section, or collaborate on all of them together?" },
    { speaker: "Fatima", text: "Given the deadline, I think splitting sections would be more efficient. I can take market entry strategy since I've already read more about that specific area." },
    { speaker: "Diego", text: "I'll take financial management then, and we could split organisational structure between us." },
    { speaker: "Fatima", text: "Let's do that, I'll draft, you edit for that particular section since I'm slightly ahead on it already." },
    { speaker: "Diego", text: "Works for me. When's the actual deadline for this?" },
    { speaker: "Fatima", text: "It's due next Wednesday, so we have about a week." },
    { speaker: "Diego", text: "Good, that gives us time to review each other's sections properly before submitting. Should we meet again before then?" },
    { speaker: "Fatima", text: "Yes, let's meet again on Monday to check progress and combine everything." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t17s3q21", number: 21, prompt: "What company mistake does the case study focus on?", options: ["poor marketing", "expanding into too many countries too quickly", "hiring the wrong staff", "ignoring customer feedback"], correctAnswer: "expanding into too many countries too quickly" },
        { id: "t17s3q22", number: 22, prompt: "What additional issue does Diego point out?", options: ["high prices", "not adapting products for local markets", "poor advertising", "weak leadership"], correctAnswer: "not adapting products for local markets" },
        { id: "t17s3q23", number: 23, prompt: "How will they structure their response?", options: ["chronologically", "by theme", "alphabetically", "by country"], correctAnswer: "by theme" },
        { id: "t17s3q24", number: 24, prompt: "What section will Fatima take?", options: ["financial management", "market entry strategy", "organisational structure", "marketing"], correctAnswer: "market entry strategy" },
        { id: "t17s3q25", number: 25, prompt: "When is the deadline?", options: ["Monday", "Wednesday", "Friday", "the following Monday"], correctAnswer: "Wednesday" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t17s3q26", number: 26, prompt: "What section will Diego take?", acceptableAnswers: ["financial management"] },
        { id: "t17s3q27", number: 27, prompt: "Who will draft the organisational structure section?", acceptableAnswers: ["fatima"] },
        { id: "t17s3q28", number: 28, prompt: "Who will edit the organisational structure section?", acceptableAnswers: ["diego"] },
        { id: "t17s3q29", number: 29, prompt: "When will they meet again to check progress?", acceptableAnswers: ["monday"] },
        { id: "t17s3q30", number: 30, prompt: "What will they do at their next meeting?", acceptableAnswers: ["combine everything", "check progress and combine"] },
      ],
    },
  ],
};

const T17_S4 = {
  id: "lt17-s4",
  sectionNumber: 4,
  title: "The Sociology of Urbanisation",
  context: "A lecturer examines the causes and social effects of urbanisation.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture examines urbanisation, the ongoing global process by which an increasing proportion of the population comes to live in cities rather than rural areas." },
    { speaker: "Lecturer", text: "Urbanisation has accelerated dramatically over the past two centuries, driven initially by the Industrial Revolution, which created substantial new factory employment concentrated within growing urban centres." },
    { speaker: "Lecturer", text: "Sociologists identify several distinct interconnected factors driving continued urbanisation, commonly grouped into what are called push and pull factors." },
    { speaker: "Lecturer", text: "Push factors are conditions that encourage people to leave rural areas, such as limited agricultural employment opportunities, land scarcity, or lack of adequate rural infrastructure and services." },
    { speaker: "Lecturer", text: "Pull factors, conversely, are the specific attractions drawing people toward cities, including greater employment opportunities, higher potential wages, and generally better access to education, healthcare, and other essential services." },
    { speaker: "Lecturer", text: "Urbanisation's pace and specific character vary considerably across different world regions; many developed nations urbanised gradually over roughly a century or more, while some rapidly developing nations today are experiencing dramatically compressed urbanisation timescales, sometimes within just a few decades." },
    { speaker: "Lecturer", text: "This more rapid form of urbanisation frequently outpaces a city's existing infrastructure capacity, leading to significant, well-documented challenges including inadequate housing, informal settlements sometimes called slums, and considerable strain on public transport, water, and sanitation systems." },
    { speaker: "Lecturer", text: "Urban sociologists also study how urbanisation reshapes social relationships and community structure, noting that dense urban environments often, though not always, correlate with weaker traditional extended family and community ties compared to more traditional rural community structures." },
    { speaker: "Lecturer", text: "However, researchers caution against overly simplistic narratives regarding urban life; cities also frequently generate rich, entirely new forms of community and social connection, often organised around shared interests, workplaces, or specific chosen social identities rather than traditional inherited family or geographic ties." },
    { speaker: "Lecturer", text: "Understanding urbanisation's genuinely complex social dynamics remains critically important for effective urban planning policy, particularly as global projections suggest the overall proportion of the world's population living in cities will continue increasing substantially throughout the coming decades." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: Urbanisation",
      summaryTemplate: "Urbanisation accelerated dramatically following the Industrial (31)______, which created new factory employment in cities. Sociologists identify push and (32)______ factors driving urbanisation. Push factors include limited (33)______ employment opportunities and land scarcity in rural areas. Pull factors include greater employment opportunities and access to (34)______ and healthcare. Some rapidly developing nations today experience urbanisation within just a few (35)______, rather than over a century. Rapid urbanisation frequently outpaces infrastructure capacity, leading to informal settlements sometimes called (36)______. Dense urban environments often correlate with weaker traditional (37)______ and community ties. However, cities also generate new forms of (38)______, often organised around shared interests. This is important for effective urban (39)______ policy. Global projections suggest the proportion of the world's population living in cities will continue (40)______.",
      questions: [
        { id: "t17s4q31", number: 31, acceptableAnswers: ["revolution"] },
        { id: "t17s4q32", number: 32, acceptableAnswers: ["pull"] },
        { id: "t17s4q33", number: 33, acceptableAnswers: ["agricultural"] },
        { id: "t17s4q34", number: 34, acceptableAnswers: ["education"] },
        { id: "t17s4q35", number: 35, acceptableAnswers: ["decades"] },
        { id: "t17s4q36", number: 36, acceptableAnswers: ["slums"] },
        { id: "t17s4q37", number: 37, acceptableAnswers: ["family"] },
        { id: "t17s4q38", number: 38, acceptableAnswers: ["community"] },
        { id: "t17s4q39", number: 39, acceptableAnswers: ["planning"] },
        { id: "t17s4q40", number: 40, acceptableAnswers: ["increasing"] },
      ],
    },
  ],
};

const LISTENING_TEST_17 = { id: "ltest-17", number: 17, sections: [T17_S1, T17_S2, T17_S3, T17_S4] };

/* ============================================================
   DATA: LISTENING TEST 18
   ============================================================ */
const T18_S1 = {
  id: "lt18-s1",
  sectionNumber: 1,
  title: "Booking a Photography Session",
  context: "A woman phones a photographer to book a family photo session.",
  speakers: ["Photographer", "Caller"],
  turns: [
    { speaker: "Photographer", text: "Hello, Frame & Focus Photography, this is Lily." },
    { speaker: "Caller", text: "Hi, I'd like to book a family photo session, if possible." },
    { speaker: "Photographer", text: "Of course, how many people will be in the session?" },
    { speaker: "Caller", text: "There will be five of us, two adults and three children." },
    { speaker: "Photographer", text: "Great, for a group that size I'd recommend our standard outdoor session, which lasts forty-five minutes." },
    { speaker: "Caller", text: "That sounds good. How much does that cost?" },
    { speaker: "Photographer", text: "It's ninety-five pounds for the session, and that includes fifteen fully edited digital images." },
    { speaker: "Caller", text: "Is there an option for more photos if we want extra?" },
    { speaker: "Photographer", text: "Yes, additional edited images are four pounds each beyond the included fifteen." },
    { speaker: "Caller", text: "Good to know. Do you have a preferred location, or can we choose?" },
    { speaker: "Photographer", text: "You're welcome to suggest a location, though I also have a lovely park I regularly use if you'd like a recommendation." },
    { speaker: "Caller", text: "The park sounds lovely actually, let's go with your recommendation." },
    { speaker: "Photographer", text: "Great choice. When were you thinking for the session?" },
    { speaker: "Caller", text: "Some time next month, ideally a weekend morning for good light." },
    { speaker: "Photographer", text: "I have availability on the twelfth, at nine in the morning, if that works." },
    { speaker: "Caller", text: "That works perfectly." },
    { speaker: "Photographer", text: "Wonderful. Yes, a twenty pound deposit is required, which comes off your final balance." },
    { speaker: "Caller", text: "That's fine. Could I give you my details? It's Hannah Osborne, that's O-S-B-O-R-N-E." },
    { speaker: "Photographer", text: "Thank you, Hannah, and a contact number please?" },
    { speaker: "Caller", text: "It's oh seven nine four, one one, five eight three six." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "PHOTOGRAPHY SESSION BOOKING FORM",
      questions: [
        { id: "t18s1q1", number: 1, prompt: "Number of people in session:", acceptableAnswers: ["5", "five"] },
        { id: "t18s1q2", number: 2, prompt: "Session type:", acceptableAnswers: ["standard outdoor"] },
        { id: "t18s1q3", number: 3, prompt: "Session length:", acceptableAnswers: ["45 minutes", "forty-five minutes"] },
        { id: "t18s1q4", number: 4, prompt: "Session cost: £", acceptableAnswers: ["95", "ninety-five"] },
        { id: "t18s1q5", number: 5, prompt: "Number of edited images included:", acceptableAnswers: ["15", "fifteen"] },
        { id: "t18s1q6", number: 6, prompt: "Cost per additional image: £", acceptableAnswers: ["4", "four"] },
        { id: "t18s1q7", number: 7, prompt: "Location chosen:", acceptableAnswers: ["a park", "the park"] },
        { id: "t18s1q8", number: 8, prompt: "Session date: the", acceptableAnswers: ["12th", "twelfth", "12"] },
        { id: "t18s1q9", number: 9, prompt: "Deposit required: £", acceptableAnswers: ["20", "twenty"] },
        { id: "t18s1q10", number: 10, prompt: "Customer surname:", acceptableAnswers: ["osborne"] },
      ],
    },
  ],
};

const T18_S2 = {
  id: "lt18-s2",
  sectionNumber: 2,
  title: "A Guide to an Art Gallery",
  context: "A curator introduces visitors to the layout and current exhibitions of an art gallery.",
  speakers: ["Curator"],
  turns: [
    { speaker: "Curator", text: "Welcome to the Elmfield Art Gallery, I'll give you a quick overview of our current layout before you explore." },
    { speaker: "Curator", text: "The ground floor houses our permanent collection, primarily nineteenth and early twentieth century landscape paintings." },
    { speaker: "Curator", text: "On the first floor, we have our contemporary art wing, featuring rotating exhibitions from both local and international artists." },
    { speaker: "Curator", text: "The current first floor exhibition focuses on sculpture, and runs until the end of next month, so it's worth seeing soon if that particularly interests you." },
    { speaker: "Curator", text: "The second floor is home to our photography collection, along with a small print-making studio where visitors can occasionally observe artists actually at work." },
    { speaker: "Curator", text: "General admission to the permanent collection is free, but the current sculpture exhibition requires a separate ticket, at six pounds for adults." },
    { speaker: "Curator", text: "We offer free guided tours of the permanent collection every day at eleven and two, no booking required, just meet at the main entrance a few minutes early." },
    { speaker: "Curator", text: "The gallery shop, located near the entrance, sells prints, postcards, and art books, and members receive a ten percent discount on all shop purchases." },
    { speaker: "Curator", text: "Photography is permitted throughout the gallery for personal use, though flash and tripods are not allowed, since they can damage some of the more delicate older works." },
    { speaker: "Curator", text: "Finally, the gallery café on the ground floor serves light lunches until three, and I'd particularly recommend their seasonal soup." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which floor is each of the following on?",
      options: [
        { letter: "A", label: "Ground floor" },
        { letter: "B", label: "First floor" },
        { letter: "C", label: "Second floor" },
      ],
      questions: [
        { id: "t18s2q11", number: 11, prompt: "Permanent landscape painting collection", correctAnswer: "A" },
        { id: "t18s2q12", number: 12, prompt: "Current sculpture exhibition", correctAnswer: "B" },
        { id: "t18s2q13", number: 13, prompt: "Photography collection", correctAnswer: "C" },
        { id: "t18s2q14", number: 14, prompt: "Print-making studio", correctAnswer: "C" },
        { id: "t18s2q15", number: 15, prompt: "Café", correctAnswer: "A" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t18s2q16", number: 16, prompt: "What is the cost of the sculpture exhibition ticket?", options: ["£4", "£6", "£8", "£10"], correctAnswer: "£6" },
        { id: "t18s2q17", number: 17, prompt: "When are the free guided tours?", options: ["10 and 1", "11 and 2", "12 and 3", "1 and 4"], correctAnswer: "11 and 2" },
        { id: "t18s2q18", number: 18, prompt: "What discount do members receive in the shop?", options: ["5%", "10%", "15%", "20%"], correctAnswer: "10%" },
        { id: "t18s2q19", number: 19, prompt: "What is not allowed when taking photos in the gallery?", options: ["all photography", "flash and tripods", "phone cameras", "black and white photos"], correctAnswer: "flash and tripods" },
        { id: "t18s2q20", number: 20, prompt: "Until what time does the café serve light lunches?", options: ["2pm", "3pm", "4pm", "5pm"], correctAnswer: "3pm" },
      ],
    },
  ],
};

const T18_S3 = {
  id: "lt18-s3",
  sectionNumber: 3,
  title: "Planning a Science Fair Project",
  context: "Two students, Ruby and Sam, plan a science fair project on solar panel efficiency.",
  speakers: ["Ruby", "Sam"],
  turns: [
    { speaker: "Ruby", text: "Sam, we need to decide on our science fair project topic this week." },
    { speaker: "Sam", text: "I know, I was thinking something about renewable energy, maybe testing solar panel efficiency at different angles." },
    { speaker: "Ruby", text: "That's interesting, but I wonder if it's been done quite a lot already at previous fairs." },
    { speaker: "Sam", text: "True, maybe we could make it more original by testing efficiency under different weather conditions instead, not just angle." },
    { speaker: "Ruby", text: "I like that better, it feels more unique and still manageable for us to actually test ourselves." },
    { speaker: "Sam", text: "Good, let's go with that then. What equipment will we need?" },
    { speaker: "Ruby", text: "A small solar panel, a multimeter to measure output, and I guess some way of controlling or at least recording weather conditions." },
    { speaker: "Sam", text: "We could use a local weather app for tracking conditions, rather than buying our own equipment for that part." },
    { speaker: "Ruby", text: "Smart idea, that saves us some money. How many trials should we run to get reliable results?" },
    { speaker: "Sam", text: "I think at least ten different readings, spread across different times of day and different weather conditions." },
    { speaker: "Ruby", text: "Sounds reasonable. Should we also include a control condition, like a fully clear sunny day, for comparison?" },
    { speaker: "Sam", text: "Definitely, that gives us a proper baseline to compare everything else against." },
    { speaker: "Ruby", text: "Good thinking. Who's responsible for building the actual display board for the fair itself?" },
    { speaker: "Sam", text: "I can handle that, I'm quite good with design and layout." },
    { speaker: "Ruby", text: "Great, I'll focus on writing up our results and analysis then." },
    { speaker: "Sam", text: "When's the project actually due?" },
    { speaker: "Ruby", text: "The fair itself is in five weeks, so we should aim to finish data collection within the first two weeks to leave time for analysis and the display board." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t18s3q21", number: 21, prompt: "What will their project test?", options: ["solar panel angle", "solar panel efficiency under different weather conditions", "battery life", "wind turbine efficiency"], correctAnswer: "solar panel efficiency under different weather conditions" },
        { id: "t18s3q22", number: 22, prompt: "Why did they change their original idea?", options: ["it was too expensive", "it felt too commonly done already", "it was too difficult", "their teacher rejected it"], correctAnswer: "it felt too commonly done already" },
        { id: "t18s3q23", number: 23, prompt: "How will they track weather conditions?", options: ["buy their own equipment", "use a local weather app", "guess based on observation", "ask a meteorologist"], correctAnswer: "use a local weather app" },
        { id: "t18s3q24", number: 24, prompt: "How many readings do they plan to take?", options: ["five", "eight", "ten", "twenty"], correctAnswer: "ten" },
        { id: "t18s3q25", number: 25, prompt: "What condition will serve as their control/baseline?", options: ["a rainy day", "a fully clear sunny day", "a cloudy day", "nighttime"], correctAnswer: "a fully clear sunny day" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t18s3q26", number: 26, prompt: "What equipment will they use to measure solar panel output?", acceptableAnswers: ["a multimeter", "multimeter"] },
        { id: "t18s3q27", number: 27, prompt: "Who will build the display board?", acceptableAnswers: ["sam"] },
        { id: "t18s3q28", number: 28, prompt: "Who will write up the results and analysis?", acceptableAnswers: ["ruby"] },
        { id: "t18s3q29", number: 29, prompt: "How long until the science fair itself?", acceptableAnswers: ["five weeks"] },
        { id: "t18s3q30", number: 30, prompt: "Within how many weeks do they want data collection finished?", acceptableAnswers: ["two weeks"] },
      ],
    },
  ],
};

const T18_S4 = {
  id: "lt18-s4",
  sectionNumber: 4,
  title: "The History of the Wristwatch",
  context: "A lecturer traces the history of the wristwatch from pocket watches to quartz technology.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture traces the history of the wristwatch, a genuinely everyday object with a surprisingly interesting and relatively recent history." },
    { speaker: "Lecturer", text: "Before wristwatches became common, pocket watches were the dominant portable timekeeping device for several centuries, typically carried in a waistcoat pocket and attached by a chain." },
    { speaker: "Lecturer", text: "Early wristwatches, when they first appeared in the nineteenth century, were considered primarily women's jewellery items, viewed by many men at the time as impractical and even somewhat effeminate for everyday male use." },
    { speaker: "Lecturer", text: "This particular perception began to shift significantly around the time of the First World War, when military officers found that checking a pocket watch during active combat was genuinely impractical and dangerously slow, prompting many to strap modified pocket watches directly onto their wrists instead." },
    { speaker: "Lecturer", text: "These early makeshift military wristwatches, sometimes called trench watches, often featured protective metal grilles over the glass face to help prevent damage during combat conditions." },
    { speaker: "Lecturer", text: "Following the war, returning soldiers, having become genuinely accustomed to their practical wrist-worn watches, helped popularise wristwatches considerably more broadly among the general male civilian population as well." },
    { speaker: "Lecturer", text: "The nineteen twenties and thirties saw considerable further technical refinement, including the development of the first genuinely reliable waterproof watch cases and improved automatic, or self-winding, watch mechanisms that didn't require daily manual winding by the wearer." },
    { speaker: "Lecturer", text: "The introduction of quartz watch technology in the late nineteen sixties represented perhaps the most disruptive subsequent innovation, using a vibrating quartz crystal to keep time considerably more accurately, and considerably more cheaply, than traditional mechanical movements had ever achieved." },
    { speaker: "Lecturer", text: "This quartz technology, and the resulting flood of cheap, highly accurate watches it enabled, considerably disrupted traditional Swiss mechanical watchmaking, an event sometimes referred to within the industry as the quartz crisis." },
    { speaker: "Lecturer", text: "Today, mechanical watches persist primarily as luxury status items and collectible objects, while quartz and, increasingly, smartwatches dominate the broader everyday practical timekeeping market for most ordinary consumers." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: The History of the Wristwatch",
      summaryTemplate: "Before wristwatches, (31)______ watches were the dominant portable timekeeping device, typically carried in a waistcoat pocket. Early wristwatches were considered primarily (32)______ jewellery items. This perception shifted around the time of the First World (33)______, when checking a pocket watch during combat proved impractical. Military wristwatches from this period were sometimes called (34)______ watches and had protective metal grilles. Returning soldiers helped (35)______ wristwatches among the general male population. The 1920s and 1930s saw the development of waterproof cases and (36)______ winding mechanisms. Quartz watch technology was introduced in the late (37)______. Quartz watches used a vibrating quartz (38)______ to keep time more accurately and cheaply. This disruption to Swiss mechanical watchmaking became known as the quartz (39)______. Today, mechanical watches persist mainly as luxury (40)______ items.",
      questions: [
        { id: "t18s4q31", number: 31, acceptableAnswers: ["pocket"] },
        { id: "t18s4q32", number: 32, acceptableAnswers: ["women's", "womens"] },
        { id: "t18s4q33", number: 33, acceptableAnswers: ["war"] },
        { id: "t18s4q34", number: 34, acceptableAnswers: ["trench"] },
        { id: "t18s4q35", number: 35, acceptableAnswers: ["popularise", "popularize"] },
        { id: "t18s4q36", number: 36, acceptableAnswers: ["automatic", "self-winding"] },
        { id: "t18s4q37", number: 37, acceptableAnswers: ["1960s", "sixties"] },
        { id: "t18s4q38", number: 38, acceptableAnswers: ["crystal"] },
        { id: "t18s4q39", number: 39, acceptableAnswers: ["crisis"] },
        { id: "t18s4q40", number: 40, acceptableAnswers: ["status"] },
      ],
    },
  ],
};

const LISTENING_TEST_18 = { id: "ltest-18", number: 18, sections: [T18_S1, T18_S2, T18_S3, T18_S4] };

/* ============================================================
   DATA: LISTENING TEST 19
   ============================================================ */
const T19_S1 = {
  id: "lt19-s1",
  sectionNumber: 1,
  title: "Enquiring About House Painting Services",
  context: "A woman phones a decorating company to get a quote for painting her living room.",
  speakers: ["Decorator", "Caller"],
  turns: [
    { speaker: "Decorator", text: "Good afternoon, ColourCraft Decorators, this is Simon." },
    { speaker: "Caller", text: "Hi, I'd like a quote for having my living room painted." },
    { speaker: "Decorator", text: "Sure, roughly how large is the room?" },
    { speaker: "Caller", text: "It's a fairly average size, about four metres by five metres." },
    { speaker: "Decorator", text: "Okay, and are we just doing the walls, or ceiling as well?" },
    { speaker: "Caller", text: "Walls and ceiling both, please." },
    { speaker: "Decorator", text: "For a room that size with walls and ceiling, we'd estimate around two hundred and eighty pounds, including paint and labour." },
    { speaker: "Caller", text: "Does that include the paint colour of our choice, or is it a set colour?" },
    { speaker: "Decorator", text: "Any standard colour is included, though a specialist finish, like a textured or metallic paint, would cost an extra sixty pounds." },
    { speaker: "Caller", text: "Standard colour is fine for us. How long would the job take?" },
    { speaker: "Decorator", text: "For a room that size, typically one full day, including drying time between coats." },
    { speaker: "Caller", text: "That's quick. Do we need to move furniture ourselves, or is that included?" },
    { speaker: "Decorator", text: "We can move and cover furniture as part of the service, at no extra charge, though we do ask that any particularly fragile or valuable items be moved out beforehand." },
    { speaker: "Caller", text: "That's helpful, thank you. Is there a deposit required?" },
    { speaker: "Decorator", text: "Yes, a fifty pound deposit to secure the booking date, deducted from the final invoice." },
    { speaker: "Caller", text: "That's fine. Could I book that for next Thursday?" },
    { speaker: "Decorator", text: "Let me check... yes, Thursday works. Could I take your name?" },
    { speaker: "Caller", text: "It's Denise Harmon, that's H-A-R-M-O-N." },
    { speaker: "Decorator", text: "Thank you, Denise. And a contact number please?" },
    { speaker: "Caller", text: "It's oh seven six six, two two, nine four one three." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "DECORATING QUOTE FORM",
      questions: [
        { id: "t19s1q1", number: 1, prompt: "Room to be painted:", acceptableAnswers: ["living room"] },
        { id: "t19s1q2", number: 2, prompt: "Areas to be painted:", acceptableAnswers: ["walls and ceiling"] },
        { id: "t19s1q3", number: 3, prompt: "Estimated cost: £", acceptableAnswers: ["280", "two hundred and eighty"] },
        { id: "t19s1q4", number: 4, prompt: "Extra cost for specialist finish: £", acceptableAnswers: ["60", "sixty"] },
        { id: "t19s1q5", number: 5, prompt: "Estimated job duration:", acceptableAnswers: ["1 day", "one day"] },
        { id: "t19s1q6", number: 6, prompt: "What is moved and covered at no extra charge:", acceptableAnswers: ["furniture"] },
        { id: "t19s1q7", number: 7, prompt: "Deposit required: £", acceptableAnswers: ["50", "fifty"] },
        { id: "t19s1q8", number: 8, prompt: "Booking day:", acceptableAnswers: ["thursday"] },
        { id: "t19s1q9", number: 9, prompt: "Customer surname:", acceptableAnswers: ["harmon"] },
        { id: "t19s1q10", number: 10, prompt: "Contact number:", acceptableAnswers: ["0766229413", "07662 29413", "0766 22 9413"] },
      ],
    },
  ],
};

const T19_S2 = {
  id: "lt19-s2",
  sectionNumber: 2,
  title: "Introduction to a New Bookshop Café",
  context: "A staff member introduces customers to a newly opened bookshop café.",
  speakers: ["Staff"],
  turns: [
    { speaker: "Staff", text: "Welcome to Chapter & Cup, our new bookshop café, thanks for coming to our opening week event." },
    { speaker: "Staff", text: "We're laid out across two floors. The ground floor houses our main book collection, organised by genre, along with the till and information desk." },
    { speaker: "Staff", text: "Upstairs on the first floor is our café seating area, where you're welcome to bring any book from downstairs to read while you enjoy a drink." },
    { speaker: "Staff", text: "We also have a small children's corner on the ground floor, with a reading rug and low shelves specifically for younger readers." },
    { speaker: "Staff", text: "Our café menu includes coffee, tea, and a small selection of cakes and pastries, all sourced from a local bakery just down the road." },
    { speaker: "Staff", text: "If you'd like to purchase a book you've been reading upstairs, simply bring it down to the till, there's no need to return it to its original shelf first." },
    { speaker: "Staff", text: "We run a book club on the first Wednesday evening of every month, open to all, and the featured book is announced roughly three weeks in advance on our noticeboard." },
    { speaker: "Staff", text: "For members of our loyalty scheme, every tenth coffee is free, and you also receive early access to author events before they're announced publicly." },
    { speaker: "Staff", text: "Speaking of author events, we're hosting a local author's book launch here in two weeks, which is free to attend but seating is limited, so booking is recommended." },
    { speaker: "Staff", text: "Finally, wifi is free throughout the shop, and there's no minimum purchase required to sit and read, we genuinely welcome browsers." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which floor is each of the following on?",
      options: [
        { letter: "A", label: "Ground floor" },
        { letter: "B", label: "First floor" },
      ],
      questions: [
        { id: "t19s2q11", number: 11, prompt: "Main book collection", correctAnswer: "A" },
        { id: "t19s2q12", number: 12, prompt: "Café seating area", correctAnswer: "B" },
        { id: "t19s2q13", number: 13, prompt: "Children's corner", correctAnswer: "A" },
        { id: "t19s2q14", number: 14, prompt: "Till and information desk", correctAnswer: "A" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t19s2q15", number: 15, prompt: "Where are the café's cakes and pastries from?", options: ["made in-house", "a local bakery", "a national chain", "imported"], correctAnswer: "a local bakery" },
        { id: "t19s2q16", number: 16, prompt: "When is the book club held?", options: ["first Monday of the month", "first Wednesday evening of the month", "last Friday of the month", "every week"], correctAnswer: "first Wednesday evening of the month" },
        { id: "t19s2q17", number: 17, prompt: "How far in advance is the book club book announced?", options: ["1 week", "2 weeks", "3 weeks", "1 month"], correctAnswer: "3 weeks" },
        { id: "t19s2q18", number: 18, prompt: "What loyalty scheme benefit is mentioned?", options: ["free books", "every tenth coffee free", "10% off everything", "free wifi only for members"], correctAnswer: "every tenth coffee free" },
        { id: "t19s2q19", number: 19, prompt: "How soon is the author's book launch?", options: ["this week", "two weeks", "one month", "not yet scheduled"], correctAnswer: "two weeks" },
        { id: "t19s2q20", number: 20, prompt: "What is required to sit and read in the café?", options: ["a minimum purchase", "a membership", "nothing, browsers welcome", "advance booking"], correctAnswer: "nothing, browsers welcome" },
      ],
    },
  ],
};

const T19_S3 = {
  id: "lt19-s3",
  sectionNumber: 3,
  title: "Discussing a Sociology Survey Design",
  context: "Two students, Grace and Tomas, discuss designing a survey for a sociology assignment.",
  speakers: ["Grace", "Tomas"],
  turns: [
    { speaker: "Grace", text: "Tomas, we need to finalise our survey questions for the sociology project this week." },
    { speaker: "Tomas", text: "Right, I think we agreed our topic is attitudes toward flexible working arrangements." },
    { speaker: "Grace", text: "Yes, and I think we should include a mix of closed and open-ended questions." },
    { speaker: "Tomas", text: "Agreed, closed questions will be easier to analyse statistically, but open questions might capture more nuanced views." },
    { speaker: "Grace", text: "Exactly. How many questions should we aim for in total? I don't want it so long that people abandon it halfway through." },
    { speaker: "Tomas", text: "Maybe around twelve questions, that should keep completion time under ten minutes." },
    { speaker: "Grace", text: "That sounds reasonable. Should we include demographic questions at the start or the end?" },
    { speaker: "Tomas", text: "I'd put them at the end, starting with demographics can sometimes feel a bit off-putting to respondents before they've even engaged with the actual topic." },
    { speaker: "Grace", text: "Good point, I'll restructure it that way. How are we planning to distribute the survey?" },
    { speaker: "Tomas", text: "I was thinking an online survey link, shared through student social media groups and maybe a few relevant online forums." },
    { speaker: "Grace", text: "That should give us a reasonably broad sample. How many responses should we aim for?" },
    { speaker: "Tomas", text: "I think at least fifty would give us something meaningful to analyse statistically." },
    { speaker: "Grace", text: "Agreed. Should we pilot test it with a small group first, before sending it out more widely?" },
    { speaker: "Tomas", text: "Definitely, that's actually a good idea, it'll help us catch any confusing questions early." },
    { speaker: "Grace", text: "I'll ask a few coursemates to pilot it for us this weekend." },
    { speaker: "Tomas", text: "Great, and I'll finalise the actual online survey platform we'll use." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t19s3q21", number: 21, prompt: "What is their survey topic?", options: ["remote learning", "attitudes toward flexible working", "social media use", "student wellbeing"], correctAnswer: "attitudes toward flexible working" },
        { id: "t19s3q22", number: 22, prompt: "How many questions do they plan to include?", options: ["eight", "ten", "twelve", "fifteen"], correctAnswer: "twelve" },
        { id: "t19s3q23", number: 23, prompt: "Where will demographic questions be placed?", options: ["at the start", "in the middle", "at the end", "not included"], correctAnswer: "at the end" },
        { id: "t19s3q24", number: 24, prompt: "How will they distribute the survey?", options: ["paper surveys", "an online survey link", "phone interviews", "in-person interviews"], correctAnswer: "an online survey link" },
        { id: "t19s3q25", number: 25, prompt: "How many responses are they aiming for?", options: ["at least 20", "at least 30", "at least 50", "at least 100"], correctAnswer: "at least 50" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t19s3q26", number: 26, prompt: "What two types of questions will the survey mix?", acceptableAnswers: ["closed and open-ended", "closed and open"] },
        { id: "t19s3q27", number: 27, prompt: "What will they do before sending the survey out widely?", acceptableAnswers: ["pilot test it", "a pilot test"] },
        { id: "t19s3q28", number: 28, prompt: "Who will Grace ask to pilot test the survey?", acceptableAnswers: ["coursemates", "a few coursemates"] },
        { id: "t19s3q29", number: 29, prompt: "What will Tomas finalise?", acceptableAnswers: ["the survey platform", "online survey platform"] },
        { id: "t19s3q30", number: 30, prompt: "Where will they share the survey link, besides forums?", acceptableAnswers: ["student social media groups", "social media groups"] },
      ],
    },
  ],
};

const T19_S4 = {
  id: "lt19-s4",
  sectionNumber: 4,
  title: "The Biology of the Human Microbiome",
  context: "A lecturer introduces the human microbiome and its role in health.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture introduces the human microbiome, the vast community of microorganisms living in and on the human body." },
    { speaker: "Lecturer", text: "The human microbiome consists of trillions of bacteria, along with smaller numbers of viruses, fungi, and other microorganisms, collectively outnumbering human cells in the body by some estimates." },
    { speaker: "Lecturer", text: "While microorganisms live throughout the body, the largest and most extensively studied community resides in the gut, particularly the large intestine, where conditions are especially favourable for microbial growth." },
    { speaker: "Lecturer", text: "The gut microbiome plays several genuinely essential roles, including helping to digest certain fibres and complex carbohydrates that human digestive enzymes alone cannot break down." },
    { speaker: "Lecturer", text: "Gut bacteria also produce certain essential vitamins, including vitamin K and several B vitamins, and help train and regulate the developing immune system, particularly during early childhood." },
    { speaker: "Lecturer", text: "Research over the past two decades has increasingly linked microbiome composition to a surprisingly wide range of health outcomes, extending well beyond digestion alone, including possible links to obesity, allergies, and even certain aspects of mental health." },
    { speaker: "Lecturer", text: "This gut-brain connection, sometimes called the gut-brain axis, involves complex bidirectional communication between gut bacteria and the brain, partly via the vagus nerve and partly through various chemical signalling molecules gut bacteria produce." },
    { speaker: "Lecturer", text: "Several factors influence an individual's specific microbiome composition, including diet, mode of birth delivery, early antibiotic exposure, and, to some extent, genetics, though diet appears to be one of the most significant and modifiable influencing factors." },
    { speaker: "Lecturer", text: "Diets high in fibre and diverse plant foods are generally associated with greater microbial diversity, which researchers generally consider a marker of better overall gut health, whereas highly processed diets tend to correspondingly reduce this diversity over time." },
    { speaker: "Lecturer", text: "Given the microbiome's evidently far-reaching health implications, researchers are increasingly investigating targeted interventions such as probiotics and dietary changes as potential tools for supporting and improving overall human health." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: The Human Microbiome",
      summaryTemplate: "The human microbiome consists of trillions of (31)______, along with smaller numbers of viruses and fungi. The largest microbial community resides in the (32)______, particularly the large intestine. Gut bacteria help digest certain (33)______ and complex carbohydrates that human enzymes cannot break down alone. Gut bacteria also produce essential (34)______, including vitamin K and B vitamins. Research has linked microbiome composition to outcomes including obesity, allergies, and (35)______ health. The connection between gut bacteria and the brain is called the gut-brain (36)______. This involves communication partly via the (37)______ nerve. Factors influencing microbiome composition include diet, birth delivery, and early (38)______ exposure. Diets high in (39)______ are associated with greater microbial diversity. Researchers are investigating (40)______ and dietary changes as tools for improving health.",
      questions: [
        { id: "t19s4q31", number: 31, acceptableAnswers: ["bacteria"] },
        { id: "t19s4q32", number: 32, acceptableAnswers: ["gut"] },
        { id: "t19s4q33", number: 33, acceptableAnswers: ["fibres", "fiber", "fibers"] },
        { id: "t19s4q34", number: 34, acceptableAnswers: ["vitamins"] },
        { id: "t19s4q35", number: 35, acceptableAnswers: ["mental"] },
        { id: "t19s4q36", number: 36, acceptableAnswers: ["axis"] },
        { id: "t19s4q37", number: 37, acceptableAnswers: ["vagus"] },
        { id: "t19s4q38", number: 38, acceptableAnswers: ["antibiotic"] },
        { id: "t19s4q39", number: 39, acceptableAnswers: ["fibre", "fiber"] },
        { id: "t19s4q40", number: 40, acceptableAnswers: ["probiotics"] },
      ],
    },
  ],
};

const LISTENING_TEST_19 = { id: "ltest-19", number: 19, sections: [T19_S1, T19_S2, T19_S3, T19_S4] };

/* ============================================================
   DATA: LISTENING TEST 20
   ============================================================ */
const T20_S1 = {
  id: "lt20-s1",
  sectionNumber: 1,
  title: "Booking a Hotel Spa Day",
  context: "A woman phones a hotel spa to book a birthday spa day for herself.",
  speakers: ["Receptionist", "Caller"],
  turns: [
    { speaker: "Receptionist", text: "Good morning, Willowbrook Spa Hotel, this is Chloe." },
    { speaker: "Caller", text: "Hi, I'd like to book a spa day for myself, as a birthday treat." },
    { speaker: "Receptionist", text: "Lovely, we have a few packages. Our classic package is seventy-five pounds and includes pool and sauna access plus one treatment." },
    { speaker: "Caller", text: "What treatments are included in that?" },
    { speaker: "Receptionist", text: "You can choose between a thirty minute massage or a facial." },
    { speaker: "Caller", text: "I'll go with the massage. Is lunch included?" },
    { speaker: "Receptionist", text: "Not in the classic package, but our deluxe package at one hundred and ten pounds includes a two-course lunch as well as two treatments instead of one." },
    { speaker: "Caller", text: "Actually, the deluxe sounds worth it for a birthday. Let's go with that." },
    { speaker: "Receptionist", text: "Great choice. For the second treatment, would you like another massage, or something different, like a facial or manicure?" },
    { speaker: "Caller", text: "I'll try a facial for the second one." },
    { speaker: "Receptionist", text: "Perfect. What day were you thinking?" },
    { speaker: "Caller", text: "The seventeenth, if there's availability." },
    { speaker: "Receptionist", text: "Let me check. Yes, we have a slot. Would morning or afternoon suit you better?" },
    { speaker: "Caller", text: "Afternoon would be better for me, around one o'clock if possible." },
    { speaker: "Receptionist", text: "We can do one thirty, would that work?" },
    { speaker: "Caller", text: "That's fine." },
    { speaker: "Receptionist", text: "Great, I'll book that in. Could I take your name? It's Bianca Torres, that's T-O-R-R-E-S." },
    { speaker: "Receptionist", text: "Thank you, Bianca. And a contact number please?" },
    { speaker: "Caller", text: "It's oh seven eight one, five five, three seven zero six." },
    { speaker: "Receptionist", text: "Perfect, and finally, there's a twenty-five pound deposit required, deducted from your final bill on the day." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "SPA DAY BOOKING FORM",
      questions: [
        { id: "t20s1q1", number: 1, prompt: "Package chosen:", acceptableAnswers: ["deluxe"] },
        { id: "t20s1q2", number: 2, prompt: "Package cost: £", acceptableAnswers: ["110", "one hundred and ten"] },
        { id: "t20s1q3", number: 3, prompt: "First treatment chosen:", acceptableAnswers: ["massage"] },
        { id: "t20s1q4", number: 4, prompt: "Second treatment chosen:", acceptableAnswers: ["facial"] },
        { id: "t20s1q5", number: 5, prompt: "Deluxe package also includes:", acceptableAnswers: ["lunch", "a two-course lunch"] },
        { id: "t20s1q6", number: 6, prompt: "Spa day date: the", acceptableAnswers: ["17th", "seventeenth", "17"] },
        { id: "t20s1q7", number: 7, prompt: "Time of day preferred:", acceptableAnswers: ["afternoon"] },
        { id: "t20s1q8", number: 8, prompt: "Confirmed appointment time:", acceptableAnswers: ["1:30pm", "half one"] },
        { id: "t20s1q9", number: 9, prompt: "Customer surname:", acceptableAnswers: ["torres"] },
        { id: "t20s1q10", number: 10, prompt: "Deposit required: £", acceptableAnswers: ["25", "twenty-five"] },
      ],
    },
  ],
};

const T20_S2 = {
  id: "lt20-s2",
  sectionNumber: 2,
  title: "A Talk About a Food Festival",
  context: "An organiser gives visitors information about a food festival's stalls and logistics.",
  speakers: ["Organiser"],
  turns: [
    { speaker: "Organiser", text: "Good morning everyone, thank you for coming to hear about this year's Riverside Food Festival." },
    { speaker: "Organiser", text: "The festival will run across three days this year, Friday to Sunday, in the main park by the river." },
    { speaker: "Organiser", text: "We'll have over sixty food stalls this year, up from around forty-five last year, representing cuisines from all over the world." },
    { speaker: "Organiser", text: "There will also be a dedicated cookery demonstration stage, with sessions running every hour from eleven until four each day." },
    { speaker: "Organiser", text: "This year's festival also introduces a craft beer and cider tent, located toward the northern end of the site, for visitors aged eighteen and over." },
    { speaker: "Organiser", text: "Entry to the festival grounds is free, though individual food items are, of course, purchased separately from each stall." },
    { speaker: "Organiser", text: "We are introducing a token system this year, where visitors buy tokens at entry points, then use those tokens at stalls instead of cash, to speed up transactions." },
    { speaker: "Organiser", text: "Tokens are one pound each, and any unused tokens can be refunded at the exit if you don't use them all." },
    { speaker: "Organiser", text: "Parking near the park is limited, so we strongly encourage visitors to use public transport, and we've arranged a free shuttle bus from the train station every fifteen minutes." },
    { speaker: "Organiser", text: "Finally, dogs are welcome throughout the festival grounds, except within the immediate food preparation areas, for hygiene reasons." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t20s2q11", number: 11, prompt: "How many days does the festival run for?", options: ["1", "2", "3", "4"], correctAnswer: "3" },
        { id: "t20s2q12", number: 12, prompt: "How many food stalls will there be this year?", options: ["40", "45", "55", "over 60"], correctAnswer: "over 60" },
        { id: "t20s2q13", number: 13, prompt: "What is new this year?", options: ["a cooking competition", "a craft beer and cider tent", "live music", "a children's area"], correctAnswer: "a craft beer and cider tent" },
        { id: "t20s2q14", number: 14, prompt: "Is entry to the festival free?", options: ["yes", "no, £5", "no, £10", "free for children only"], correctAnswer: "yes" },
        { id: "t20s2q15", number: 15, prompt: "How much is each token?", options: ["50p", "£1", "£2", "£5"], correctAnswer: "£1" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t20s2q16", number: 16, prompt: "Cookery demonstrations run every", acceptableAnswers: ["hour"] },
        { id: "t20s2q17", number: 17, prompt: "Age requirement for the beer and cider tent:", acceptableAnswers: ["18", "eighteen"] },
        { id: "t20s2q18", number: 18, prompt: "Unused tokens can be", acceptableAnswers: ["refunded"] },
        { id: "t20s2q19", number: 19, prompt: "Free shuttle bus runs every", acceptableAnswers: ["15 minutes", "fifteen minutes"] },
        { id: "t20s2q20", number: 20, prompt: "Dogs are not allowed in food", acceptableAnswers: ["preparation areas", "preparation"] },
      ],
    },
  ],
};

const T20_S3 = {
  id: "lt20-s3",
  sectionNumber: 3,
  title: "Planning a Study Group Schedule",
  context: "Two students, Layla and Connor, set up a regular study group schedule.",
  speakers: ["Layla", "Connor"],
  turns: [
    { speaker: "Layla", text: "Connor, we should set up a proper study group schedule before exams start getting closer." },
    { speaker: "Connor", text: "Agreed, how many people do you think we should include?" },
    { speaker: "Layla", text: "I was thinking around five or six, enough for a good discussion but not so many it gets chaotic." },
    { speaker: "Connor", text: "That sounds right. Should we meet in person, or would online sessions work better for people's schedules?" },
    { speaker: "Layla", text: "Maybe a mix, in person when we can, with an online option for anyone who can't make it physically." },
    { speaker: "Connor", text: "Good idea, that's more flexible for everyone. How often should we meet?" },
    { speaker: "Layla", text: "I think twice a week would be a good balance, enough regular contact without it feeling overwhelming." },
    { speaker: "Connor", text: "Agreed. Which days work best generally, do you think?" },
    { speaker: "Layla", text: "Maybe Tuesday and Thursday evenings, since most people don't seem to have classes then." },
    { speaker: "Connor", text: "That works for me. Should each session focus on a specific subject, or cover everything together?" },
    { speaker: "Layla", text: "I think focusing on one subject per session makes more sense, otherwise we'll end up rushing through material without covering anything properly." },
    { speaker: "Connor", text: "Agreed, we could rotate subjects week to week depending on what everyone needs most help with." },
    { speaker: "Layla", text: "Good plan. Where should we meet for the in-person sessions?" },
    { speaker: "Connor", text: "The library study rooms are usually available, I can check on booking one regularly." },
    { speaker: "Layla", text: "Perfect, I'll message the others to confirm they're happy with Tuesday and Thursday." },
    { speaker: "Connor", text: "Great, and I'll set up a shared document so everyone can add topics they want covered." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t20s3q21", number: 21, prompt: "How many people will the study group include?", options: ["3-4", "5-6", "7-8", "10+"], correctAnswer: "5-6" },
        { id: "t20s3q22", number: 22, prompt: "What format will sessions take?", options: ["only in person", "only online", "a mix of in person and online", "undecided"], correctAnswer: "a mix of in person and online" },
        { id: "t20s3q23", number: 23, prompt: "How often will they meet?", options: ["once a week", "twice a week", "three times a week", "daily"], correctAnswer: "twice a week" },
        { id: "t20s3q24", number: 24, prompt: "What days did they agree on?", options: ["Monday and Wednesday", "Tuesday and Thursday", "Wednesday and Friday", "weekends"], correctAnswer: "Tuesday and Thursday" },
        { id: "t20s3q25", number: 25, prompt: "How will subjects be organised?", options: ["all subjects every session", "one subject per session, rotating", "random each time", "only exam subjects"], correctAnswer: "one subject per session, rotating" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t20s3q26", number: 26, prompt: "Where will in-person sessions likely be held?", acceptableAnswers: ["the library", "library study rooms"] },
        { id: "t20s3q27", number: 27, prompt: "Who will check on booking a room?", acceptableAnswers: ["connor"] },
        { id: "t20s3q28", number: 28, prompt: "Who will message the others to confirm days?", acceptableAnswers: ["layla"] },
        { id: "t20s3q29", number: 29, prompt: "What will Connor set up for topic suggestions?", acceptableAnswers: ["a shared document"] },
        { id: "t20s3q30", number: 30, prompt: "What time of day will sessions be held?", acceptableAnswers: ["evenings"] },
      ],
    },
  ],
};

const T20_S4 = {
  id: "lt20-s4",
  sectionNumber: 4,
  title: "The Physics of Flight",
  context: "A lecturer explains the forces and principles that allow aircraft to fly.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture examines the physics of flight, explaining how aircraft manage to overcome gravity and stay airborne." },
    { speaker: "Lecturer", text: "Four fundamental forces act on any aircraft in flight: lift, weight, thrust, and drag, and understanding how these forces interact and balance is genuinely essential to understanding flight itself." },
    { speaker: "Lecturer", text: "Weight is simply the force of gravity pulling the aircraft downward, determined by its total mass, while thrust is the forward force generated by the aircraft's engines or propellers." },
    { speaker: "Lecturer", text: "Drag is the resistance force acting opposite to the aircraft's direction of motion, caused by air resistance against the aircraft's body as it moves forward through the atmosphere." },
    { speaker: "Lecturer", text: "Lift, the crucial upward force that counters weight and keeps an aircraft airborne, is generated primarily by the specific shape of the wing, known as an aerofoil." },
    { speaker: "Lecturer", text: "A wing's aerofoil shape is typically curved more on top than underneath, meaning air travelling over the top surface must travel a somewhat greater relative distance than air passing beneath." },
    { speaker: "Lecturer", text: "While Bernoulli's principle, describing how faster-moving air exerts comparatively lower pressure, was historically the primary explanation offered for lift generation, contemporary physicists now emphasise that lift is more completely and accurately explained by Newton's third law, involving the wing actively deflecting air downward, which by reaction pushes the wing upward in response." },
    { speaker: "Lecturer", text: "In reality, both these physical principles are involved and mutually consistent, though the relative emphasis and precise technical explanation preferred has evolved somewhat within physics education over recent decades." },
    { speaker: "Lecturer", text: "The angle of attack, the specific angle between the wing and the oncoming airflow, significantly affects the amount of lift generated at a given speed, with a greater angle generally producing more lift, up to a critical point." },
    { speaker: "Lecturer", text: "Beyond this critical angle, airflow over the wing separates and becomes seriously disrupted, a dangerous condition known as a stall, in which lift decreases dramatically and rapidly rather than continuing to increase. Modern aircraft design incorporates features such as wing flaps, slats, and automated warning systems to help manage and prevent stalls." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: The Physics of Flight",
      summaryTemplate: "Four fundamental forces act on an aircraft: lift, weight, thrust, and (31)______. Weight is the force of (32)______ pulling the aircraft downward. Thrust is generated by the aircraft's (33)______ or propellers. Lift is generated primarily by the wing's shape, known as an (34)______. Bernoulli's principle was historically the main explanation for lift, but contemporary physicists now emphasise Newton's third (35)______ instead. This involves the wing deflecting air (36)______, which pushes the wing upward. The angle between the wing and airflow is called the angle of (37)______. Beyond a critical angle, airflow separates in a dangerous condition known as a (38)______. During this condition, lift decreases (39)______ rather than continuing to increase. Modern aircraft use features such as wing flaps and (40)______ to help prevent this condition.",
      questions: [
        { id: "t20s4q31", number: 31, acceptableAnswers: ["drag"] },
        { id: "t20s4q32", number: 32, acceptableAnswers: ["gravity"] },
        { id: "t20s4q33", number: 33, acceptableAnswers: ["engines"] },
        { id: "t20s4q34", number: 34, acceptableAnswers: ["aerofoil"] },
        { id: "t20s4q35", number: 35, acceptableAnswers: ["law"] },
        { id: "t20s4q36", number: 36, acceptableAnswers: ["downward"] },
        { id: "t20s4q37", number: 37, acceptableAnswers: ["attack"] },
        { id: "t20s4q38", number: 38, acceptableAnswers: ["stall"] },
        { id: "t20s4q39", number: 39, acceptableAnswers: ["dramatically", "rapidly"] },
        { id: "t20s4q40", number: 40, acceptableAnswers: ["slats"] },
      ],
    },
  ],
};

const LISTENING_TEST_20 = { id: "ltest-20", number: 20, sections: [T20_S1, T20_S2, T20_S3, T20_S4] };

/* ============================================================
   DATA: LISTENING TEST 21
   ============================================================ */
const T21_S1 = {
  id: "lt21-s1",
  sectionNumber: 1,
  title: "Enquiring About Tutoring Services",
  context: "A mother phones a tutoring company to arrange maths tutoring for her daughter.",
  speakers: ["Coordinator", "Caller"],
  turns: [
    { speaker: "Coordinator", text: "Good afternoon, BrightPath Tutoring, this is Freya." },
    { speaker: "Caller", text: "Hi, I'm looking for a maths tutor for my daughter, she's in her final year of secondary school." },
    { speaker: "Coordinator", text: "Sure, is there a specific area of maths she's struggling with, or is it more general support?" },
    { speaker: "Caller", text: "Mainly algebra and statistics, ahead of her final exams." },
    { speaker: "Coordinator", text: "Understood. We have tutors specialising in exam preparation for that age group. Sessions are usually one hour, either in person or online." },
    { speaker: "Caller", text: "Online would probably work best for us, given scheduling." },
    { speaker: "Coordinator", text: "No problem. Online sessions are thirty-two pounds an hour." },
    { speaker: "Caller", text: "And how often would you recommend sessions?" },
    { speaker: "Coordinator", text: "For most students preparing for final exams, we typically recommend once a week, though twice weekly is available if more support is needed." },
    { speaker: "Caller", text: "Let's start with once a week and see how it goes." },
    { speaker: "Coordinator", text: "Sounds sensible. Would you prefer a specific tutor, or are you happy for us to match one based on availability and specialism?" },
    { speaker: "Caller", text: "I'm happy for you to match one, whatever works best." },
    { speaker: "Coordinator", text: "Great, I'll match her with someone experienced in exam preparation. There's a one-off twenty pound registration fee, which covers an initial assessment session to identify specific areas to focus on." },
    { speaker: "Caller", text: "That's fine. When could sessions start?" },
    { speaker: "Coordinator", text: "We could likely start within the next week, once the registration and assessment are complete." },
    { speaker: "Caller", text: "Perfect. Could I give you my details? It's Karen Whitfield, that's W-H-I-T-F-I-E-L-D." },
    { speaker: "Coordinator", text: "Thank you, Karen. And a contact number please?" },
    { speaker: "Caller", text: "It's oh seven eight eight, three three, six two four one." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "TUTORING ENQUIRY FORM",
      questions: [
        { id: "t21s1q1", number: 1, prompt: "Subject needed:", acceptableAnswers: ["maths", "math"] },
        { id: "t21s1q2", number: 2, prompt: "Specific areas: algebra and", acceptableAnswers: ["statistics"] },
        { id: "t21s1q3", number: 3, prompt: "Session format chosen:", acceptableAnswers: ["online"] },
        { id: "t21s1q4", number: 4, prompt: "Session length:", acceptableAnswers: ["1 hour", "one hour"] },
        { id: "t21s1q5", number: 5, prompt: "Online session cost per hour: £", acceptableAnswers: ["32", "thirty-two"] },
        { id: "t21s1q6", number: 6, prompt: "Recommended frequency:", acceptableAnswers: ["once a week"] },
        { id: "t21s1q7", number: 7, prompt: "Registration fee: £", acceptableAnswers: ["20", "twenty"] },
        { id: "t21s1q8", number: 8, prompt: "The registration fee covers an initial", acceptableAnswers: ["assessment session", "assessment"] },
        { id: "t21s1q9", number: 9, prompt: "Customer surname:", acceptableAnswers: ["whitfield"] },
        { id: "t21s1q10", number: 10, prompt: "Contact number:", acceptableAnswers: ["0788336241", "07883 36241", "0788 33 6241"] },
      ],
    },
  ],
};

const T21_S2 = {
  id: "lt21-s2",
  sectionNumber: 2,
  title: "Introduction to a Pottery Studio",
  context: "A speaker introduces visitors to the layout, courses, and rules of a ceramics studio.",
  speakers: ["Speaker"],
  turns: [
    { speaker: "Speaker", text: "Welcome to Clay & Co Ceramics Studio, thanks for coming to our open evening. Let me explain how the studio works." },
    { speaker: "Speaker", text: "We have two main working areas. The wheel room is where you'll find our pottery wheels for throwing clay, and the hand-building room is set up for sculpting and coil techniques that don't require a wheel." },
    { speaker: "Speaker", text: "We also have a dedicated glazing area, separate from both working rooms, since glazing requires quite different equipment and ventilation." },
    { speaker: "Speaker", text: "For beginners, we run a six week introductory course, covering both wheel throwing and hand-building basics, meeting once a week for two hours." },
    { speaker: "Speaker", text: "That course is one hundred and thirty-five pounds, and includes all clay and glazes used during the course itself." },
    { speaker: "Speaker", text: "Once you've completed the introductory course, you can join as an open studio member, which gives access to equipment outside of formal classes, for forty-five pounds a month." },
    { speaker: "Speaker", text: "Open studio access is available Monday to Friday, ten until eight, and Saturday mornings only, nine until one." },
    { speaker: "Speaker", text: "All finished pieces need to be fired in our kiln before they're fully complete, and firing typically takes about a week, so please plan accordingly if you're making something for a specific occasion." },
    { speaker: "Speaker", text: "We also offer one-off workshop sessions occasionally, covering more specific techniques like raku firing or slip casting, usually announced about a month in advance." },
    { speaker: "Speaker", text: "Finally, please wear clothes you don't mind getting a bit messy, and long hair should be tied back for safety around the wheels." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which area does each statement describe?",
      options: [
        { letter: "A", label: "Wheel room" },
        { letter: "B", label: "Hand-building room" },
        { letter: "C", label: "Glazing area" },
      ],
      questions: [
        { id: "t21s2q11", number: 11, prompt: "Pottery wheels", correctAnswer: "A" },
        { id: "t21s2q12", number: 12, prompt: "Coil techniques", correctAnswer: "B" },
        { id: "t21s2q13", number: 13, prompt: "Requires different ventilation", correctAnswer: "C" },
        { id: "t21s2q14", number: 14, prompt: "Sculpting", correctAnswer: "B" },
        { id: "t21s2q15", number: 15, prompt: "Throwing clay", correctAnswer: "A" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t21s2q16", number: 16, prompt: "How long is the introductory course?", options: ["4 weeks", "6 weeks", "8 weeks", "10 weeks"], correctAnswer: "6 weeks" },
        { id: "t21s2q17", number: 17, prompt: "How much does the introductory course cost?", options: ["£95", "£115", "£135", "£150"], correctAnswer: "£135" },
        { id: "t21s2q18", number: 18, prompt: "How much is open studio membership per month?", options: ["£30", "£35", "£40", "£45"], correctAnswer: "£45" },
        { id: "t21s2q19", number: 19, prompt: "What are Saturday open studio hours?", options: ["9-1", "10-2", "9-5", "closed on Saturday"], correctAnswer: "9-1" },
        { id: "t21s2q20", number: 20, prompt: "How long does firing typically take?", options: ["2 days", "1 week", "2 weeks", "1 month"], correctAnswer: "1 week" },
      ],
    },
  ],
};

const T21_S3 = {
  id: "lt21-s3",
  sectionNumber: 3,
  title: "Discussing an Archaeology Dig Placement",
  context: "A student, Bella, asks her lecturer, Dr. Fenwick, about a summer archaeology dig placement.",
  speakers: ["Dr. Fenwick", "Bella"],
  turns: [
    { speaker: "Dr. Fenwick", text: "Bella, come in, I understand you wanted to talk about the summer dig placement." },
    { speaker: "Bella", text: "Yes, I'm really interested, but I wanted to ask a few questions first before formally applying." },
    { speaker: "Dr. Fenwick", text: "Of course, go ahead." },
    { speaker: "Bella", text: "How long does the placement usually run for?" },
    { speaker: "Dr. Fenwick", text: "It's typically four weeks, though some students do stay on for an additional two weeks if they want extended experience and the site director agrees." },
    { speaker: "Bella", text: "That's helpful to know. Is accommodation provided, or do we need to arrange that ourselves?" },
    { speaker: "Dr. Fenwick", text: "Basic shared accommodation is provided on site, in this case in converted farm buildings near the dig itself." },
    { speaker: "Bella", text: "Good, that simplifies things. What kind of work would I actually be doing day to day?" },
    { speaker: "Dr. Fenwick", text: "A mix of excavation, careful recording of finds, and some basic laboratory processing of recovered artefacts in the evenings." },
    { speaker: "Bella", text: "That sounds really hands-on, which is great. Is any prior fieldwork experience required to apply?" },
    { speaker: "Dr. Fenwick", text: "No prior experience is required, though completing our introductory fieldwork module first is genuinely strongly recommended before applying." },
    { speaker: "Bella", text: "I've actually already completed that module last term." },
    { speaker: "Dr. Fenwick", text: "Perfect, that puts you in a good position then. The application deadline is the end of next month, and places are limited, so I'd genuinely recommend applying reasonably soon rather than waiting." },
    { speaker: "Bella", text: "I'll get my application in this week. Is there a specific application form, or do I just email you directly?" },
    { speaker: "Dr. Fenwick", text: "There's a specific form, available on the department website under fieldwork opportunities." },
    { speaker: "Bella", text: "Great, thank you, I'll find that today and get started on it." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t21s3q21", number: 21, prompt: "How long does the standard placement run for?", options: ["2 weeks", "4 weeks", "6 weeks", "8 weeks"], correctAnswer: "4 weeks" },
        { id: "t21s3q22", number: 22, prompt: "What type of accommodation is provided?", options: ["hotel rooms", "basic shared accommodation in converted farm buildings", "tents", "no accommodation provided"], correctAnswer: "basic shared accommodation in converted farm buildings" },
        { id: "t21s3q23", number: 23, prompt: "What does the daily work involve?", options: ["only lectures", "excavation, recording, and lab processing", "only lab work", "only excavation"], correctAnswer: "excavation, recording, and lab processing" },
        { id: "t21s3q24", number: 24, prompt: "What is strongly recommended before applying?", options: ["a language course", "the introductory fieldwork module", "a driving licence", "a medical exam"], correctAnswer: "the introductory fieldwork module" },
        { id: "t21s3q25", number: 25, prompt: "When is the application deadline?", options: ["end of this month", "end of next month", "end of term", "end of the year"], correctAnswer: "end of next month" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t21s3q26", number: 26, prompt: "How many additional weeks can some students stay for?", acceptableAnswers: ["two weeks", "2 weeks"] },
        { id: "t21s3q27", number: 27, prompt: "What has Bella already completed?", acceptableAnswers: ["the introductory fieldwork module", "fieldwork module"] },
        { id: "t21s3q28", number: 28, prompt: "Where can Bella find the application form?", acceptableAnswers: ["the department website"] },
        { id: "t21s3q29", number: 29, prompt: "Under what section of the website is the form found?", acceptableAnswers: ["fieldwork opportunities"] },
        { id: "t21s3q30", number: 30, prompt: "What does Dr. Fenwick say about places on the placement?", acceptableAnswers: ["they are limited", "limited"] },
      ],
    },
  ],
};

const T21_S4 = {
  id: "lt21-s4",
  sectionNumber: 4,
  title: "The History of the Calendar",
  context: "A lecturer traces the historical development of calendar systems.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture traces the history of the calendar, humanity's ongoing attempt to systematically organise and measure the passage of time." },
    { speaker: "Lecturer", text: "Early calendar systems were generally based on observable astronomical cycles, primarily the lunar cycle, since the moon's phases provide a clearly visible, roughly month-long recurring pattern easily observable to ancient peoples." },
    { speaker: "Lecturer", text: "However, purely lunar calendars drift increasingly out of alignment with the solar year, the actual time it takes Earth to orbit the sun, which governs the genuinely practical seasonal agricultural cycle most ancient societies depended on." },
    { speaker: "Lecturer", text: "To address this drift, many ancient civilisations developed lunisolar calendars, which periodically insert an extra month to help realign the lunar-based calendar with the solar year over time." },
    { speaker: "Lecturer", text: "The ancient Egyptians instead developed one of the earliest purely solar calendars, based directly on the predictable annual flooding cycle of the Nile River, dividing their year into twelve months of thirty days each, plus five additional days." },
    { speaker: "Lecturer", text: "The Romans initially used a lunar calendar, but Julius Caesar introduced significant reform in forty-six BCE, creating the Julian calendar, based on Egyptian solar principles, with a leap year added every four years to help account for the actual solar year's length." },
    { speaker: "Lecturer", text: "The Julian calendar, though a genuinely major improvement, was still very slightly inaccurate, gradually drifting by about one full day approximately every one hundred and twenty-eight years relative to the true solar year." },
    { speaker: "Lecturer", text: "By the sixteenth century, this accumulated drift had become genuinely significant, prompting Pope Gregory the thirteenth to introduce the Gregorian calendar in fifteen eighty-two, refining the leap year rule with additional adjustments for century years to further improve overall long-term accuracy." },
    { speaker: "Lecturer", text: "Adoption of the Gregorian calendar was notably gradual and, in some cases, genuinely quite contentious, with some countries continuing to use the older Julian calendar well into the twentieth century." },
    { speaker: "Lecturer", text: "Today, the Gregorian calendar serves as the internationally dominant civil calendar used for most official and commercial purposes worldwide, though many cultures continue to maintain and actively use their own traditional lunar or lunisolar calendars for religious and cultural purposes alongside it." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY OR A NUMBER",
      summaryTitle: "Notes: The History of the Calendar",
      summaryTemplate: "Early calendars were generally based on the (31)______ cycle, since the moon's phases provide a clear recurring pattern. Purely lunar calendars drift out of alignment with the (32)______ year, which governs the agricultural cycle. Many civilisations developed (33)______ calendars, which insert an extra month periodically to realign with the solar year. The ancient Egyptians developed an early solar calendar based on the flooding cycle of the (34)______ River. Julius Caesar introduced the (35)______ calendar in 46 BCE, adding a leap year every four years. This calendar still drifted by about one day every (36)______ years. Pope Gregory the thirteenth introduced the (37)______ calendar in 1582 to improve accuracy further. Adoption of this calendar was gradual and, in some cases, (38)______. Some countries continued using the older calendar well into the twentieth (39)______. Today, this calendar is the internationally dominant civil calendar used for official and commercial (40)______.",
      questions: [
        { id: "t21s4q31", number: 31, acceptableAnswers: ["lunar"] },
        { id: "t21s4q32", number: 32, acceptableAnswers: ["solar"] },
        { id: "t21s4q33", number: 33, acceptableAnswers: ["lunisolar"] },
        { id: "t21s4q34", number: 34, acceptableAnswers: ["nile"] },
        { id: "t21s4q35", number: 35, acceptableAnswers: ["julian"] },
        { id: "t21s4q36", number: 36, acceptableAnswers: ["128", "one hundred and twenty-eight"] },
        { id: "t21s4q37", number: 37, acceptableAnswers: ["gregorian"] },
        { id: "t21s4q38", number: 38, acceptableAnswers: ["contentious"] },
        { id: "t21s4q39", number: 39, acceptableAnswers: ["century"] },
        { id: "t21s4q40", number: 40, acceptableAnswers: ["purposes"] },
      ],
    },
  ],
};

const LISTENING_TEST_21 = { id: "ltest-21", number: 21, sections: [T21_S1, T21_S2, T21_S3, T21_S4] };

/* ============================================================
   DATA: LISTENING TEST 22
   ============================================================ */
const T22_S1 = {
  id: "lt22-s1",
  sectionNumber: 1,
  title: "Registering for a Library Card",
  context: "A man phones a public library to ask about registering for a membership card.",
  speakers: ["Librarian", "Caller"],
  turns: [
    { speaker: "Librarian", text: "Good morning, Elmside Library, this is Robert." },
    { speaker: "Caller", text: "Hi, I've just moved to the area and would like to register for a library card." },
    { speaker: "Librarian", text: "Welcome to the area. Registration is free for local residents. Do you have proof of address with you, or would you be bringing that in?" },
    { speaker: "Caller", text: "I can bring a utility bill in when I come." },
    { speaker: "Librarian", text: "That's perfect, a recent utility bill or bank statement both work fine." },
    { speaker: "Caller", text: "Great. What are your opening hours?" },
    { speaker: "Librarian", text: "We're open nine until seven, Monday to Friday, and ten until four on Saturdays. We're closed on Sundays." },
    { speaker: "Caller", text: "Good to know. How many books can I borrow at once?" },
    { speaker: "Librarian", text: "With a standard card, you can borrow up to ten items, for a loan period of three weeks." },
    { speaker: "Caller", text: "Can I renew items online if I need more time?" },
    { speaker: "Librarian", text: "Yes, you can renew up to two times online, as long as nobody else has reserved the item." },
    { speaker: "Caller", text: "That's helpful. Is there a fine for late returns?" },
    { speaker: "Librarian", text: "Yes, it's fifteen pence per day per item, capped at a maximum of six pounds per item." },
    { speaker: "Caller", text: "Understood. Do you also have digital audiobooks or ebooks available?" },
    { speaker: "Librarian", text: "We do, accessible through our library app once you've registered, at no extra cost." },
    { speaker: "Caller", text: "That's great, I'll definitely use that. Could I book a time to come in and register in person?" },
    { speaker: "Librarian", text: "Of course, could I take your name?" },
    { speaker: "Caller", text: "It's Adrian Novak, that's N-O-V-A-K." },
    { speaker: "Librarian", text: "Thank you, Adrian, and a contact number please?" },
    { speaker: "Caller", text: "It's oh seven nine three, five five, two zero four seven." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "LIBRARY MEMBERSHIP FORM",
      questions: [
        { id: "t22s1q1", number: 1, prompt: "Registration cost for local residents:", acceptableAnswers: ["free"] },
        { id: "t22s1q2", number: 2, prompt: "Proof needed to register: a utility bill or bank", acceptableAnswers: ["statement"] },
        { id: "t22s1q3", number: 3, prompt: "Saturday opening hours:", acceptableAnswers: ["10-4", "ten until four"] },
        { id: "t22s1q4", number: 4, prompt: "Maximum items borrowed at once:", acceptableAnswers: ["10", "ten"] },
        { id: "t22s1q5", number: 5, prompt: "Loan period:", acceptableAnswers: ["3 weeks", "three weeks"] },
        { id: "t22s1q6", number: 6, prompt: "Maximum number of online renewals:", acceptableAnswers: ["2", "two"] },
        { id: "t22s1q7", number: 7, prompt: "Late fine per day per item:", acceptableAnswers: ["15p", "fifteen pence"] },
        { id: "t22s1q8", number: 8, prompt: "Maximum fine per item: £", acceptableAnswers: ["6", "six"] },
        { id: "t22s1q9", number: 9, prompt: "Customer surname:", acceptableAnswers: ["novak"] },
        { id: "t22s1q10", number: 10, prompt: "Contact number:", acceptableAnswers: ["0793552047", "07935 52047", "0793 55 2047"] },
      ],
    },
  ],
};

const T22_S2 = {
  id: "lt22-s2",
  sectionNumber: 2,
  title: "Introduction to an Aquarium",
  context: "A guide introduces visitors to the exhibits and facilities of a public aquarium.",
  speakers: ["Guide"],
  turns: [
    { speaker: "Guide", text: "Welcome to Deep Blue Aquarium, thanks for joining today's introductory tour before you explore on your own." },
    { speaker: "Guide", text: "We're arranged across three levels. The ground floor houses our Coastal Waters zone, featuring local marine species you might actually spot in nearby seas." },
    { speaker: "Guide", text: "Downstairs on the lower level is our Coral Reef zone, home to colourful tropical fish and, of course, our living coral displays." },
    { speaker: "Guide", text: "Upstairs on the first floor, you'll find our Deep Sea zone, featuring species adapted to extreme pressure and darkness, alongside our touch pool, where younger visitors can gently handle starfish and other hardy creatures." },
    { speaker: "Guide", text: "Our daily shark feeding takes place at midday, in the Coral Reef zone, and it's genuinely one of our most popular scheduled events." },
    { speaker: "Guide", text: "We also run a penguin feeding session at three o'clock, located in our outdoor penguin enclosure near the main entrance." },
    { speaker: "Guide", text: "General admission is twenty-two pounds for adults, and sixteen pounds for children aged four to fifteen, with children under four admitted free." },
    { speaker: "Guide", text: "We offer a behind-the-scenes tour for an additional fifteen pounds per person, which needs to be booked at least a day in advance due to limited group sizes." },
    { speaker: "Guide", text: "Photography without flash is welcome throughout the aquarium, though flash photography is restricted in the Deep Sea zone specifically, since the low light conditions there are quite sensitive for the animals." },
    { speaker: "Guide", text: "Finally, the aquarium closes at six, with last entry at five, so please plan your visit with that in mind." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which zone is each feature associated with?",
      options: [
        { letter: "A", label: "Coastal Waters" },
        { letter: "B", label: "Coral Reef" },
        { letter: "C", label: "Deep Sea" },
      ],
      questions: [
        { id: "t22s2q11", number: 11, prompt: "Living coral displays", correctAnswer: "B" },
        { id: "t22s2q12", number: 12, prompt: "Species adapted to extreme pressure and darkness", correctAnswer: "C" },
        { id: "t22s2q13", number: 13, prompt: "Touch pool", correctAnswer: "C" },
        { id: "t22s2q14", number: 14, prompt: "Local marine species", correctAnswer: "A" },
        { id: "t22s2q15", number: 15, prompt: "Daily shark feeding", correctAnswer: "B" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t22s2q16", number: 16, prompt: "What time is the penguin feeding?", options: ["12pm", "1pm", "2pm", "3pm"], correctAnswer: "3pm" },
        { id: "t22s2q17", number: 17, prompt: "What is adult admission?", options: ["£16", "£18", "£22", "£25"], correctAnswer: "£22" },
        { id: "t22s2q18", number: 18, prompt: "What age can children enter for free?", options: ["under 2", "under 4", "under 6", "under 10"], correctAnswer: "under 4" },
        { id: "t22s2q19", number: 19, prompt: "How much extra is the behind-the-scenes tour?", options: ["£10", "£15", "£20", "£25"], correctAnswer: "£15" },
        { id: "t22s2q20", number: 20, prompt: "Where is flash photography restricted?", options: ["Coastal Waters", "Coral Reef", "Deep Sea zone", "the whole aquarium"], correctAnswer: "Deep Sea zone" },
      ],
    },
  ],
};

const T22_S3 = {
  id: "lt22-s3",
  sectionNumber: 3,
  title: "Discussing Postgraduate Course Options",
  context: "Two final-year students, Noah and Freya, discuss their options for postgraduate study.",
  speakers: ["Noah", "Freya"],
  turns: [
    { speaker: "Noah", text: "Freya, have you started looking into postgraduate courses yet?" },
    { speaker: "Freya", text: "A bit, I'm torn between a taught masters and a research-based one." },
    { speaker: "Noah", text: "What's drawing you toward the research option?" },
    { speaker: "Freya", text: "I really enjoyed my dissertation this year, and I'd like more time to properly develop that into something bigger." },
    { speaker: "Noah", text: "That makes sense. I'm leaning toward a taught course myself, mainly because I want broader exposure to different areas rather than specialising immediately." },
    { speaker: "Freya", text: "That's a fair reason too. Have you looked into funding for either option?" },
    { speaker: "Noah", text: "A little, taught courses seem to have fewer funded places available compared to research ones, at least from what I've found so far." },
    { speaker: "Freya", text: "That matches what I've read too. I think a research masters might genuinely improve my funding chances." },
    { speaker: "Noah", text: "Have you thought about which universities you're considering?" },
    { speaker: "Freya", text: "I'm looking at three so far, though I still need to check specific application deadlines for each." },
    { speaker: "Noah", text: "Deadlines vary a surprising amount between universities, so definitely worth checking carefully and early." },
    { speaker: "Freya", text: "Good reminder, I'll do that this week actually. Are you applying to multiple universities as well?" },
    { speaker: "Noah", text: "Just two for now, I want to focus my applications properly rather than spreading myself too thin." },
    { speaker: "Freya", text: "That's probably wise. Should we look over each other's personal statements once we've drafted them?" },
    { speaker: "Noah", text: "Definitely, a second opinion always helps catch things you can't see yourself." },
    { speaker: "Freya", text: "Great, let's aim to swap drafts sometime in the next couple of weeks." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t22s3q21", number: 21, prompt: "What type of course is Freya considering?", options: ["a taught masters", "a research-based masters", "an online course", "a part-time diploma"], correctAnswer: "a research-based masters" },
        { id: "t22s3q22", number: 22, prompt: "What type of course is Noah leaning toward?", options: ["a taught course", "a research course", "neither", "both equally"], correctAnswer: "a taught course" },
        { id: "t22s3q23", number: 23, prompt: "Why does Noah prefer a taught course?", options: ["it's cheaper", "broader exposure to different areas", "shorter duration", "his friends are doing it"], correctAnswer: "broader exposure to different areas" },
        { id: "t22s3q24", number: 24, prompt: "According to Noah, which course type has fewer funded places?", options: ["taught courses", "research courses", "both equally", "neither has funding"], correctAnswer: "taught courses" },
        { id: "t22s3q25", number: 25, prompt: "How many universities is Noah applying to?", options: ["one", "two", "three", "four"], correctAnswer: "two" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t22s3q26", number: 26, prompt: "How many universities is Freya considering?", acceptableAnswers: ["three"] },
        { id: "t22s3q27", number: 27, prompt: "What does Freya still need to check?", acceptableAnswers: ["application deadlines", "deadlines"] },
        { id: "t22s3q28", number: 28, prompt: "What do Noah and Freya agree to review for each other?", acceptableAnswers: ["personal statements"] },
        { id: "t22s3q29", number: 29, prompt: "Why did Freya enjoy the idea of a research masters?", acceptableAnswers: ["enjoyed her dissertation", "she enjoyed her dissertation"] },
        { id: "t22s3q30", number: 30, prompt: "When do they plan to swap drafts?", acceptableAnswers: ["the next couple of weeks", "within two weeks"] },
      ],
    },
  ],
};

const T22_S4 = {
  id: "lt22-s4",
  sectionNumber: 4,
  title: "The Economics of International Trade",
  context: "A lecturer introduces the fundamental principles behind international trade.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture introduces the economics of international trade, examining why countries choose to trade with one another in the first place." },
    { speaker: "Lecturer", text: "The concept of comparative advantage, first clearly articulated by economist David Ricardo in the early nineteenth century, remains foundational to understanding why international trade generally benefits participating countries." },
    { speaker: "Lecturer", text: "Comparative advantage refers to a country's ability to produce a particular good at a lower opportunity cost relative to other goods, compared to another country, even if that country isn't necessarily the most efficient absolute producer of that good overall." },
    { speaker: "Lecturer", text: "This is a genuinely important and often misunderstood distinction from absolute advantage, which simply refers to producing more of a good using the same resources, without directly considering the specific opportunity cost involved in that production choice." },
    { speaker: "Lecturer", text: "Ricardo's key theoretical insight was that even a country with an absolute advantage in producing every single good can still benefit meaningfully from trade, provided it specialises specifically in producing whichever goods it has a comparative, rather than simply absolute, advantage in." },
    { speaker: "Lecturer", text: "In practice, however, real-world international trade patterns are shaped by considerably more than comparative advantage alone, including natural resource availability, accumulated capital and technology, and specific government trade policies." },
    { speaker: "Lecturer", text: "Tariffs, taxes specifically imposed on imported goods, represent one common significant trade policy tool, typically intended to protect domestic industries from potentially being undercut by cheaper foreign competition." },
    { speaker: "Lecturer", text: "While tariffs can genuinely protect specific targeted domestic industries and jobs in the short term, economists broadly agree they generally raise overall prices for consumers and can meaningfully reduce overall economic efficiency across the wider economy." },
    { speaker: "Lecturer", text: "Trade agreements between countries, which reduce or entirely eliminate tariffs and other trade barriers between signatory countries, have become increasingly common since the mid-twentieth century, generally aiming to expand mutually beneficial trade opportunities between participating nations." },
    { speaker: "Lecturer", text: "Critics of expanded free trade point to genuinely real, if often localised, negative effects, including job losses in specific industries directly unable to competitively compete with cheaper imports, even while acknowledging trade's broader overall net economic benefits at a wider national level." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: Why Countries Trade",
      summaryTemplate: "The concept of comparative advantage was first articulated by economist David (31)______ in the early nineteenth century. Comparative advantage refers to producing a good at a lower opportunity (32)______ relative to other goods, compared to another country. This differs from absolute (33)______, which simply refers to producing more using the same resources. Ricardo showed that even a country with an absolute advantage in everything can benefit from (34)______ by specialising in goods where it has a comparative advantage. Real-world trade patterns are also shaped by natural (35)______, capital, technology, and government policy. (36)______ are taxes imposed on imported goods, intended to protect domestic industries. Economists broadly agree tariffs raise prices for (37)______ and reduce overall economic efficiency. Trade (38)______ between countries reduce or eliminate tariffs and other barriers. These have become increasingly common since the mid-twentieth (39)______. Critics point to job (40)______ in specific industries unable to compete with cheaper imports.",
      questions: [
        { id: "t22s4q31", number: 31, acceptableAnswers: ["ricardo"] },
        { id: "t22s4q32", number: 32, acceptableAnswers: ["cost"] },
        { id: "t22s4q33", number: 33, acceptableAnswers: ["advantage"] },
        { id: "t22s4q34", number: 34, acceptableAnswers: ["trade"] },
        { id: "t22s4q35", number: 35, acceptableAnswers: ["resources"] },
        { id: "t22s4q36", number: 36, acceptableAnswers: ["tariffs"] },
        { id: "t22s4q37", number: 37, acceptableAnswers: ["consumers"] },
        { id: "t22s4q38", number: 38, acceptableAnswers: ["agreements"] },
        { id: "t22s4q39", number: 39, acceptableAnswers: ["century"] },
        { id: "t22s4q40", number: 40, acceptableAnswers: ["losses"] },
      ],
    },
  ],
};

const LISTENING_TEST_22 = { id: "ltest-22", number: 22, sections: [T22_S1, T22_S2, T22_S3, T22_S4] };

/* ============================================================
   DATA: LISTENING TEST 23
   ============================================================ */
const T23_S1 = {
  id: "lt23-s1",
  sectionNumber: 1,
  title: "Booking a Conference Venue",
  context: "A man phones a conference centre to book a venue for a one-day conference.",
  speakers: ["Coordinator", "Caller"],
  turns: [
    { speaker: "Coordinator", text: "Good morning, Meridian Conference Centre, this is Alicia." },
    { speaker: "Caller", text: "Hi, I'm enquiring about booking a venue for a one-day conference." },
    { speaker: "Coordinator", text: "Sure, how many attendees are you expecting?" },
    { speaker: "Caller", text: "Around one hundred and twenty people." },
    { speaker: "Coordinator", text: "For that size, our main hall would suit you well, it holds up to one hundred and fifty in theatre-style seating." },
    { speaker: "Caller", text: "That sounds right. How much does that cost for a full day?" },
    { speaker: "Coordinator", text: "The main hall is six hundred pounds for a full day, from eight until six." },
    { speaker: "Caller", text: "Does that include audio-visual equipment, like a projector and microphones?" },
    { speaker: "Coordinator", text: "Basic AV equipment is included, projector, screen, and two handheld microphones. Additional microphones are ten pounds each if you need more." },
    { speaker: "Caller", text: "We'll probably need one extra, so let's add that." },
    { speaker: "Coordinator", text: "No problem. Would you like catering included, or are you arranging that separately?" },
    { speaker: "Caller", text: "We'd like catering included if possible." },
    { speaker: "Coordinator", text: "We offer a lunch package at eighteen pounds per person, including sandwiches, salads, and refreshments throughout the day." },
    { speaker: "Caller", text: "Let's add that for all attendees." },
    { speaker: "Coordinator", text: "Great. Do you need breakout rooms for smaller group sessions, or just the main hall?" },
    { speaker: "Caller", text: "Just the main hall should be fine for us." },
    { speaker: "Coordinator", text: "Understood. What date were you considering?" },
    { speaker: "Caller", text: "The eleventh of next month, if available." },
    { speaker: "Coordinator", text: "Let me check. Yes, that date is free. Could I take your name for the booking? It's Marcus Delaney, that's D-E-L-A-N-E-Y." },
    { speaker: "Coordinator", text: "Thank you, Marcus, and a contact number please?" },
    { speaker: "Caller", text: "It's oh seven eight five, four four, one three two zero." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "CONFERENCE VENUE BOOKING FORM",
      questions: [
        { id: "t23s1q1", number: 1, prompt: "Number of attendees:", acceptableAnswers: ["120", "one hundred and twenty"] },
        { id: "t23s1q2", number: 2, prompt: "Venue chosen:", acceptableAnswers: ["main hall"] },
        { id: "t23s1q3", number: 3, prompt: "Full day cost: £", acceptableAnswers: ["600", "six hundred"] },
        { id: "t23s1q4", number: 4, prompt: "Basic AV includes: projector, screen and two", acceptableAnswers: ["microphones", "handheld microphones"] },
        { id: "t23s1q5", number: 5, prompt: "Cost per additional microphone: £", acceptableAnswers: ["10", "ten"] },
        { id: "t23s1q6", number: 6, prompt: "Lunch package cost per person: £", acceptableAnswers: ["18", "eighteen"] },
        { id: "t23s1q7", number: 7, prompt: "Lunch package includes sandwiches, salads, and", acceptableAnswers: ["refreshments"] },
        { id: "t23s1q8", number: 8, prompt: "Conference date: the", acceptableAnswers: ["11th", "eleventh", "11"] },
        { id: "t23s1q9", number: 9, prompt: "Customer surname:", acceptableAnswers: ["delaney"] },
        { id: "t23s1q10", number: 10, prompt: "Contact number:", acceptableAnswers: ["0785441320", "07854 41320", "0785 44 1320"] },
      ],
    },
  ],
};

const T23_S2 = {
  id: "lt23-s2",
  sectionNumber: 2,
  title: "Introduction to a Night Market",
  context: "An organiser introduces attendees to a new weekly night market.",
  speakers: ["Organiser"],
  turns: [
    { speaker: "Organiser", text: "Good evening everyone, thank you for coming to learn about our new weekly night market launching next month." },
    { speaker: "Organiser", text: "The market will run every Friday evening, from five until eleven, in the central square downtown." },
    { speaker: "Organiser", text: "We'll have around fifty stalls, roughly split evenly between street food vendors, craft sellers, and a smaller number of live performance areas." },
    { speaker: "Organiser", text: "There will be a dedicated stage for live music, running continuously from six until ten, featuring local musicians and bands." },
    { speaker: "Organiser", text: "Food stalls will represent a genuinely wide range of cuisines, and I'm pleased to say we've specifically prioritised smaller, independent vendors over larger chain operations." },
    { speaker: "Organiser", text: "Entry to the market itself is completely free, though of course individual food and craft items are purchased separately at each stall." },
    { speaker: "Organiser", text: "We're introducing a reusable cup scheme for all drinks vendors, where you pay a small two pound deposit for your first cup, refundable if you return it at the end of the night." },
    { speaker: "Organiser", text: "Given the evening timing, the market will be well lit throughout, and we'll have security staff present from opening until closing for everyone's safety." },
    { speaker: "Organiser", text: "Public transport links are good, with the last bus from the square departing at eleven fifteen, shortly after the market closes." },
    { speaker: "Organiser", text: "Finally, dogs are welcome, though we do ask they remain on a lead at all times given how busy the market can get in the evenings." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t23s2q11", number: 11, prompt: "What day does the market run?", options: ["Thursday", "Friday", "Saturday", "Sunday"], correctAnswer: "Friday" },
        { id: "t23s2q12", number: 12, prompt: "What time does the market open?", options: ["4pm", "5pm", "6pm", "7pm"], correctAnswer: "5pm" },
        { id: "t23s2q13", number: 13, prompt: "How many stalls will there be?", options: ["30", "40", "50", "60"], correctAnswer: "50" },
        { id: "t23s2q14", number: 14, prompt: "What time does live music start?", options: ["5pm", "6pm", "7pm", "8pm"], correctAnswer: "6pm" },
        { id: "t23s2q15", number: 15, prompt: "What type of vendors have been prioritised?", options: ["large chains", "smaller independent vendors", "only local farmers", "international brands"], correctAnswer: "smaller independent vendors" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t23s2q16", number: 16, prompt: "Entry to the market is:", acceptableAnswers: ["free"] },
        { id: "t23s2q17", number: 17, prompt: "Reusable cup deposit: £", acceptableAnswers: ["2", "two"] },
        { id: "t23s2q18", number: 18, prompt: "Security staff are present from opening until", acceptableAnswers: ["closing"] },
        { id: "t23s2q19", number: 19, prompt: "Last bus departs at:", acceptableAnswers: ["11:15pm", "eleven fifteen"] },
        { id: "t23s2q20", number: 20, prompt: "Dogs must remain on a", acceptableAnswers: ["lead"] },
      ],
    },
  ],
};

const T23_S3 = {
  id: "lt23-s3",
  sectionNumber: 3,
  title: "Peer Review of an Essay Draft",
  context: "Two students, Isla and Daniel, discuss feedback on Isla's essay draft.",
  speakers: ["Isla", "Daniel"],
  turns: [
    { speaker: "Isla", text: "Daniel, thanks for agreeing to look over my essay draft before I submit it." },
    { speaker: "Daniel", text: "No problem, I read through it last night. Overall I think the argument is solid, but a few things stood out." },
    { speaker: "Isla", text: "Great, go ahead, I'd rather hear it now than after submission." },
    { speaker: "Daniel", text: "I think your introduction could be a bit more direct, it takes a while before you actually state your main argument clearly." },
    { speaker: "Isla", text: "That's fair, I think I was trying to build up to it too gradually." },
    { speaker: "Daniel", text: "Also, in your second section, you make a strong claim about causation, but the evidence you cite only really shows correlation, not necessarily causation." },
    { speaker: "Isla", text: "Good catch, I hadn't noticed that distinction slipping through." },
    { speaker: "Daniel", text: "I'd suggest either softening that specific claim, or finding a source that more directly supports causation if one exists." },
    { speaker: "Isla", text: "I'll look for a better source first, and soften the wording if I can't find one in time." },
    { speaker: "Daniel", text: "Sounds like a solid plan. Your conclusion is strong though, it ties everything together nicely." },
    { speaker: "Isla", text: "Thank you, that's good to hear at least. Did you notice anything about the structure overall?" },
    { speaker: "Daniel", text: "Just one thing, I think your third section might actually work better if it came before the second, it seems to set up important context the second section relies on." },
    { speaker: "Isla", text: "That makes sense, I'll try reordering those two sections and see how it reads." },
    { speaker: "Daniel", text: "Good idea. Also, just a small thing, double check your citations are consistently formatted, I noticed a couple of small inconsistencies." },
    { speaker: "Isla", text: "I'll go through those carefully. Thanks so much for this, it's really helpful feedback." },
    { speaker: "Daniel", text: "Anytime, happy to look at it again once you've made the changes if that would help." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t23s3q21", number: 21, prompt: "What does Daniel say about the introduction?", options: ["it's too short", "it could be more direct", "it's too long", "it's perfect"], correctAnswer: "it could be more direct" },
        { id: "t23s3q22", number: 22, prompt: "What issue does Daniel identify in the second section?", options: ["poor grammar", "a causation claim not fully supported by the evidence", "missing citations", "unclear language"], correctAnswer: "a causation claim not fully supported by the evidence" },
        { id: "t23s3q23", number: 23, prompt: "What does Daniel suggest Isla do about that claim?", options: ["delete the section", "soften the claim or find better evidence", "ignore it", "rewrite the whole essay"], correctAnswer: "soften the claim or find better evidence" },
        { id: "t23s3q24", number: 24, prompt: "What does Daniel say about the conclusion?", options: ["it's weak", "it's strong and ties things together", "it needs more evidence", "it's too short"], correctAnswer: "it's strong and ties things together" },
        { id: "t23s3q25", number: 25, prompt: "What structural change does Daniel suggest?", options: ["remove the third section", "move the third section before the second", "add a new section", "combine two sections"], correctAnswer: "move the third section before the second" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t23s3q26", number: 26, prompt: "What does Daniel offer to do once Isla makes changes?", acceptableAnswers: ["look at it again"] },
        { id: "t23s3q27", number: 27, prompt: "What small issue does Daniel notice about citations?", acceptableAnswers: ["inconsistent formatting", "inconsistencies"] },
        { id: "t23s3q28", number: 28, prompt: "What kind of evidence does Isla's second section currently show, according to Daniel?", acceptableAnswers: ["correlation"] },
        { id: "t23s3q29", number: 29, prompt: "What will Isla do if she can't find better evidence?", acceptableAnswers: ["soften the wording"] },
        { id: "t23s3q30", number: 30, prompt: "What does Isla plan to do with the second and third sections?", acceptableAnswers: ["reorder them", "try reordering"] },
      ],
    },
  ],
};

const T23_S4 = {
  id: "lt23-s4",
  sectionNumber: 4,
  title: "The Economics of Aging Populations",
  context: "A lecturer examines the economic effects of aging populations on pensions and healthcare.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture examines the economic implications of aging populations, a demographic trend affecting many countries around the world." },
    { speaker: "Lecturer", text: "An aging population refers to a demographic shift in which the proportion of older individuals within a population steadily increases relative to younger age groups, generally driven by a combination of declining birth rates and increasing life expectancy." },
    { speaker: "Lecturer", text: "This demographic shift is typically measured using what's called the old-age dependency ratio, which compares the number of people above typical retirement age to the number of working-age individuals theoretically available to support them economically." },
    { speaker: "Lecturer", text: "As this ratio rises, a smaller relative proportion of working-age individuals must economically support a growing proportion of retired individuals, creating genuine and mounting fiscal pressure on pension systems and healthcare funding." },
    { speaker: "Lecturer", text: "Many countries fund state pensions using what's called a pay-as-you-go system, in which current workers' contributions directly fund current retirees' pensions, rather than each individual saving specifically for their own personal future retirement." },
    { speaker: "Lecturer", text: "This particular funding structure becomes increasingly financially strained as the dependency ratio rises, since a comparatively smaller working population must generate sufficient contributions to adequately support a comparatively larger retired population." },
    { speaker: "Lecturer", text: "Healthcare spending also typically rises considerably with an aging population, since older individuals generally require more frequent and more intensive medical care on average than younger population groups." },
    { speaker: "Lecturer", text: "Labour markets are similarly affected, with some economists expressing genuine concern about potential future labour shortages as the working-age population proportionally shrinks relative to the overall total population." },
    { speaker: "Lecturer", text: "Policy responses to these mounting demographic pressures vary considerably between countries, including gradually raising the official retirement age, actively encouraging higher immigration to help meaningfully expand the working-age population, and implementing policies specifically designed to encourage higher birth rates." },
    { speaker: "Lecturer", text: "Some economists also argue that increased automation and improved productivity could help meaningfully offset labour shortages, potentially allowing a smaller working population to still produce comparable overall economic output through technological efficiency gains." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: Aging Populations and the Economy",
      summaryTemplate: "An aging population refers to a rising proportion of older individuals, driven by declining (31)______ rates and increasing life expectancy. This shift is measured using the old-age dependency (32)______, comparing retirees to working-age individuals. Many countries fund pensions using a pay-as-you-go system, where current (33)______ contributions fund current retirees' pensions. This system becomes financially strained as the dependency ratio (34)______. (35)______ spending also typically rises with an aging population, since older individuals require more medical care. Some economists express concern about future labour (36)______ as the working-age population shrinks. Policy responses include raising the retirement (37)______ and encouraging higher immigration. Some countries also implement policies to encourage higher birth (38)______. Increased (39)______ and improved productivity could help offset labour shortages. This could allow a smaller working population to produce comparable economic (40)______.",
      questions: [
        { id: "t23s4q31", number: 31, acceptableAnswers: ["birth"] },
        { id: "t23s4q32", number: 32, acceptableAnswers: ["ratio"] },
        { id: "t23s4q33", number: 33, acceptableAnswers: ["workers"] },
        { id: "t23s4q34", number: 34, acceptableAnswers: ["rises"] },
        { id: "t23s4q35", number: 35, acceptableAnswers: ["healthcare"] },
        { id: "t23s4q36", number: 36, acceptableAnswers: ["shortages"] },
        { id: "t23s4q37", number: 37, acceptableAnswers: ["age"] },
        { id: "t23s4q38", number: 38, acceptableAnswers: ["rates"] },
        { id: "t23s4q39", number: 39, acceptableAnswers: ["automation"] },
        { id: "t23s4q40", number: 40, acceptableAnswers: ["output"] },
      ],
    },
  ],
};

const LISTENING_TEST_23 = { id: "ltest-23", number: 23, sections: [T23_S1, T23_S2, T23_S3, T23_S4] };

/* ============================================================
   DATA: LISTENING TEST 24
   ============================================================ */
const T24_S1 = {
  id: "lt24-s1",
  sectionNumber: 1,
  title: "Enquiring About Dog Walking Services",
  context: "A woman phones a pet care company to arrange regular dog walking.",
  speakers: ["Provider", "Caller"],
  turns: [
    { speaker: "Provider", text: "Hello, PawCare Services, this is Megan." },
    { speaker: "Caller", text: "Hi, I'm interested in regular dog walking for my dog while I'm at work." },
    { speaker: "Provider", text: "Sure, how old is your dog, and what breed, just so I can get a sense of energy levels?" },
    { speaker: "Caller", text: "He's a three year old border collie, so pretty energetic." },
    { speaker: "Provider", text: "Good to know, that helps us match him with a suitable walker. How often were you thinking?" },
    { speaker: "Caller", text: "Ideally five days a week, weekdays only." },
    { speaker: "Provider", text: "We can definitely do that. A thirty minute walk is twelve pounds, or a full hour is eighteen pounds." },
    { speaker: "Caller", text: "I think thirty minutes should be enough, given how active he already is at home." },
    { speaker: "Provider", text: "Sounds reasonable. Would you like the same walker each time, or is that not essential for you?" },
    { speaker: "Caller", text: "Consistency would be great actually, he can be a bit anxious with new people." },
    { speaker: "Provider", text: "Understood, we'll assign a dedicated regular walker in that case." },
    { speaker: "Caller", text: "Perfect, that's reassuring. Do you also offer overnight pet sitting, for when we travel?" },
    { speaker: "Provider", text: "We do, that's forty pounds per night, including two walks and all feeding." },
    { speaker: "Caller", text: "Good to know for future reference. Is there a registration or meet-and-greet process before starting regular walks?" },
    { speaker: "Provider", text: "Yes, we always arrange a free initial meet-and-greet visit first, to make sure the walker and dog get along well before starting properly." },
    { speaker: "Caller", text: "That's reassuring, given his anxiety around new people. Could I take your details to arrange that? It's Felicity Grant, that's G-R-A-N-T." },
    { speaker: "Provider", text: "Thank you, Felicity, and a contact number please?" },
    { speaker: "Caller", text: "It's oh seven six two, three three, eight zero five nine." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "DOG WALKING ENQUIRY FORM",
      questions: [
        { id: "t24s1q1", number: 1, prompt: "Dog's breed:", acceptableAnswers: ["border collie"] },
        { id: "t24s1q2", number: 2, prompt: "Dog's age:", acceptableAnswers: ["3", "three"] },
        { id: "t24s1q3", number: 3, prompt: "Walks needed per week:", acceptableAnswers: ["5", "five"] },
        { id: "t24s1q4", number: 4, prompt: "Walk length chosen:", acceptableAnswers: ["30 minutes", "thirty minutes"] },
        { id: "t24s1q5", number: 5, prompt: "Cost for 30-minute walk: £", acceptableAnswers: ["12", "twelve"] },
        { id: "t24s1q6", number: 6, prompt: "Requested for consistency: same", acceptableAnswers: ["walker"] },
        { id: "t24s1q7", number: 7, prompt: "Overnight pet sitting cost per night: £", acceptableAnswers: ["40", "forty"] },
        { id: "t24s1q8", number: 8, prompt: "Overnight sitting includes two walks and all", acceptableAnswers: ["feeding"] },
        { id: "t24s1q9", number: 9, prompt: "Before starting regular walks: a free", acceptableAnswers: ["meet-and-greet", "meet and greet visit"] },
        { id: "t24s1q10", number: 10, prompt: "Customer surname:", acceptableAnswers: ["grant"] },
      ],
    },
  ],
};

const T24_S2 = {
  id: "lt24-s2",
  sectionNumber: 2,
  title: "Introduction to a Butterfly House",
  context: "A guide introduces visitors to a tropical butterfly house before they explore.",
  speakers: ["Guide"],
  turns: [
    { speaker: "Guide", text: "Welcome to the Tropical Butterfly House, thank you for joining today's introductory talk before you head inside." },
    { speaker: "Guide", text: "The house is kept at a constant twenty-six degrees, with high humidity, replicating the tropical rainforest conditions our butterflies naturally thrive in." },
    { speaker: "Guide", text: "We currently have around forty different species flying freely throughout the enclosure, sourced ethically from licensed butterfly farms rather than taken from the wild." },
    { speaker: "Guide", text: "You'll notice feeding stations placed throughout the house, containing fruit and nectar, and you're welcome to watch, though please don't touch the butterflies themselves, since their wings are genuinely quite delicate." },
    { speaker: "Guide", text: "There's also a viewing area where you can watch chrysalises actually hatching, which happens most reliably in the mornings, so an early visit gives you the best chance of seeing that." },
    { speaker: "Guide", text: "Because of the high humidity inside, we do recommend removing heavy jackets before entering, there's a cloakroom available near the entrance for that purpose." },
    { speaker: "Guide", text: "Photography is welcome, though please turn off camera flash, since sudden bright light can genuinely startle and stress the butterflies." },
    { speaker: "Guide", text: "The exit takes you through an airlock chamber, specifically designed to prevent butterflies from accidentally escaping when visitors leave the building." },
    { speaker: "Guide", text: "General admission is nine pounds fifty for adults, and there's a combined ticket available with the adjoining insect house for just two pounds more." },
    { speaker: "Guide", text: "Finally, the butterfly house is open daily from ten until four, with last entry at three thirty to allow visitors adequate time to properly explore before closing." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t24s2q11", number: 11, prompt: "What temperature is the house kept at?", options: ["22 degrees", "24 degrees", "26 degrees", "28 degrees"], correctAnswer: "26 degrees" },
        { id: "t24s2q12", number: 12, prompt: "How many butterfly species are there?", options: ["20", "30", "40", "50"], correctAnswer: "40" },
        { id: "t24s2q13", number: 13, prompt: "Where are the butterflies sourced from?", options: ["the wild", "licensed butterfly farms", "private breeders", "zoos"], correctAnswer: "licensed butterfly farms" },
        { id: "t24s2q14", number: 14, prompt: "When is the best time to see chrysalises hatching?", options: ["mornings", "afternoons", "evenings", "at night"], correctAnswer: "mornings" },
        { id: "t24s2q15", number: 15, prompt: "What should visitors do with jackets?", options: ["keep them on", "remove them in the cloakroom", "wear extra layers", "leave them at home"], correctAnswer: "remove them in the cloakroom" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t24s2q16", number: 16, prompt: "Camera ______ should be turned off inside.", acceptableAnswers: ["flash"] },
        { id: "t24s2q17", number: 17, prompt: "The exit uses an ______ chamber to prevent escapes.", acceptableAnswers: ["airlock"] },
        { id: "t24s2q18", number: 18, prompt: "Adult admission: £", acceptableAnswers: ["9.50"] },
        { id: "t24s2q19", number: 19, prompt: "Combined ticket with insect house costs how much more: £", acceptableAnswers: ["2", "two"] },
        { id: "t24s2q20", number: 20, prompt: "Last entry time:", acceptableAnswers: ["3:30pm", "half three"] },
      ],
    },
  ],
};

const T24_S3 = {
  id: "lt24-s3",
  sectionNumber: 3,
  title: "Choosing a Thesis Supervisor",
  context: "A student, Leon, seeks advice from Dr. Whitmore about choosing a thesis supervisor.",
  speakers: ["Dr. Whitmore", "Leon"],
  turns: [
    { speaker: "Dr. Whitmore", text: "Leon, come in, I understand you wanted advice about choosing a thesis supervisor." },
    { speaker: "Leon", text: "Yes, I've narrowed it down to two possible supervisors, but I'm struggling to decide between them." },
    { speaker: "Dr. Whitmore", text: "Tell me a bit about each option." },
    { speaker: "Leon", text: "The first is Dr. Ahmadi, who has published extensively in exactly my area of interest, but I've heard she's quite hard to get regular meeting time with." },
    { speaker: "Dr. Whitmore", text: "And the second?" },
    { speaker: "Leon", text: "Dr. Patel, whose specific research area is a bit more tangential to mine, but students say he's very responsive and supportive." },
    { speaker: "Dr. Whitmore", text: "Those are both genuinely important factors to weigh carefully. How independently do you tend to work?" },
    { speaker: "Leon", text: "I think I work reasonably independently, but I do value being able to get feedback fairly regularly when I need it." },
    { speaker: "Dr. Whitmore", text: "That's worth genuinely considering then, since a supervisor's specific expertise matters less if you're not actually getting the regular support you personally need to make good progress." },
    { speaker: "Leon", text: "That's a fair point, I hadn't fully weighed that against pure subject expertise." },
    { speaker: "Dr. Whitmore", text: "I'd suggest speaking to a few of each supervisor's current students directly, to get a genuinely realistic sense of what working with them is actually like day to day." },
    { speaker: "Leon", text: "That's a good idea, I hadn't thought to ask other students directly." },
    { speaker: "Dr. Whitmore", text: "Also, don't underestimate value in a supervisor who's a bit outside your immediate specific area, sometimes that brings genuinely useful, different perspectives you wouldn't get otherwise." },
    { speaker: "Leon", text: "That's reassuring actually, I was worried that mattered more than it maybe does." },
    { speaker: "Dr. Whitmore", text: "When do you need to make your final decision by?" },
    { speaker: "Leon", text: "The department wants my choice confirmed by the end of next week." },
    { speaker: "Dr. Whitmore", text: "That gives you enough time to speak to a few current students first, I'd genuinely recommend doing that before deciding." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t24s3q21", number: 21, prompt: "What is Dr. Ahmadi's strength?", options: ["very responsive", "extensive publications in Leon's area", "tangential research area", "flexible schedule"], correctAnswer: "extensive publications in Leon's area" },
        { id: "t24s3q22", number: 22, prompt: "What concern does Leon have about Dr. Ahmadi?", options: ["she's unqualified", "she's hard to get meeting time with", "she's leaving the university", "she has no funding"], correctAnswer: "she's hard to get meeting time with" },
        { id: "t24s3q23", number: 23, prompt: "What is said about Dr. Patel?", options: ["he's a leading expert in the exact area", "he's very responsive and supportive", "he has no students", "he's retiring soon"], correctAnswer: "he's very responsive and supportive" },
        { id: "t24s3q24", number: 24, prompt: "What does Dr. Whitmore suggest Leon do?", options: ["choose based on publications alone", "speak to current students of each supervisor", "flip a coin", "avoid both options"], correctAnswer: "speak to current students of each supervisor" },
        { id: "t24s3q25", number: 25, prompt: "By when must Leon confirm his decision?", options: ["end of this week", "end of next week", "end of the month", "end of term"], correctAnswer: "end of next week" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t24s3q26", number: 26, prompt: "How does Leon describe his own working style?", acceptableAnswers: ["reasonably independent"] },
        { id: "t24s3q27", number: 27, prompt: "What does Leon value being able to get regularly?", acceptableAnswers: ["feedback"] },
        { id: "t24s3q28", number: 28, prompt: "What kind of perspective might a less directly-matched supervisor offer?", acceptableAnswers: ["a different perspective", "different perspectives"] },
        { id: "t24s3q29", number: 29, prompt: "What does Dr. Whitmore recommend Leon do before deciding?", acceptableAnswers: ["speak to current students", "talk to students"] },
        { id: "t24s3q30", number: 30, prompt: "What is Dr. Patel's research area described as, relative to Leon's?", acceptableAnswers: ["tangential"] },
      ],
    },
  ],
};

const T24_S4 = {
  id: "lt24-s4",
  sectionNumber: 4,
  title: "The Psychology of Decision Fatigue",
  context: "A lecturer explains decision fatigue and its effects on everyday decision-making.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture examines decision fatigue, a psychological phenomenon with genuinely significant everyday practical implications." },
    { speaker: "Lecturer", text: "Decision fatigue refers to the observed decline in the quality of an individual's decisions after a long session of sustained decision-making, as the specific mental resources required for careful, deliberate decision-making become gradually depleted over time." },
    { speaker: "Lecturer", text: "This concept builds on the broader psychological theory of ego depletion, which proposes that self-control and willpower draw upon a limited, shared psychological resource that can become measurably depleted through sustained use, similar in some ways to how a muscle can become fatigued through sustained physical exertion." },
    { speaker: "Lecturer", text: "Researchers studying decision fatigue have observed it across a genuinely wide range of real-world contexts, including notably a well-known study of judges' parole decisions, which found that favourable parole rulings were measurably more common earlier in a session, and considerably less common as the session progressed, likely reflecting judges' accumulating mental fatigue over time." },
    { speaker: "Lecturer", text: "One common consequence of decision fatigue is decision avoidance, where individuals facing significant fatigue increasingly default to the easiest available option, or postpone making any decision at all, rather than actually engaging in the more effortful cognitive process genuinely optimal decision-making requires." },
    { speaker: "Lecturer", text: "Another observed consequence involves increased impulsivity, since maintaining careful self-control and restraint itself requires the very same limited cognitive resources that become depleted through decision fatigue." },
    { speaker: "Lecturer", text: "This particular finding has genuinely significant, direct practical implications in retail environments, where strategically placed impulse purchase items near checkout counters can specifically exploit shoppers' already partially depleted decision-making resources after a lengthy shopping session." },
    { speaker: "Lecturer", text: "Some psychologists have proposed practical strategies to help meaningfully mitigate decision fatigue's negative effects, including deliberately scheduling important decisions earlier in the day, when mental resources are typically freshest, and meaningfully reducing the overall total number of trivial daily decisions through, for example, establishing consistent daily routines." },
    { speaker: "Lecturer", text: "It's worth noting that the underlying ego depletion theory itself remains somewhat scientifically contested, with several large-scale replication studies failing to consistently reproduce some of the original foundational findings, so researchers continue investigating the precise underlying mechanisms genuinely responsible for these observed real-world decision-making patterns." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: Decision Fatigue",
      summaryTemplate: "Decision fatigue refers to a decline in decision quality after sustained (31)______-making. This concept builds on the theory of ego (32)______, which suggests self-control draws on a limited resource. A well-known study found favourable parole (33)______ were more common earlier in a session. One consequence of decision fatigue is decision (34)______, where people default to the easiest option. Another consequence is increased (35)______, since self-control uses the same limited resource. This has implications in retail, where impulse items are placed near (36)______ counters. Strategies to reduce decision fatigue include scheduling important decisions (37)______ in the day. Establishing consistent daily (38)______ can reduce the number of trivial decisions made. The underlying ego depletion theory remains scientifically (39)______. Several large-scale (40)______ studies have failed to reproduce some original findings.",
      questions: [
        { id: "t24s4q31", number: 31, acceptableAnswers: ["decision"] },
        { id: "t24s4q32", number: 32, acceptableAnswers: ["depletion"] },
        { id: "t24s4q33", number: 33, acceptableAnswers: ["rulings", "decisions"] },
        { id: "t24s4q34", number: 34, acceptableAnswers: ["avoidance"] },
        { id: "t24s4q35", number: 35, acceptableAnswers: ["impulsivity"] },
        { id: "t24s4q36", number: 36, acceptableAnswers: ["checkout"] },
        { id: "t24s4q37", number: 37, acceptableAnswers: ["earlier"] },
        { id: "t24s4q38", number: 38, acceptableAnswers: ["routines"] },
        { id: "t24s4q39", number: 39, acceptableAnswers: ["contested"] },
        { id: "t24s4q40", number: 40, acceptableAnswers: ["replication"] },
      ],
    },
  ],
};

const LISTENING_TEST_24 = { id: "ltest-24", number: 24, sections: [T24_S1, T24_S2, T24_S3, T24_S4] };

/* ============================================================
   DATA: LISTENING TEST 25
   ============================================================ */
const T25_S1 = {
  id: "lt25-s1",
  sectionNumber: 1,
  title: "Booking a Hairdresser Appointment",
  context: "A man phones a hair salon to book a haircut and colour appointment.",
  speakers: ["Receptionist", "Caller"],
  turns: [
    { speaker: "Receptionist", text: "Good morning, Studio Nine Hair Salon, this is Bea." },
    { speaker: "Caller", text: "Hi, I'd like to book an appointment for a cut and some colour." },
    { speaker: "Receptionist", text: "Sure, have you been to us before, or would this be your first visit?" },
    { speaker: "Caller", text: "First visit actually." },
    { speaker: "Receptionist", text: "Welcome. For a first visit involving colour, we'd recommend booking with one of our senior stylists, since they can properly assess your hair first." },
    { speaker: "Caller", text: "That makes sense. How much does that cost?" },
    { speaker: "Receptionist", text: "A cut and full colour with a senior stylist is eighty-five pounds, that includes a consultation, the colour service, and the cut itself." },
    { speaker: "Caller", text: "That sounds reasonable. How long would the whole appointment take?" },
    { speaker: "Receptionist", text: "For a full colour and cut, plan for around two and a half hours." },
    { speaker: "Caller", text: "Okay, good to know. Do I need to bring anything, or do a patch test beforehand?" },
    { speaker: "Receptionist", text: "Yes, we do require a patch test at least forty-eight hours before your appointment, just to check for any allergic reaction to the colour products." },
    { speaker: "Caller", text: "No problem, I can come in for that first." },
    { speaker: "Receptionist", text: "Great, we can do that today if you're free, it only takes a couple of minutes." },
    { speaker: "Caller", text: "I could come by this afternoon actually." },
    { speaker: "Receptionist", text: "Perfect. And for the actual appointment, we have availability next Tuesday at eleven, does that work?" },
    { speaker: "Caller", text: "That works well for me." },
    { speaker: "Receptionist", text: "Great, could I take your name?" },
    { speaker: "Caller", text: "It's Trevor Lang, that's L-A-N-G." },
    { speaker: "Receptionist", text: "Thank you, Trevor, and a contact number please?" },
    { speaker: "Caller", text: "It's oh seven eight nine, two two, five one four七 wait, let me redo that clearly, it's oh seven eight nine, two two, five one four seven." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "SALON APPOINTMENT BOOKING FORM",
      questions: [
        { id: "t25s1q1", number: 1, prompt: "Services requested:", acceptableAnswers: ["cut and colour", "cut and colour full colour"] },
        { id: "t25s1q2", number: 2, prompt: "Stylist type recommended:", acceptableAnswers: ["senior stylist", "senior"] },
        { id: "t25s1q3", number: 3, prompt: "Cost of cut and full colour: £", acceptableAnswers: ["85", "eighty-five"] },
        { id: "t25s1q4", number: 4, prompt: "Estimated appointment duration:", acceptableAnswers: ["2.5 hours", "two and a half hours"] },
        { id: "t25s1q5", number: 5, prompt: "What is required before the appointment:", acceptableAnswers: ["a patch test", "patch test"] },
        { id: "t25s1q6", number: 6, prompt: "How far in advance the patch test is needed:", acceptableAnswers: ["48 hours", "forty-eight hours"] },
        { id: "t25s1q7", number: 7, prompt: "Appointment day:", acceptableAnswers: ["tuesday"] },
        { id: "t25s1q8", number: 8, prompt: "Appointment time:", acceptableAnswers: ["11am", "eleven"] },
        { id: "t25s1q9", number: 9, prompt: "Customer surname:", acceptableAnswers: ["lang"] },
        { id: "t25s1q10", number: 10, prompt: "Contact number:", acceptableAnswers: ["0789225147", "07892 25147", "0789 22 5147"] },
      ],
    },
  ],
};

const T25_S2 = {
  id: "lt25-s2",
  sectionNumber: 2,
  title: "Introduction to a Fitness Studio Chain",
  context: "A staff member introduces new members to a fitness studio's classes and facilities.",
  speakers: ["Staff"],
  turns: [
    { speaker: "Staff", text: "Welcome to Pulse Fitness Studio, thanks for coming to our new member orientation session." },
    { speaker: "Staff", text: "We're arranged across two studios. Studio One is used for our high-intensity classes, like circuit training and boxing-based sessions." },
    { speaker: "Staff", text: "Studio Two is our calmer studio, used for yoga, pilates, and stretching-focused classes." },
    { speaker: "Staff", text: "We also have a small strength area with free weights and resistance machines, located just behind reception, available for members to use outside of scheduled classes." },
    { speaker: "Staff", text: "Class timetables run on a weekly cycle, with new classes released online every Sunday evening for the coming week." },
    { speaker: "Staff", text: "Booking a class is required in advance, since space is limited, and you can book up to seven days ahead through our app." },
    { speaker: "Staff", text: "If you need to cancel, please do so at least two hours before the class starts, otherwise it counts as a used booking against your monthly allowance." },
    { speaker: "Staff", text: "Membership costs sixty-five pounds a month, and includes unlimited classes plus full use of the strength area." },
    { speaker: "Staff", text: "We also offer a ten class pack for those who prefer not to commit to monthly membership, priced at ninety pounds." },
    { speaker: "Staff", text: "Finally, towels are provided free of charge, but please bring your own water bottle, as we don't sell bottled water on site for environmental reasons." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which area is each activity associated with?",
      options: [
        { letter: "A", label: "Studio One" },
        { letter: "B", label: "Studio Two" },
        { letter: "C", label: "Strength area" },
      ],
      questions: [
        { id: "t25s2q11", number: 11, prompt: "Circuit training", correctAnswer: "A" },
        { id: "t25s2q12", number: 12, prompt: "Yoga", correctAnswer: "B" },
        { id: "t25s2q13", number: 13, prompt: "Free weights", correctAnswer: "C" },
        { id: "t25s2q14", number: 14, prompt: "Boxing-based sessions", correctAnswer: "A" },
        { id: "t25s2q15", number: 15, prompt: "Pilates", correctAnswer: "B" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t25s2q16", number: 16, prompt: "When are new classes released online?", options: ["Monday morning", "Sunday evening", "Friday afternoon", "daily"], correctAnswer: "Sunday evening" },
        { id: "t25s2q17", number: 17, prompt: "How far in advance can classes be booked?", options: ["3 days", "5 days", "7 days", "14 days"], correctAnswer: "7 days" },
        { id: "t25s2q18", number: 18, prompt: "How much notice is needed to cancel a booking?", options: ["30 minutes", "1 hour", "2 hours", "24 hours"], correctAnswer: "2 hours" },
        { id: "t25s2q19", number: 19, prompt: "How much is monthly membership?", options: ["£45", "£55", "£65", "£75"], correctAnswer: "£65" },
        { id: "t25s2q20", number: 20, prompt: "What is not sold on site?", options: ["towels", "bottled water", "class passes", "gym clothing"], correctAnswer: "bottled water" },
      ],
    },
  ],
};

const T25_S3 = {
  id: "lt25-s3",
  sectionNumber: 3,
  title: "Discussing Exam Revision Strategies",
  context: "Two students, Oliver and Mia, compare their revision strategies ahead of exams.",
  speakers: ["Oliver", "Mia"],
  turns: [
    { speaker: "Oliver", text: "Mia, how's your revision going? I feel like I'm just rereading notes without it really sinking in." },
    { speaker: "Mia", text: "I had the same problem last term, so this time I've switched to active recall instead, testing myself rather than just rereading." },
    { speaker: "Oliver", text: "How exactly does that work in practice?" },
    { speaker: "Mia", text: "I write questions based on my notes, then a few days later I try answering them from memory without looking, before checking what I missed." },
    { speaker: "Oliver", text: "That sounds more effective, but also more time-consuming to actually set up initially." },
    { speaker: "Mia", text: "It is at first, but I think it saves time overall since the material genuinely sticks better the first time around." },
    { speaker: "Oliver", text: "That makes sense. Are you also using spaced repetition, reviewing things at increasing intervals?" },
    { speaker: "Mia", text: "Yes, I space my review sessions out, so I might review something after one day, then three days, then a week, gradually increasing the gap." },
    { speaker: "Oliver", text: "I've heard that's genuinely effective. Do you think I should switch my whole approach this close to exams though?" },
    { speaker: "Mia", text: "I'd say start applying it to whatever you haven't covered yet, rather than completely redoing everything you've already revised." },
    { speaker: "Oliver", text: "That's sensible, no point wasting time redoing everything from scratch this late." },
    { speaker: "Mia", text: "Exactly. Are you doing past papers as well, or mainly just reviewing notes?" },
    { speaker: "Oliver", text: "Not yet, I was planning to start those next week." },
    { speaker: "Mia", text: "I'd actually start sooner if you can, they really help you get used to timing and question format specifically." },
    { speaker: "Oliver", text: "Good point, I'll try starting this weekend instead of waiting." },
    { speaker: "Mia", text: "We could also test each other verbally sometime, that's another good way to check what's genuinely stuck." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t25s3q21", number: 21, prompt: "What revision technique does Mia use instead of rereading?", options: ["highlighting notes", "active recall", "watching videos", "group study only"], correctAnswer: "active recall" },
        { id: "t25s3q22", number: 22, prompt: "How does Mia describe her active recall process?", options: ["rereading notes twice", "writing questions and answering from memory later", "copying notes out", "listening to recordings"], correctAnswer: "writing questions and answering from memory later" },
        { id: "t25s3q23", number: 23, prompt: "What does Mia say about spaced repetition?", options: ["she doesn't use it", "she reviews material at increasing intervals", "she reviews everything daily", "it's not effective"], correctAnswer: "she reviews material at increasing intervals" },
        { id: "t25s3q24", number: 24, prompt: "What does Mia suggest Oliver do about switching methods this late?", options: ["redo everything from scratch", "apply it to material not yet covered", "not switch at all", "only use it for one subject"], correctAnswer: "apply it to material not yet covered" },
        { id: "t25s3q25", number: 25, prompt: "When was Oliver originally planning to start past papers?", options: ["this week", "next week", "the week before exams", "he wasn't planning to"], correctAnswer: "next week" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t25s3q26", number: 26, prompt: "What does Mia say past papers help with, besides content?", acceptableAnswers: ["timing and question format", "timing"] },
        { id: "t25s3q27", number: 27, prompt: "When does Oliver decide to start past papers instead?", acceptableAnswers: ["this weekend"] },
        { id: "t25s3q28", number: 28, prompt: "What do Mia and Oliver suggest doing together?", acceptableAnswers: ["testing each other verbally", "test each other"] },
        { id: "t25s3q29", number: 29, prompt: "According to Mia, why is active recall worth the extra setup time?", acceptableAnswers: ["material sticks better", "it saves time overall"] },
        { id: "t25s3q30", number: 30, prompt: "What problem did Oliver describe with his current revision?", acceptableAnswers: ["rereading notes without it sinking in", "it doesn't sink in"] },
      ],
    },
  ],
};

const T25_S4 = {
  id: "lt25-s4",
  sectionNumber: 4,
  title: "The Science of Muscle Memory",
  context: "A lecturer explains the neuroscience behind muscle memory and motor skill learning.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture examines muscle memory, a term that, despite its common everyday use, is somewhat misleading, since the actual process occurs within the brain rather than the muscles themselves." },
    { speaker: "Lecturer", text: "What's commonly called muscle memory is more accurately described by researchers as motor learning, the process by which the brain encodes and refines a specific physical movement sequence through repeated, deliberate practice." },
    { speaker: "Lecturer", text: "This learning process primarily involves a brain region called the cerebellum, which coordinates precise movement timing and accuracy, alongside the basal ganglia, which plays a central role in forming habitual, increasingly automatic movement sequences." },
    { speaker: "Lecturer", text: "As a particular movement is practised repeatedly, neural pathways specifically associated with that movement become progressively strengthened and more efficient, a process broadly known as synaptic plasticity, allowing the movement to eventually be performed with considerably less conscious, deliberate cognitive effort over time." },
    { speaker: "Lecturer", text: "This explains why a skilled activity, such as playing a well-practised piece of music or riding a bicycle, can eventually be performed almost automatically, seemingly without requiring much active conscious thought once genuinely mastered through sufficient practice." },
    { speaker: "Lecturer", text: "Researchers have identified distinct stages in this motor learning process: an initial cognitive stage, where the learner consciously thinks through each individual step quite deliberately, followed by an associative stage, where movements become noticeably smoother and errors decrease, and finally an autonomous stage, where the movement becomes largely automatic and requires minimal ongoing conscious attention." },
    { speaker: "Lecturer", text: "Interestingly, motor memories formed this way appear to be remarkably durable and long-lasting, often persisting for years or even decades with comparatively little practice needed to maintain the underlying skill, unlike many other, more purely factual types of memory, which tend to fade considerably more readily without regular review." },
    { speaker: "Lecturer", text: "This durability likely explains why activities like cycling or swimming, once genuinely mastered in childhood, can often be performed reasonably well even after many years without any significant further practice." },
    { speaker: "Lecturer", text: "Sleep also appears to play a genuinely significant, well-documented role in effectively consolidating newly acquired motor skills, with several studies specifically showing measurable performance improvements after a period of sleep, even entirely without any additional further practice occurring in between sessions." },
    { speaker: "Lecturer", text: "Understanding these underlying mechanisms has genuinely practical applications for athletic training, physical rehabilitation following injury, and skill acquisition more broadly across numerous different practical fields and contexts." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: How Motor Skills Are Learned",
      summaryTemplate: "What is commonly called muscle memory is more accurately described as motor (31)______, occurring in the brain rather than the muscles. This process involves the (32)______, which coordinates movement timing and accuracy, and the basal ganglia, which forms habitual movements. Repeated practice strengthens neural (33)______ through a process called synaptic plasticity. There are three stages of motor learning: an initial (34)______ stage, an associative stage, and finally an autonomous stage. Motor memories are remarkably (35)______, often persisting for years with little practice needed. This explains why skills like (36)______ can be performed well even after years without practice. (37)______ plays a significant role in consolidating newly acquired motor skills. Studies show performance improvements after a period of (38)______, even without additional practice. Understanding these mechanisms has applications for athletic (39)______ and physical rehabilitation. It is also relevant to skill (40)______ more broadly.",
      questions: [
        { id: "t25s4q31", number: 31, acceptableAnswers: ["learning"] },
        { id: "t25s4q32", number: 32, acceptableAnswers: ["cerebellum"] },
        { id: "t25s4q33", number: 33, acceptableAnswers: ["pathways"] },
        { id: "t25s4q34", number: 34, acceptableAnswers: ["cognitive"] },
        { id: "t25s4q35", number: 35, acceptableAnswers: ["durable"] },
        { id: "t25s4q36", number: 36, acceptableAnswers: ["cycling", "swimming"] },
        { id: "t25s4q37", number: 37, acceptableAnswers: ["sleep"] },
        { id: "t25s4q38", number: 38, acceptableAnswers: ["sleep"] },
        { id: "t25s4q39", number: 39, acceptableAnswers: ["training"] },
        { id: "t25s4q40", number: 40, acceptableAnswers: ["acquisition"] },
      ],
    },
  ],
};

const LISTENING_TEST_25 = { id: "ltest-25", number: 25, sections: [T25_S1, T25_S2, T25_S3, T25_S4] };

/* ============================================================
   DATA: LISTENING TEST 26
   ============================================================ */
const T26_S1 = {
  id: "lt26-s1",
  sectionNumber: 1,
  title: "Enquiring About a House Cleaning Service",
  context: "A woman phones a cleaning company to set up a regular cleaning service for her flat.",
  speakers: ["Coordinator", "Caller"],
  turns: [
    { speaker: "Coordinator", text: "Good afternoon, SparkleClean Services, this is Nadia." },
    { speaker: "Caller", text: "Hi, I'd like to enquire about a regular cleaning service for my flat." },
    { speaker: "Coordinator", text: "Sure, how many bedrooms does your flat have?" },
    { speaker: "Caller", text: "It's a two-bedroom flat." },
    { speaker: "Coordinator", text: "Got it, and how often were you thinking, weekly, fortnightly, or something else?" },
    { speaker: "Caller", text: "I think weekly would suit us best." },
    { speaker: "Coordinator", text: "For a two-bedroom flat, a weekly clean is twenty-eight pounds per visit, and that covers general cleaning, kitchen, and bathrooms." },
    { speaker: "Caller", text: "Does that include things like oven cleaning, or is that separate?" },
    { speaker: "Coordinator", text: "Oven cleaning is a separate deep-clean service, an additional twenty pounds, and we'd recommend that roughly every three months rather than weekly." },
    { speaker: "Caller", text: "That makes sense, let's add that every three months then." },
    { speaker: "Coordinator", text: "No problem, I'll note that as a recurring quarterly add-on. Do you have any specific products you'd like used, or are our standard products fine?" },
    { speaker: "Caller", text: "Standard products are fine, though I should mention I have a cat, so please avoid anything with a strong scent if possible." },
    { speaker: "Coordinator", text: "Noted, I'll flag that for the cleaner assigned to you." },
    { speaker: "Caller", text: "Thank you. Do I need to be home during the cleaning?" },
    { speaker: "Coordinator", text: "Not necessarily, many of our clients provide a spare key or entry code, though that's entirely your choice." },
    { speaker: "Caller", text: "I think I'll provide a spare key actually, that's easier for my schedule." },
    { speaker: "Coordinator", text: "That's fine, we can arrange secure key handling as part of setup. What day would work best for the weekly visit?" },
    { speaker: "Caller", text: "Wednesdays would be ideal." },
    { speaker: "Coordinator", text: "We can do that. Could I take your name to set up the account? It's Yasmin Sinclair, that's S-I-N-C-L-A-I-R." },
    { speaker: "Coordinator", text: "Thank you, Yasmin, and a contact number please?" },
    { speaker: "Caller", text: "It's oh seven nine two, four four, one seven zero six." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "CLEANING SERVICE ENQUIRY FORM",
      questions: [
        { id: "t26s1q1", number: 1, prompt: "Flat size:", acceptableAnswers: ["two-bedroom", "2-bedroom"] },
        { id: "t26s1q2", number: 2, prompt: "Cleaning frequency chosen:", acceptableAnswers: ["weekly"] },
        { id: "t26s1q3", number: 3, prompt: "Weekly clean cost: £", acceptableAnswers: ["28", "twenty-eight"] },
        { id: "t26s1q4", number: 4, prompt: "Extra cost for oven cleaning: £", acceptableAnswers: ["20", "twenty"] },
        { id: "t26s1q5", number: 5, prompt: "Recommended oven cleaning frequency: every", acceptableAnswers: ["3 months", "three months"] },
        { id: "t26s1q6", number: 6, prompt: "Pet to be aware of:", acceptableAnswers: ["a cat", "cat"] },
        { id: "t26s1q7", number: 7, prompt: "Product requirement due to pet: avoid strong", acceptableAnswers: ["scent"] },
        { id: "t26s1q8", number: 8, prompt: "Access method chosen:", acceptableAnswers: ["a spare key", "spare key"] },
        { id: "t26s1q9", number: 9, prompt: "Weekly visit day:", acceptableAnswers: ["wednesday"] },
        { id: "t26s1q10", number: 10, prompt: "Customer surname:", acceptableAnswers: ["sinclair"] },
      ],
    },
  ],
};

const T26_S2 = {
  id: "lt26-s2",
  sectionNumber: 2,
  title: "Introduction to an Indoor Climbing Centre",
  context: "A speaker introduces new visitors to the areas and rules of an indoor climbing centre.",
  speakers: ["Speaker"],
  turns: [
    { speaker: "Speaker", text: "Welcome to Vertex Climbing Centre, thanks for coming to today's induction session before your first climb." },
    { speaker: "Speaker", text: "The centre has three main climbing areas. The bouldering area, near the entrance, has no ropes, since walls there are lower and mats cushion any falls." },
    { speaker: "Speaker", text: "Further in, our lead climbing area has taller walls requiring ropes and harnesses, suited to more experienced climbers who've completed our lead climbing assessment." },
    { speaker: "Speaker", text: "We also have an auto-belay area, where ropes are attached to an automatic mechanism, which is a great option for beginners climbing without an experienced partner." },
    { speaker: "Speaker", text: "For complete beginners, we require a short thirty minute induction session before your first visit, covering basic safety and equipment use, and that's included free with your first visit." },
    { speaker: "Speaker", text: "Standard entry, after your induction, is fourteen pounds for a full session, with no time limit on how long you stay." },
    { speaker: "Speaker", text: "Equipment hire, including harness and climbing shoes, is an additional six pounds if you don't have your own." },
    { speaker: "Speaker", text: "We also offer a monthly membership at fifty-five pounds, which includes unlimited entry and equipment hire included at no extra charge." },
    { speaker: "Speaker", text: "The centre is open seven days a week, nine until ten on weekdays, and nine until eight on weekends." },
    { speaker: "Speaker", text: "Finally, please note that children under sixteen must always be accompanied by a supervising adult throughout their entire visit, regardless of the specific climbing area being used." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which area does each statement describe?",
      options: [
        { letter: "A", label: "Bouldering area" },
        { letter: "B", label: "Lead climbing area" },
        { letter: "C", label: "Auto-belay area" },
      ],
      questions: [
        { id: "t26s2q11", number: 11, prompt: "No ropes required", correctAnswer: "A" },
        { id: "t26s2q12", number: 12, prompt: "Requires a completed assessment", correctAnswer: "B" },
        { id: "t26s2q13", number: 13, prompt: "Suited to beginners without a partner", correctAnswer: "C" },
        { id: "t26s2q14", number: 14, prompt: "Uses mats to cushion falls", correctAnswer: "A" },
        { id: "t26s2q15", number: 15, prompt: "Requires harnesses", correctAnswer: "B" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t26s2q16", number: 16, prompt: "How long is the beginner induction session?", options: ["15 minutes", "30 minutes", "45 minutes", "1 hour"], correctAnswer: "30 minutes" },
        { id: "t26s2q17", number: 17, prompt: "How much is standard entry after induction?", options: ["£10", "£12", "£14", "£18"], correctAnswer: "£14" },
        { id: "t26s2q18", number: 18, prompt: "How much is equipment hire?", options: ["£4", "£6", "£8", "£10"], correctAnswer: "£6" },
        { id: "t26s2q19", number: 19, prompt: "How much is monthly membership?", options: ["£45", "£50", "£55", "£60"], correctAnswer: "£55" },
        { id: "t26s2q20", number: 20, prompt: "What are weekend opening hours?", options: ["9-6", "9-8", "10-8", "9-10"], correctAnswer: "9-8" },
      ],
    },
  ],
};

const T26_S3 = {
  id: "lt26-s3",
  sectionNumber: 3,
  title: "Discussing a Study Abroad Exchange Application",
  context: "Two students, Rania and Jack, discuss applying for a study abroad exchange programme.",
  speakers: ["Rania", "Jack"],
  turns: [
    { speaker: "Rania", text: "Jack, have you decided whether you're applying for the study abroad exchange next year?" },
    { speaker: "Jack", text: "I'm still weighing it up, mainly worried about how it affects my final grades and timeline." },
    { speaker: "Rania", text: "That's a fair concern. I looked into it and apparently exchange grades are converted, not directly counted toward your final degree classification." },
    { speaker: "Jack", text: "Oh, that's actually reassuring, I hadn't realised that." },
    { speaker: "Rania", text: "Yeah, though you do still need to pass everything to progress, it just doesn't affect your final classification numerically." },
    { speaker: "Jack", text: "That changes things for me actually. Which countries are you considering?" },
    { speaker: "Rania", text: "I'm mainly looking at Germany or the Netherlands, both have strong programmes in my specific subject area." },
    { speaker: "Jack", text: "I hadn't thought about language requirements, do you need to already speak the local language?" },
    { speaker: "Rania", text: "For most programmes, no, they offer courses taught in English, though obviously learning some basics helps with daily life there." },
    { speaker: "Jack", text: "That's good to know, my German is genuinely non-existent currently." },
    { speaker: "Rania", text: "Mine too, honestly, but I'm not too worried about that specifically. Have you checked the application deadline?" },
    { speaker: "Jack", text: "Not yet, when is it?" },
    { speaker: "Rania", text: "It's the fifteenth of next month, earlier than I expected, so we shouldn't leave it too long to actually decide." },
    { speaker: "Jack", text: "I'll need to think it over this week then and decide properly." },
    { speaker: "Rania", text: "Definitely worth deciding soon, since you also need two academic references, which can take time to arrange with your specific tutors." },
    { speaker: "Jack", text: "Good point, I'll message my personal tutor today just in case, even before finalising my full decision." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t26s3q21", number: 21, prompt: "What was Jack initially worried about?", options: ["cost", "how it affects his final grades and timeline", "missing his friends", "visa requirements"], correctAnswer: "how it affects his final grades and timeline" },
        { id: "t26s3q22", number: 22, prompt: "What does Rania say about exchange grades?", options: ["they count fully toward final classification", "they are converted and don't count numerically toward classification", "they don't matter at all", "they replace all other grades"], correctAnswer: "they are converted and don't count numerically toward classification" },
        { id: "t26s3q23", number: 23, prompt: "Which countries is Rania considering?", options: ["France and Spain", "Germany and the Netherlands", "Italy and Portugal", "Sweden and Norway"], correctAnswer: "Germany and the Netherlands" },
        { id: "t26s3q24", number: 24, prompt: "What language requirement does Rania mention?", options: ["fluency required", "most programmes are taught in English", "only local language accepted", "no language support offered"], correctAnswer: "most programmes are taught in English" },
        { id: "t26s3q25", number: 25, prompt: "When is the application deadline?", options: ["the 5th of next month", "the 15th of next month", "the end of term", "the 20th of this month"], correctAnswer: "the 15th of next month" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t26s3q26", number: 26, prompt: "What must Jack do to progress, even though grades don't count toward classification?", acceptableAnswers: ["pass everything"] },
        { id: "t26s3q27", number: 27, prompt: "What does Rania say helps with daily life abroad, even if not required?", acceptableAnswers: ["learning some basics", "learning the language basics"] },
        { id: "t26s3q28", number: 28, prompt: "How many academic references are needed?", acceptableAnswers: ["two", "2"] },
        { id: "t26s3q29", number: 29, prompt: "Who does Jack decide to message today?", acceptableAnswers: ["his personal tutor", "personal tutor"] },
        { id: "t26s3q30", number: 30, prompt: "What does Jack still need to do this week?", acceptableAnswers: ["think it over", "decide"] },
      ],
    },
  ],
};

const T26_S4 = {
  id: "lt26-s4",
  sectionNumber: 4,
  title: "The Science of Geothermal Energy",
  context: "A lecturer explains how geothermal power plants harness the Earth's internal heat.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture examines geothermal energy, a renewable energy source that harnesses heat naturally generated within the Earth itself." },
    { speaker: "Lecturer", text: "The Earth's internal heat originates from two primary sources: residual heat left over from the planet's original formation, and ongoing heat generated by the natural radioactive decay of certain elements deep within the Earth's core and mantle." },
    { speaker: "Lecturer", text: "This internal heat creates a natural temperature gradient, meaning temperature increases steadily and predictably with increasing depth below the Earth's surface, a relationship geologists refer to as the geothermal gradient." },
    { speaker: "Lecturer", text: "Geothermal power plants harness this heat primarily by extracting naturally heated water or steam from underground reservoirs, using it to directly drive turbines that generate electricity." },
    { speaker: "Lecturer", text: "There are three main types of geothermal power plants. Dry steam plants use steam directly from underground reservoirs, and represent the oldest and simplest geothermal technology, though naturally suitable underground sites are relatively rare." },
    { speaker: "Lecturer", text: "Flash steam plants, the most common type currently in operation worldwide, pump high-pressure hot water up from underground, which then rapidly vaporises, or flashes, into steam as the pressure decreases at the surface." },
    { speaker: "Lecturer", text: "Binary cycle plants use a different approach, transferring heat from underground water to a completely separate secondary fluid with a considerably lower boiling point, allowing this technology to be used even at lower underground temperatures than the other two methods require." },
    { speaker: "Lecturer", text: "Geothermal energy offers several genuine advantages over other renewable sources: unlike solar or wind power, it provides consistent, continuous baseload power output regardless of weather conditions or time of day." },
    { speaker: "Lecturer", text: "However, suitable geothermal sites are geographically limited, generally concentrated in regions with significant volcanic or otherwise elevated underlying geological activity, such as Iceland, parts of the western United States, and New Zealand." },
    { speaker: "Lecturer", text: "Emerging technologies, including what's called enhanced geothermal systems, aim to meaningfully expand geothermal energy's practical geographic reach by artificially creating underground reservoirs in areas that otherwise lack naturally suitable hot water resources." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: Harnessing Geothermal Energy",
      summaryTemplate: "The Earth's internal heat comes from residual heat from formation and ongoing (31)______ decay of certain elements. Temperature increases with depth, a relationship called the geothermal (32)______. Geothermal plants extract heated water or steam to drive (33)______ and generate electricity. Dry (34)______ plants are the oldest and simplest type, but suitable sites are rare. (35)______ steam plants are the most common type, using high-pressure water that vaporises at the surface. (36)______ cycle plants transfer heat to a separate fluid with a lower boiling point. Geothermal energy provides consistent (37)______ power regardless of weather conditions. Suitable sites are concentrated in regions with volcanic (38)______, such as Iceland and New Zealand. (39)______ geothermal systems aim to expand geothermal energy's reach by creating artificial underground reservoirs. This technology could be used in areas lacking natural hot water (40)______.",
      questions: [
        { id: "t26s4q31", number: 31, acceptableAnswers: ["radioactive"] },
        { id: "t26s4q32", number: 32, acceptableAnswers: ["gradient"] },
        { id: "t26s4q33", number: 33, acceptableAnswers: ["turbines"] },
        { id: "t26s4q34", number: 34, acceptableAnswers: ["steam"] },
        { id: "t26s4q35", number: 35, acceptableAnswers: ["flash"] },
        { id: "t26s4q36", number: 36, acceptableAnswers: ["binary"] },
        { id: "t26s4q37", number: 37, acceptableAnswers: ["baseload"] },
        { id: "t26s4q38", number: 38, acceptableAnswers: ["activity"] },
        { id: "t26s4q39", number: 39, acceptableAnswers: ["enhanced"] },
        { id: "t26s4q40", number: 40, acceptableAnswers: ["resources"] },
      ],
    },
  ],
};

const LISTENING_TEST_26 = { id: "ltest-26", number: 26, sections: [T26_S1, T26_S2, T26_S3, T26_S4] };

/* ============================================================
   DATA: LISTENING TEST 27
   ============================================================ */
const T27_S1 = {
  id: "lt27-s1",
  sectionNumber: 1,
  title: "Registering for Swimming Lessons",
  context: "A parent phones a swimming school to register her daughter for beginner lessons.",
  speakers: ["Coordinator", "Caller"],
  turns: [
    { speaker: "Coordinator", text: "Good morning, Aqua Fit Swimming School, this is Holly." },
    { speaker: "Caller", text: "Hi, I'd like to sign my daughter up for swimming lessons." },
    { speaker: "Coordinator", text: "Sure, how old is she, and can she swim at all currently?" },
    { speaker: "Caller", text: "She's six, and she can't really swim yet, just paddle a little with armbands." },
    { speaker: "Coordinator", text: "Perfect, that puts her in our Beginners group. Classes run every Saturday morning, at ten o'clock." },
    { speaker: "Caller", text: "How long is each lesson?" },
    { speaker: "Coordinator", text: "Thirty minutes per lesson, and the course runs for ten weeks total." },
    { speaker: "Caller", text: "How much does that cost?" },
    { speaker: "Coordinator", text: "It's eighty pounds for the full ten weeks, which works out cheaper than paying per lesson individually." },
    { speaker: "Caller", text: "That sounds reasonable. Does she need her own swimming costume and goggles, or is anything provided?" },
    { speaker: "Coordinator", text: "She'll need her own costume, but we can provide goggles for a small additional fee if needed, three pounds for the course." },
    { speaker: "Caller", text: "Let's add goggles, that's easier for us." },
    { speaker: "Coordinator", text: "No problem. Parents are welcome to watch from our poolside viewing area, we actually encourage it for younger children especially." },
    { speaker: "Caller", text: "That's reassuring, she can be a bit nervous around new activities." },
    { speaker: "Coordinator", text: "Completely understandable, our instructors are very experienced with nervous beginners specifically. When would you like to start?" },
    { speaker: "Caller", text: "As soon as possible really." },
    { speaker: "Coordinator", text: "We have space starting this coming Saturday actually." },
    { speaker: "Caller", text: "Perfect, let's do that. Could I give you her details? Her name is Poppy Ahern, that's A-H-E-R-N." },
    { speaker: "Coordinator", text: "Thank you. And a contact number for yourself?" },
    { speaker: "Caller", text: "It's oh seven eight four, six six, three one two five." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "SWIMMING LESSON REGISTRATION FORM",
      questions: [
        { id: "t27s1q1", number: 1, prompt: "Child's age:", acceptableAnswers: ["6", "six"] },
        { id: "t27s1q2", number: 2, prompt: "Group assigned:", acceptableAnswers: ["beginners"] },
        { id: "t27s1q3", number: 3, prompt: "Class day and time: Saturdays at", acceptableAnswers: ["10am", "ten"] },
        { id: "t27s1q4", number: 4, prompt: "Lesson length:", acceptableAnswers: ["30 minutes", "thirty minutes"] },
        { id: "t27s1q5", number: 5, prompt: "Course length:", acceptableAnswers: ["10 weeks", "ten weeks"] },
        { id: "t27s1q6", number: 6, prompt: "Course cost: £", acceptableAnswers: ["80", "eighty"] },
        { id: "t27s1q7", number: 7, prompt: "Extra item added:", acceptableAnswers: ["goggles"] },
        { id: "t27s1q8", number: 8, prompt: "Cost for goggles: £", acceptableAnswers: ["3", "three"] },
        { id: "t27s1q9", number: 9, prompt: "Where parents can watch from: the", acceptableAnswers: ["poolside viewing area", "poolside area"] },
        { id: "t27s1q10", number: 10, prompt: "Child's surname:", acceptableAnswers: ["ahern"] },
      ],
    },
  ],
};

const T27_S2 = {
  id: "lt27-s2",
  sectionNumber: 2,
  title: "A City's Public Transport System",
  context: "A speaker explains how to use a city's bus, tram, and underground network.",
  speakers: ["Speaker"],
  turns: [
    { speaker: "Speaker", text: "Good afternoon everyone, thank you for attending this information session about using our city's public transport network." },
    { speaker: "Speaker", text: "The network consists of three main types of transport: buses, trams, and a single underground line connecting the city centre to the airport." },
    { speaker: "Speaker", text: "Buses cover the widest area, running throughout the city and into surrounding suburbs, with services roughly every ten minutes on most major routes during peak hours." },
    { speaker: "Speaker", text: "Trams operate on a more limited network, covering the city centre and a handful of key routes toward the university and main hospital." },
    { speaker: "Speaker", text: "The underground line runs every fifteen minutes and is generally the fastest option specifically for reaching the airport, taking about twenty-five minutes from the central station." },
    { speaker: "Speaker", text: "For payment, we use a single contactless card system, called the CityPass, which works across all three modes of transport, buses, trams, and the underground alike." },
    { speaker: "Speaker", text: "A single CityPass journey costs two pounds twenty, though there's a daily cap of six pounds fifty, meaning you'll never pay more than that regardless of how many journeys you take in one day." },
    { speaker: "Speaker", text: "Students and those over sixty-five are eligible for a discounted CityPass, offering thirty percent off standard fares, provided you register with valid proof of eligibility first." },
    { speaker: "Speaker", text: "Real-time arrival information is available through our free app, which also allows you to top up your CityPass balance directly from your phone." },
    { speaker: "Speaker", text: "Finally, please note that while buses and trams operate throughout the day and into the evening, the underground line currently closes earlier, at eleven pm, so plan your return journey accordingly if relying on it late at night." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t27s2q11", number: 11, prompt: "How many main types of transport does the network have?", options: ["2", "3", "4", "5"], correctAnswer: "3" },
        { id: "t27s2q12", number: 12, prompt: "How often do buses run on major routes during peak hours?", options: ["every 5 minutes", "every 10 minutes", "every 15 minutes", "every 20 minutes"], correctAnswer: "every 10 minutes" },
        { id: "t27s2q13", number: 13, prompt: "What does the tram network mainly cover?", options: ["only the city centre", "city centre and routes to university and hospital", "only suburbs", "the whole city"], correctAnswer: "city centre and routes to university and hospital" },
        { id: "t27s2q14", number: 14, prompt: "How long does the underground take to reach the airport?", options: ["15 minutes", "20 minutes", "25 minutes", "35 minutes"], correctAnswer: "25 minutes" },
        { id: "t27s2q15", number: 15, prompt: "What discount do students receive?", options: ["10%", "20%", "30%", "50%"], correctAnswer: "30%" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t27s2q16", number: 16, prompt: "Payment card system name:", acceptableAnswers: ["citypass"] },
        { id: "t27s2q17", number: 17, prompt: "Single journey cost: £", acceptableAnswers: ["2.20"] },
        { id: "t27s2q18", number: 18, prompt: "Daily fare cap: £", acceptableAnswers: ["6.50"] },
        { id: "t27s2q19", number: 19, prompt: "The app can also be used to top up your", acceptableAnswers: ["balance", "citypass balance"] },
        { id: "t27s2q20", number: 20, prompt: "Underground closing time:", acceptableAnswers: ["11pm", "eleven"] },
      ],
    },
  ],
};

const T27_S3 = {
  id: "lt27-s3",
  sectionNumber: 3,
  title: "Planning a First-Year Mentoring Scheme",
  context: "Two students, Harriet and Kwame, plan a peer mentoring scheme for incoming first-years.",
  speakers: ["Harriet", "Kwame"],
  turns: [
    { speaker: "Harriet", text: "Kwame, the student union wants us to help set up a peer mentoring scheme for incoming first-years." },
    { speaker: "Kwame", text: "Sounds like a good project. Have you thought about how mentors and mentees should be matched?" },
    { speaker: "Harriet", text: "I was thinking based on subject area mainly, so mentors can give genuinely relevant academic advice too." },
    { speaker: "Kwame", text: "That makes sense, though maybe we should also consider matching based on shared interests outside academics, not just subject." },
    { speaker: "Harriet", text: "That's a good addition actually, it might help with the social side too, not just academic support." },
    { speaker: "Kwame", text: "Exactly. How many mentees should each mentor be responsible for, do you think?" },
    { speaker: "Harriet", text: "Maybe three or four, enough to make a difference without it becoming overwhelming for the mentor themselves." },
    { speaker: "Kwame", text: "Sounds reasonable. Should mentors receive any specific training before starting?" },
    { speaker: "Harriet", text: "Definitely, I think a short session covering listening skills and where to signpost students for additional support would be valuable." },
    { speaker: "Kwame", text: "Good idea, I can help put together some training materials for that session." },
    { speaker: "Harriet", text: "Thanks, that would help a lot. How should we recruit mentors in the first place?" },
    { speaker: "Kwame", text: "Maybe an email to current second and third years, plus posters around the main academic buildings." },
    { speaker: "Harriet", text: "I'll draft the recruitment email, if you're happy handling the posters." },
    { speaker: "Kwame", text: "That works for me. When should the whole scheme actually launch?" },
    { speaker: "Harriet", text: "I think the second week of term would work well, giving new students a little time to settle in first before being matched." },
    { speaker: "Kwame", text: "Agreed. Should we also arrange a group social event early on, to help mentors and mentees meet in person initially?" },
    { speaker: "Harriet", text: "Yes, that's a great idea, I'll look into booking a room for that." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t27s3q21", number: 21, prompt: "What is the main matching criterion Harriet suggests?", options: ["year of study", "subject area", "location", "age"], correctAnswer: "subject area" },
        { id: "t27s3q22", number: 22, prompt: "What additional matching factor does Kwame suggest?", options: ["personality type", "shared interests outside academics", "grades", "hometown"], correctAnswer: "shared interests outside academics" },
        { id: "t27s3q23", number: 23, prompt: "How many mentees will each mentor be responsible for?", options: ["one or two", "three or four", "five or six", "as many as possible"], correctAnswer: "three or four" },
        { id: "t27s3q24", number: 24, prompt: "What will mentor training cover?", options: ["only academic content", "listening skills and signposting for support", "only social activities", "exam techniques"], correctAnswer: "listening skills and signposting for support" },
        { id: "t27s3q25", number: 25, prompt: "When will the scheme launch?", options: ["first week of term", "second week of term", "end of term", "before term starts"], correctAnswer: "second week of term" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t27s3q26", number: 26, prompt: "What two recruitment methods do they plan to use?", acceptableAnswers: ["email and posters"] },
        { id: "t27s3q27", number: 27, prompt: "Who will draft the recruitment email?", acceptableAnswers: ["harriet"] },
        { id: "t27s3q28", number: 28, prompt: "Who will handle the posters?", acceptableAnswers: ["kwame"] },
        { id: "t27s3q29", number: 29, prompt: "What will Kwame help put together?", acceptableAnswers: ["training materials"] },
        { id: "t27s3q30", number: 30, prompt: "What will help mentors and mentees meet initially?", acceptableAnswers: ["a group social event", "a social event"] },
      ],
    },
  ],
};

const T27_S4 = {
  id: "lt27-s4",
  sectionNumber: 4,
  title: "The Sociology of Remote Work Culture",
  context: "A lecturer discusses how remote work reshapes social relationships and boundaries.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture examines the sociology of remote work, a working pattern that expanded dramatically in recent years and continues reshaping workplace culture." },
    { speaker: "Lecturer", text: "While remote work existed in limited forms well before recent widespread adoption, its scale and normalisation accelerated dramatically, prompting sociologists to closely study its broader social and organisational effects." },
    { speaker: "Lecturer", text: "One significant area of research concerns how remote work affects workplace relationships and organisational culture, since much informal workplace bonding traditionally occurred through incidental physical proximity, shared physical spaces, and spontaneous unplanned conversation." },
    { speaker: "Lecturer", text: "Some researchers have expressed genuine concern that remote work may weaken these informal social bonds over time, potentially reducing employees' sense of organisational belonging and making meaningful spontaneous collaboration between colleagues noticeably less frequent." },
    { speaker: "Lecturer", text: "However, other researchers push back against overly simplistic narratives, pointing out that remote work can simultaneously expand employees' effective social networks in different ways, since geographic constraints on collaboration are considerably reduced, potentially enabling connections that wouldn't have been practically possible under traditional in-office arrangements." },
    { speaker: "Lecturer", text: "Remote work also raises genuinely interesting sociological questions regarding the blurring of boundaries between traditionally separate professional and personal domains, since work and home physically occupy the exact same space rather than being clearly geographically separated as before." },
    { speaker: "Lecturer", text: "Some researchers describe this blurring using the concept of boundary work, the ongoing effort individuals make to actively establish and consistently maintain clear psychological and practical boundaries between work and personal life when physically working from home." },
    { speaker: "Lecturer", text: "Research suggests that individuals who successfully establish clear routines, dedicated physical workspaces, and consistent, well-defined working hours tend to report meaningfully better overall wellbeing than those who allow work and home life to blend together without any clear separation." },
    { speaker: "Lecturer", text: "Remote work also carries significant implications for broader social and economic inequality; not all jobs can plausibly be performed remotely, meaning remote work access itself frequently correlates strongly with existing occupational status, income level, and broader socioeconomic factors." },
    { speaker: "Lecturer", text: "Sociologists continue actively studying these evolving dynamics, particularly as many organisations increasingly settle into hybrid arrangements combining both remote and in-person work, rather than adopting either fully remote or fully traditional in-office models exclusively." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: Remote Work and Social Life",
      summaryTemplate: "Remote work's scale and (31)______ accelerated dramatically in recent years. Much informal workplace bonding traditionally occurred through physical (32)______ and spontaneous conversation. Some researchers worry remote work may weaken informal social (33)______ over time. Other researchers argue remote work can expand employees' social (34)______ by reducing geographic constraints on collaboration. Remote work blurs boundaries between professional and personal (35)______, since work and home occupy the same space. This is described using the concept of boundary (36)______, the effort to maintain clear separation between work and home. Establishing clear (37)______ and dedicated workspaces is linked to better overall wellbeing. Remote work access often correlates with existing occupational (38)______ and income level. Not all jobs can be performed (39)______. Many organisations are now settling into (40)______ arrangements combining remote and in-person work.",
      questions: [
        { id: "t27s4q31", number: 31, acceptableAnswers: ["normalisation", "normalization"] },
        { id: "t27s4q32", number: 32, acceptableAnswers: ["proximity"] },
        { id: "t27s4q33", number: 33, acceptableAnswers: ["bonds"] },
        { id: "t27s4q34", number: 34, acceptableAnswers: ["networks"] },
        { id: "t27s4q35", number: 35, acceptableAnswers: ["domains", "life"] },
        { id: "t27s4q36", number: 36, acceptableAnswers: ["work"] },
        { id: "t27s4q37", number: 37, acceptableAnswers: ["routines"] },
        { id: "t27s4q38", number: 38, acceptableAnswers: ["status"] },
        { id: "t27s4q39", number: 39, acceptableAnswers: ["remotely"] },
        { id: "t27s4q40", number: 40, acceptableAnswers: ["hybrid"] },
      ],
    },
  ],
};

const LISTENING_TEST_27 = { id: "ltest-27", number: 27, sections: [T27_S1, T27_S2, T27_S3, T27_S4] };

/* ============================================================
   DATA: LISTENING TEST 28
   ============================================================ */
const T28_S1 = {
  id: "lt28-s1",
  sectionNumber: 1,
  title: "Booking Driving Lessons",
  context: "A man phones a driving school to book his first driving lessons.",
  speakers: ["Instructor", "Caller"],
  turns: [
    { speaker: "Instructor", text: "Hello, DriveSmart Driving School, this is Colin." },
    { speaker: "Caller", text: "Hi, I'd like to book some driving lessons, I'm a complete beginner." },
    { speaker: "Instructor", text: "Great, welcome. Do you already have a provisional licence?" },
    { speaker: "Caller", text: "Yes, I got that a few weeks ago." },
    { speaker: "Instructor", text: "Perfect, that's all you need to get started. Lessons are usually one hour or two hours, would you prefer to start with shorter or longer sessions?" },
    { speaker: "Caller", text: "I think one hour to begin with, I don't want to overwhelm myself." },
    { speaker: "Instructor", text: "Sensible choice. One hour lessons are thirty-two pounds each." },
    { speaker: "Caller", text: "How many lessons would you typically recommend before taking the test?" },
    { speaker: "Instructor", text: "It varies a lot by person, but on average around forty-five hours of lessons, combined with some private practice if you have access to a car." },
    { speaker: "Caller", text: "That's helpful context, thank you. Do you offer a block booking discount?" },
    { speaker: "Instructor", text: "Yes, if you book ten lessons upfront, it works out to twenty-nine pounds per lesson instead of thirty-two." },
    { speaker: "Caller", text: "That sounds worth it, let's do a block of ten then." },
    { speaker: "Instructor", text: "Great choice. What days generally work best for you?" },
    { speaker: "Caller", text: "Weekday evenings mostly, after six." },
    { speaker: "Instructor", text: "I have a regular Tuesday evening slot at six thirty, would that work weekly?" },
    { speaker: "Caller", text: "That works perfectly." },
    { speaker: "Instructor", text: "Great, I'll pencil that in going forward. Could I take your name? It's Adam Wren, that's W-R-E-N." },
    { speaker: "Instructor", text: "Thank you, Adam, and a contact number please?" },
    { speaker: "Caller", text: "It's oh seven eight eight, five five, three zero four two." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "DRIVING LESSON BOOKING FORM",
      questions: [
        { id: "t28s1q1", number: 1, prompt: "Type of licence caller has:", acceptableAnswers: ["provisional", "provisional licence"] },
        { id: "t28s1q2", number: 2, prompt: "Lesson length chosen:", acceptableAnswers: ["1 hour", "one hour"] },
        { id: "t28s1q3", number: 3, prompt: "Cost of a single one-hour lesson: £", acceptableAnswers: ["32", "thirty-two"] },
        { id: "t28s1q4", number: 4, prompt: "Average recommended hours before test:", acceptableAnswers: ["45", "forty-five"] },
        { id: "t28s1q5", number: 5, prompt: "Number of lessons in the block booking:", acceptableAnswers: ["10", "ten"] },
        { id: "t28s1q6", number: 6, prompt: "Block booking price per lesson: £", acceptableAnswers: ["29", "twenty-nine"] },
        { id: "t28s1q7", number: 7, prompt: "Preferred lesson time: weekday evenings, after", acceptableAnswers: ["6", "six"] },
        { id: "t28s1q8", number: 8, prompt: "Regular slot day:", acceptableAnswers: ["tuesday"] },
        { id: "t28s1q9", number: 9, prompt: "Regular slot time:", acceptableAnswers: ["6:30pm", "six thirty"] },
        { id: "t28s1q10", number: 10, prompt: "Customer surname:", acceptableAnswers: ["wren"] },
      ],
    },
  ],
};

const T28_S2 = {
  id: "lt28-s2",
  sectionNumber: 2,
  title: "Introduction to an Ice Skating Rink",
  context: "A staff member introduces new visitors to the sessions and rules of an ice skating rink.",
  speakers: ["Speaker"],
  turns: [
    { speaker: "Speaker", text: "Welcome to Frostline Ice Rink, thanks for coming to today's induction before your first session." },
    { speaker: "Speaker", text: "The rink itself is Olympic sized, and we operate several different session types throughout the week." },
    { speaker: "Speaker", text: "Public skating sessions run most afternoons and evenings, generally lasting ninety minutes each, with a short break in between for ice resurfacing." },
    { speaker: "Speaker", text: "We also run a dedicated beginners session on Sunday mornings, which includes basic instruction and is deliberately quieter than our general public sessions." },
    { speaker: "Speaker", text: "For more advanced skaters, Friday evenings are reserved specifically for our figure skating club members only." },
    { speaker: "Speaker", text: "Skate hire is available at the rink side, five pounds for adult sizes and three pounds fifty for children's sizes." },
    { speaker: "Speaker", text: "General admission for a public session is nine pounds fifty for adults, and seven pounds for children under sixteen." },
    { speaker: "Speaker", text: "We strongly recommend gloves for all skaters, and helmets are available free of charge for children under eight, though not compulsory for older skaters." },
    { speaker: "Speaker", text: "The rink café overlooks the ice, so you're welcome to watch friends or family skate while enjoying a hot drink." },
    { speaker: "Speaker", text: "Finally, please note that food and drink are not permitted on the ice itself, only in the designated café and seating areas around the rink." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t28s2q11", number: 11, prompt: "How long does a public skating session usually last?", options: ["60 minutes", "90 minutes", "120 minutes", "45 minutes"], correctAnswer: "90 minutes" },
        { id: "t28s2q12", number: 12, prompt: "When is the dedicated beginners session?", options: ["Saturday afternoon", "Sunday morning", "Monday evening", "Friday morning"], correctAnswer: "Sunday morning" },
        { id: "t28s2q13", number: 13, prompt: "Who are Friday evening sessions reserved for?", options: ["beginners", "families", "figure skating club members", "school groups"], correctAnswer: "figure skating club members" },
        { id: "t28s2q14", number: 14, prompt: "How much is adult skate hire?", options: ["£3", "£4", "£5", "£6"], correctAnswer: "£5" },
        { id: "t28s2q15", number: 15, prompt: "What is adult admission for a public session?", options: ["£7", "£8.50", "£9.50", "£11"], correctAnswer: "£9.50" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t28s2q16", number: 16, prompt: "What is strongly recommended for all skaters:", acceptableAnswers: ["gloves"] },
        { id: "t28s2q17", number: 17, prompt: "Free helmets are provided for children under:", acceptableAnswers: ["8", "eight"] },
        { id: "t28s2q18", number: 18, prompt: "Where visitors can watch skaters while having a drink: the", acceptableAnswers: ["café"] },
        { id: "t28s2q19", number: 19, prompt: "Food and drink are not allowed on the", acceptableAnswers: ["ice"] },
        { id: "t28s2q20", number: 20, prompt: "What the café does relative to the ice: it", acceptableAnswers: ["overlooks it", "overlooks the ice"] },
      ],
    },
  ],
};

const T28_S3 = {
  id: "lt28-s3",
  sectionNumber: 3,
  title: "Planning a Podcast Project",
  context: "Two media studies students, Priya and Dexter, plan a podcast project about local independent music.",
  speakers: ["Priya", "Dexter"],
  turns: [
    { speaker: "Priya", text: "Dexter, we should decide on a topic for our podcast project soon, it's due in a few weeks." },
    { speaker: "Dexter", text: "Agreed. I was thinking we could do something about local independent music, since we both know people in bands." },
    { speaker: "Priya", text: "That's a good idea, and it gives us easy access to interviewees too, which should make things simpler." },
    { speaker: "Dexter", text: "Exactly. How many episodes are we meant to produce for the assessment?" },
    { speaker: "Priya", text: "I think three short episodes, each around fifteen minutes." },
    { speaker: "Dexter", text: "Okay, that's manageable. Should each episode focus on a different band, or the same theme throughout?" },
    { speaker: "Priya", text: "Maybe a different band each episode, but with a consistent recurring segment structure, like an intro discussion followed by the interview itself." },
    { speaker: "Dexter", text: "That sounds good, keeps some consistency for listeners while still varying content. Who's editing the audio?" },
    { speaker: "Priya", text: "I can do that, I've used editing software before for a previous project." },
    { speaker: "Dexter", text: "Great, I'll focus on scheduling interviews and drafting our questions then." },
    { speaker: "Priya", text: "Sounds like a fair split. Should we record in the media studio, or somewhere more informal?" },
    { speaker: "Dexter", text: "I think the media studio, better sound quality overall, and it's free to book for students." },
    { speaker: "Priya", text: "Good point. When should we record the first episode?" },
    { speaker: "Dexter", text: "How about next Thursday, that gives us time to confirm our first interviewee this week." },
    { speaker: "Priya", text: "Works for me. Should we also create a short trailer to promote the series before episode one goes out?" },
    { speaker: "Dexter", text: "That's a great idea actually, I hadn't thought of that, we should mention it to our tutor." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t28s3q21", number: 21, prompt: "What is the podcast topic?", options: ["sports in the local area", "local independent music", "student life", "local history"], correctAnswer: "local independent music" },
        { id: "t28s3q22", number: 22, prompt: "How many episodes are required?", options: ["2", "3", "4", "5"], correctAnswer: "3" },
        { id: "t28s3q23", number: 23, prompt: "How long is each episode meant to be?", options: ["10 minutes", "15 minutes", "20 minutes", "30 minutes"], correctAnswer: "15 minutes" },
        { id: "t28s3q24", number: 24, prompt: "Who will edit the audio?", options: ["Dexter", "Priya", "both together", "a tutor"], correctAnswer: "Priya" },
        { id: "t28s3q25", number: 25, prompt: "Where will they record?", options: ["at home", "the media studio", "outdoors", "a local café"], correctAnswer: "the media studio" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t28s3q26", number: 26, prompt: "What will Dexter focus on?", acceptableAnswers: ["scheduling interviews and questions", "scheduling interviews"] },
        { id: "t28s3q27", number: 27, prompt: "When do they plan to record the first episode?", acceptableAnswers: ["next thursday", "thursday"] },
        { id: "t28s3q28", number: 28, prompt: "What structure will remain consistent across episodes?", acceptableAnswers: ["intro and interview", "a recurring segment structure"] },
        { id: "t28s3q29", number: 29, prompt: "What extra content do they plan to create to promote the series?", acceptableAnswers: ["a trailer"] },
        { id: "t28s3q30", number: 30, prompt: "What do they plan to mention to their tutor?", acceptableAnswers: ["the trailer idea", "the trailer"] },
      ],
    },
  ],
};

const T28_S4 = {
  id: "lt28-s4",
  sectionNumber: 4,
  title: "The Physics of Magnetism",
  context: "A lecturer introduces the fundamental principles of magnetism.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture introduces magnetism, a fundamental force with applications ranging from simple compasses to advanced medical imaging technology." },
    { speaker: "Lecturer", text: "Magnetism arises fundamentally from the motion of electric charges, particularly the movement and specific spin of electrons within atoms." },
    { speaker: "Lecturer", text: "In most materials, individual atomic magnetic fields point in essentially random directions and largely cancel each other out, resulting in no significant overall observable magnetism." },
    { speaker: "Lecturer", text: "However, in certain materials, called ferromagnetic materials, such as iron, nickel, and cobalt, these atomic magnetic fields can spontaneously align within localised regions called magnetic domains." },
    { speaker: "Lecturer", text: "When enough of these domains within a material align in broadly the same direction, the material as a whole becomes measurably magnetised, producing a noticeable, observable overall magnetic field." },
    { speaker: "Lecturer", text: "Every magnet, regardless of its size, has two distinct magnetic poles, conventionally labelled north and south, and a fundamental rule of magnetism is that opposite poles attract each other, while like poles actively repel one another." },
    { speaker: "Lecturer", text: "The region of space around a magnet where its magnetic influence remains genuinely measurable and detectable is called its magnetic field, often visually represented using field lines running conventionally from the north pole toward the south pole." },
    { speaker: "Lecturer", text: "Earth itself behaves remarkably like an enormous magnet, primarily generated by the movement of molten iron within its outer core, and this planetary magnetic field is precisely what allows a simple compass needle to reliably align itself toward magnetic north." },
    { speaker: "Lecturer", text: "Electromagnetism, a closely related but historically separately studied phenomenon, describes how electric currents themselves can directly generate magnetic fields, and conversely, how a changing magnetic field can also directly induce an electric current in a nearby conductor." },
    { speaker: "Lecturer", text: "This fundamental relationship between electricity and magnetism underpins an enormous number of modern everyday technologies, including electric motors, household electricity generators, and magnetic resonance imaging, commonly known as MRI, scanners used extensively in modern medical diagnosis." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: The Physics of Magnetism",
      summaryTemplate: "Magnetism arises from the motion of electric charges, particularly the movement and spin of (31)______ within atoms. In most materials, atomic magnetic fields point in random directions and largely (32)______ each other out. In ferromagnetic materials such as iron, nickel, and (33)______, atomic fields can align within regions called magnetic (34)______. Every magnet has two poles, labelled north and (35)______. Opposite poles attract, while like poles (36)______ each other. The region around a magnet where its influence is measurable is called its magnetic (37)______. Earth behaves like an enormous magnet due to the movement of molten (38)______ in its outer core. This allows a compass needle to align toward magnetic north. Electromagnetism describes how electric currents can generate magnetic fields, and how a changing magnetic field can induce an electric (39)______. This relationship underpins technologies including electric motors and (40)______ scanners used in medical diagnosis.",
      questions: [
        { id: "t28s4q31", number: 31, acceptableAnswers: ["electrons"] },
        { id: "t28s4q32", number: 32, acceptableAnswers: ["cancel"] },
        { id: "t28s4q33", number: 33, acceptableAnswers: ["cobalt"] },
        { id: "t28s4q34", number: 34, acceptableAnswers: ["domains"] },
        { id: "t28s4q35", number: 35, acceptableAnswers: ["south"] },
        { id: "t28s4q36", number: 36, acceptableAnswers: ["repel"] },
        { id: "t28s4q37", number: 37, acceptableAnswers: ["field"] },
        { id: "t28s4q38", number: 38, acceptableAnswers: ["iron"] },
        { id: "t28s4q39", number: 39, acceptableAnswers: ["current"] },
        { id: "t28s4q40", number: 40, acceptableAnswers: ["mri"] },
      ],
    },
  ],
};

const LISTENING_TEST_28 = { id: "ltest-28", number: 28, sections: [T28_S1, T28_S2, T28_S3, T28_S4] };

/* ============================================================
   DATA: LISTENING TEST 29
   ============================================================ */
const T29_S1 = {
  id: "lt29-s1",
  sectionNumber: 1,
  title: "Enquiring About Piano Lessons",
  context: "A man phones a music school to enquire about piano lessons as an adult beginner.",
  speakers: ["Teacher", "Caller"],
  turns: [
    { speaker: "Teacher", text: "Hello, Keys & Chords Music School, this is Miriam." },
    { speaker: "Caller", text: "Hi, I'd like to enquire about piano lessons for myself, as an adult beginner." },
    { speaker: "Teacher", text: "Wonderful, we get quite a few adult beginners actually. Do you have any prior musical experience at all?" },
    { speaker: "Caller", text: "Not really, I played recorder briefly at school, but that's about it." },
    { speaker: "Teacher", text: "That's completely fine, we'll start from the basics. Lessons are thirty minutes weekly, or you can opt for forty-five minutes if you'd prefer more time." },
    { speaker: "Caller", text: "I think thirty minutes sounds right to begin with." },
    { speaker: "Teacher", text: "Good choice for starting out. Thirty minute lessons are twenty-four pounds each." },
    { speaker: "Caller", text: "Do I need my own piano or keyboard at home to practise on?" },
    { speaker: "Teacher", text: "Ideally yes, even a basic keyboard works fine for beginners, you don't need a full piano immediately." },
    { speaker: "Caller", text: "That's reassuring, I have a keyboard already actually." },
    { speaker: "Teacher", text: "Perfect, that'll work well then. Do you have a preference for morning, afternoon, or evening lessons?" },
    { speaker: "Caller", text: "Evenings would suit me best, after work." },
    { speaker: "Teacher", text: "I have a slot on Wednesdays at six, would that work weekly?" },
    { speaker: "Caller", text: "That works perfectly for me." },
    { speaker: "Teacher", text: "Great, I'll book that in. There's a one-off fifteen pound registration fee, which covers a beginner's music theory workbook." },
    { speaker: "Caller", text: "That's fine. Could I give you my details? It's Simon Achebe, that's A-C-H-E-B-E." },
    { speaker: "Teacher", text: "Thank you, Simon, and a contact number please?" },
    { speaker: "Caller", text: "It's oh seven eight three, six six, four one two five." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "MUSIC LESSON ENQUIRY FORM",
      questions: [
        { id: "t29s1q1", number: 1, prompt: "Prior musical experience:", acceptableAnswers: ["recorder", "played recorder at school"] },
        { id: "t29s1q2", number: 2, prompt: "Lesson length chosen:", acceptableAnswers: ["30 minutes", "thirty minutes"] },
        { id: "t29s1q3", number: 3, prompt: "Cost per lesson: £", acceptableAnswers: ["24", "twenty-four"] },
        { id: "t29s1q4", number: 4, prompt: "Instrument caller already has at home:", acceptableAnswers: ["a keyboard", "keyboard"] },
        { id: "t29s1q5", number: 5, prompt: "Preferred time of day:", acceptableAnswers: ["evenings"] },
        { id: "t29s1q6", number: 6, prompt: "Regular slot day:", acceptableAnswers: ["wednesday"] },
        { id: "t29s1q7", number: 7, prompt: "Regular slot time:", acceptableAnswers: ["6pm", "six"] },
        { id: "t29s1q8", number: 8, prompt: "Registration fee: £", acceptableAnswers: ["15", "fifteen"] },
        { id: "t29s1q9", number: 9, prompt: "The registration fee covers a beginner's music", acceptableAnswers: ["theory workbook", "theory"] },
        { id: "t29s1q10", number: 10, prompt: "Customer surname:", acceptableAnswers: ["achebe"] },
      ],
    },
  ],
};

const T29_S2 = {
  id: "lt29-s2",
  sectionNumber: 2,
  title: "A Guide to a Heritage Steam Railway",
  context: "A guide introduces visitors to a heritage steam railway before they board.",
  speakers: ["Speaker"],
  turns: [
    { speaker: "Speaker", text: "Welcome aboard, and thank you for visiting Elmbridge Heritage Railway. Let me explain a little about what today's visit involves." },
    { speaker: "Speaker", text: "Our line runs for eight miles, connecting the village of Elmbridge to the coastal town of Sandport, using restored steam locomotives dating back to the early twentieth century." },
    { speaker: "Speaker", text: "The full return journey, including a thirty minute stop at Sandport, takes approximately two and a half hours in total." },
    { speaker: "Speaker", text: "We operate several different locomotives throughout the season, and today's engine, built in nineteen twenty-four, is one of our oldest still in regular operation." },
    { speaker: "Speaker", text: "First class carriages include table service and slightly wider individual seats, while standard class offers the same journey at a more affordable price, without table service included." },
    { speaker: "Speaker", text: "A standard return ticket is eighteen pounds for adults, while first class is twenty-eight pounds." },
    { speaker: "Speaker", text: "Children under five travel completely free, and children aged five to fifteen pay half the adult standard fare." },
    { speaker: "Speaker", text: "At Sandport, you're welcome to explore the small seaside town during our stop, and there are several cafés within easy short walking distance of the station itself." },
    { speaker: "Speaker", text: "Our on-board buffet car serves light refreshments throughout the journey, though it does get quite busy shortly after departure, so I'd recommend visiting early if you'd like something." },
    { speaker: "Speaker", text: "Finally, please note that due to being a genuine historic steam railway, the journey can occasionally run a little behind schedule, so please build some flexibility into any onward travel plans for later today." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t29s2q11", number: 11, prompt: "How long is the railway line?", options: ["5 miles", "6 miles", "8 miles", "10 miles"], correctAnswer: "8 miles" },
        { id: "t29s2q12", number: 12, prompt: "How long does the full return journey take?", options: ["1.5 hours", "2 hours", "2.5 hours", "3 hours"], correctAnswer: "2.5 hours" },
        { id: "t29s2q13", number: 13, prompt: "When was today's locomotive built?", options: ["1910", "1924", "1935", "1950"], correctAnswer: "1924" },
        { id: "t29s2q14", number: 14, prompt: "What does first class include that standard doesn't?", options: ["faster journey", "table service and wider seats", "free food", "priority boarding"], correctAnswer: "table service and wider seats" },
        { id: "t29s2q15", number: 15, prompt: "What is the standard adult return fare?", options: ["£15", "£18", "£22", "£25"], correctAnswer: "£18" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t29s2q16", number: 16, prompt: "First class return fare: £", acceptableAnswers: ["28", "twenty-eight"] },
        { id: "t29s2q17", number: 17, prompt: "Children under this age travel free:", acceptableAnswers: ["5", "five"] },
        { id: "t29s2q18", number: 18, prompt: "Children aged five to fifteen pay:", acceptableAnswers: ["half the adult fare", "half"] },
        { id: "t29s2q19", number: 19, prompt: "At Sandport, visitors can find several", acceptableAnswers: ["cafés", "cafes"] },
        { id: "t29s2q20", number: 20, prompt: "What should be built into onward travel plans:", acceptableAnswers: ["flexibility"] },
      ],
    },
  ],
};

const T29_S3 = {
  id: "lt29-s3",
  sectionNumber: 3,
  title: "Choosing Between Graduate Job Offers",
  context: "Two students, Naomi and Ben, discuss the two graduate job offers Ben has received.",
  speakers: ["Naomi", "Ben"],
  turns: [
    { speaker: "Naomi", text: "Ben, I heard you got two job offers, congratulations! Have you decided which one to take?" },
    { speaker: "Ben", text: "Thanks, still deciding actually, they're quite different from each other." },
    { speaker: "Naomi", text: "What are the main differences?" },
    { speaker: "Ben", text: "One is a graduate scheme at a large company, with structured training and rotations across departments. The other is a smaller startup, more hands-on immediately, but less formal structure." },
    { speaker: "Naomi", text: "Which one pays better?" },
    { speaker: "Ben", text: "The larger company actually, by about three thousand a year, though the startup offers equity as well, which could be worth more eventually, or nothing at all really." },
    { speaker: "Naomi", text: "That's a genuine gamble then. What about work-life balance, any difference there?" },
    { speaker: "Ben", text: "The larger company seems more predictable, fixed hours mostly, while the startup has been upfront that hours can be quite unpredictable, especially early on." },
    { speaker: "Naomi", text: "That's an important factor too. Which one appeals to you more personally, setting pay aside?" },
    { speaker: "Ben", text: "Honestly, I think the startup, I like the idea of more responsibility sooner, even if it's genuinely riskier overall." },
    { speaker: "Naomi", text: "That's worth weighing seriously then, not just the numbers on paper. Have you spoken to anyone currently working at either company?" },
    { speaker: "Ben", text: "I spoke to someone at the larger company, but not yet at the startup, I should probably do that before deciding." },
    { speaker: "Naomi", text: "Definitely, that would probably tell you a lot more than the interview process alone did." },
    { speaker: "Ben", text: "Good point, I'll try to arrange that this week actually." },
    { speaker: "Naomi", text: "When do you need to give them your final answer?" },
    { speaker: "Ben", text: "Both need an answer by the end of next week, so I don't have much time left really." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t29s3q21", number: 21, prompt: "What type of role is the larger company offering?", options: ["a startup role", "a structured graduate scheme with rotations", "a freelance contract", "a part-time position"], correctAnswer: "a structured graduate scheme with rotations" },
        { id: "t29s3q22", number: 22, prompt: "Which offer pays a higher base salary?", options: ["the startup", "the larger company", "they're equal", "neither specifies salary"], correctAnswer: "the larger company" },
        { id: "t29s3q23", number: 23, prompt: "What does the startup offer instead of a higher base salary?", options: ["more holiday", "equity", "a company car", "free housing"], correctAnswer: "equity" },
        { id: "t29s3q24", number: 24, prompt: "What does Ben say about work-life balance at the startup?", options: ["it's very predictable", "hours can be unpredictable, especially early on", "there's no information about it", "it's better than the larger company"], correctAnswer: "hours can be unpredictable, especially early on" },
        { id: "t29s3q25", number: 25, prompt: "Which option does Ben personally lean toward, setting pay aside?", options: ["the larger company", "the startup", "neither", "he's completely undecided"], correctAnswer: "the startup" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t29s3q26", number: 26, prompt: "Who has Ben already spoken to about one of the companies?", acceptableAnswers: ["someone at the larger company"] },
        { id: "t29s3q27", number: 27, prompt: "What does Naomi suggest Ben do before deciding?", acceptableAnswers: ["speak to someone at the startup", "talk to a startup employee"] },
        { id: "t29s3q28", number: 28, prompt: "What will speaking to current employees likely reveal, according to Naomi?", acceptableAnswers: ["more than the interview process"] },
        { id: "t29s3q29", number: 29, prompt: "When will Ben try to arrange that conversation?", acceptableAnswers: ["this week"] },
        { id: "t29s3q30", number: 30, prompt: "By when must Ben give both companies his final answer?", acceptableAnswers: ["the end of next week", "end of next week"] },
      ],
    },
  ],
};

const T29_S4 = {
  id: "lt29-s4",
  sectionNumber: 4,
  title: "The Biology of Hibernation",
  context: "A lecturer explains the biological mechanisms and purpose of hibernation.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture examines hibernation, a remarkable biological survival strategy used by many animal species during periods of environmental hardship." },
    { speaker: "Lecturer", text: "Hibernation is fundamentally a state of significantly reduced metabolic activity, allowing an animal to survive periods when food is scarce and environmental temperatures are dangerously low, without requiring regular active foraging." },
    { speaker: "Lecturer", text: "During hibernation, an animal's body temperature typically drops considerably, sometimes to just a few degrees above the surrounding environmental temperature, and both heart rate and breathing rate slow down dramatically compared to normal active levels." },
    { speaker: "Lecturer", text: "Before entering hibernation, many species undergo a period of intensive feeding, called hyperphagia, building up substantial fat reserves specifically to sustain their reduced but continuous metabolic needs throughout the entire hibernation period." },
    { speaker: "Lecturer", text: "Contrary to a common popular misconception, hibernation isn't simply one continuous unbroken sleep; many hibernating animals periodically rouse briefly from their deep torpor, sometimes waking every few weeks, to briefly restore normal body temperature before returning again to their deeper hibernating state." },
    { speaker: "Lecturer", text: "These periodic brief arousals are metabolically costly and actually consume a disproportionately large share of an animal's total stored energy reserves throughout hibernation, though the precise underlying biological reason animals need to rouse periodically at all remains somewhat actively debated among researchers." },
    { speaker: "Lecturer", text: "Different species hibernate in genuinely different ways, and true hibernation, involving dramatic drops in both body temperature and metabolic rate, is technically distinct from simple winter dormancy or lighter torpor, which some other species instead display." },
    { speaker: "Lecturer", text: "Ground squirrels represent one of the most extensively studied and well-understood true hibernators, with their body temperature sometimes dropping to nearly freezing during the deepest, coldest parts of hibernation." },
    { speaker: "Lecturer", text: "Bears, interestingly, are sometimes now considered by some researchers to undergo a somewhat different, less extreme process, since their body temperature actually drops comparatively less dramatically than in true hibernators like ground squirrels, despite bears still displaying dramatically reduced overall metabolic activity throughout winter." },
    { speaker: "Lecturer", text: "Understanding hibernation's precise underlying biological mechanisms has attracted growing interest well beyond pure biology, including potential medical applications such as reducing metabolic demands during major organ transplantation or during long-duration human space travel." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Notes: How Hibernation Works",
      summaryTemplate: "Hibernation is a state of significantly reduced (31)______ activity, allowing survival when food is scarce. During hibernation, body temperature drops, and both heart rate and (32)______ rate slow down dramatically. Before hibernating, many species undergo intensive feeding called (33)______, building up fat reserves. Hibernation is not one continuous sleep; many animals periodically (34)______ briefly to restore normal body temperature. These brief arousals consume a disproportionately large share of stored (35)______ reserves. True hibernation is distinct from lighter torpor or winter (36)______. (37)______ squirrels are among the most studied true hibernators, with body temperature dropping to nearly freezing. Bears undergo a less extreme process, since their body temperature drops less (38)______ than in true hibernators. Understanding hibernation has attracted interest for potential medical applications, such as during organ (39)______. It may also be relevant to long-duration human space (40)______.",
      questions: [
        { id: "t29s4q31", number: 31, acceptableAnswers: ["metabolic"] },
        { id: "t29s4q32", number: 32, acceptableAnswers: ["breathing"] },
        { id: "t29s4q33", number: 33, acceptableAnswers: ["hyperphagia"] },
        { id: "t29s4q34", number: 34, acceptableAnswers: ["rouse", "arouse"] },
        { id: "t29s4q35", number: 35, acceptableAnswers: ["energy"] },
        { id: "t29s4q36", number: 36, acceptableAnswers: ["dormancy"] },
        { id: "t29s4q37", number: 37, acceptableAnswers: ["ground"] },
        { id: "t29s4q38", number: 38, acceptableAnswers: ["dramatically"] },
        { id: "t29s4q39", number: 39, acceptableAnswers: ["transplantation"] },
        { id: "t29s4q40", number: 40, acceptableAnswers: ["travel"] },
      ],
    },
  ],
};

const LISTENING_TEST_29 = { id: "ltest-29", number: 29, sections: [T29_S1, T29_S2, T29_S3, T29_S4] };

/* ============================================================
   DATA: LISTENING TEST 30
   ============================================================ */
const T30_S1 = {
  id: "lt30-s1",
  sectionNumber: 1,
  title: "Booking a Campervan Rental",
  context: "A man phones a hire company to book a campervan for a week's trip.",
  speakers: ["Agent", "Caller"],
  turns: [
    { speaker: "Agent", text: "Good afternoon, Roadfree Campervan Hire, this is Fiona." },
    { speaker: "Caller", text: "Hi, I'd like to enquire about renting a campervan for a week." },
    { speaker: "Agent", text: "Sure, how many people will be travelling?" },
    { speaker: "Caller", text: "Just two of us." },
    { speaker: "Agent", text: "Perfect, our compact two-berth van would suit you well then. That's fifty-five pounds a day, or three hundred and fifty for a full week booked together." },
    { speaker: "Caller", text: "The weekly rate sounds better value. Does that include mileage, or is that charged separately?" },
    { speaker: "Agent", text: "The first hundred miles per day are included, and after that it's twenty pence per additional mile." },
    { speaker: "Caller", text: "That should be plenty for us. What's included inside the van itself?" },
    { speaker: "Agent", text: "A small kitchenette with a two-ring hob, a fridge, and a fold-out double bed, plus basic cooking equipment and bedding." },
    { speaker: "Caller", text: "That sounds well equipped. Is insurance included in the price?" },
    { speaker: "Agent", text: "Basic insurance is included, though there's an optional upgrade to fully comprehensive cover for an extra ten pounds a day, which reduces your excess considerably." },
    { speaker: "Caller", text: "I think we'll add that, just for peace of mind." },
    { speaker: "Agent", text: "Good choice. Yes, a two hundred pound deposit is required to secure the booking, fully refunded when the van is returned in good condition." },
    { speaker: "Caller", text: "That's fine. We'd like to collect on the fourth." },
    { speaker: "Agent", text: "Let me check. Yes, the fourth is available for a week. Could I take your name? It's Gareth Boyle, that's B-O-Y-L-E." },
    { speaker: "Agent", text: "Thank you, Gareth, and a contact number please?" },
    { speaker: "Caller", text: "It's oh seven eight five, five five, two zero one three." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      formTitle: "CAMPERVAN HIRE BOOKING FORM",
      questions: [
        { id: "t30s1q1", number: 1, prompt: "Number of travellers:", acceptableAnswers: ["2", "two"] },
        { id: "t30s1q2", number: 2, prompt: "Van type chosen:", acceptableAnswers: ["compact two-berth", "two-berth"] },
        { id: "t30s1q3", number: 3, prompt: "Weekly rate: £", acceptableAnswers: ["350", "three hundred and fifty"] },
        { id: "t30s1q4", number: 4, prompt: "Included daily mileage:", acceptableAnswers: ["100 miles", "a hundred miles"] },
        { id: "t30s1q5", number: 5, prompt: "Cost per additional mile:", acceptableAnswers: ["20p", "twenty pence"] },
        { id: "t30s1q6", number: 6, prompt: "Bed type inside van: fold-out", acceptableAnswers: ["double bed", "double"] },
        { id: "t30s1q7", number: 7, prompt: "Insurance upgrade extra cost per day: £", acceptableAnswers: ["10", "ten"] },
        { id: "t30s1q8", number: 8, prompt: "Deposit required: £", acceptableAnswers: ["200", "two hundred"] },
        { id: "t30s1q9", number: 9, prompt: "Collection date: the", acceptableAnswers: ["4th", "fourth", "4"] },
        { id: "t30s1q10", number: 10, prompt: "Customer surname:", acceptableAnswers: ["boyle"] },
      ],
    },
  ],
};

const T30_S2 = {
  id: "lt30-s2",
  sectionNumber: 2,
  title: "Introduction to a Garden Centre",
  context: "A speaker introduces visitors to the sections and services of a garden centre.",
  speakers: ["Speaker"],
  turns: [
    { speaker: "Speaker", text: "Welcome to Greenfield Garden Centre, thanks for coming to our seasonal open day. Let me give you a quick tour overview." },
    { speaker: "Speaker", text: "The centre is divided into several distinct sections. As you enter, the plants and shrubs section is straight ahead, organised by sunlight requirements to help you choose easily." },
    { speaker: "Speaker", text: "To the left is our indoor houseplants section, which stays warm year-round and is especially popular during the colder winter months." },
    { speaker: "Speaker", text: "Further along is our outdoor furniture and landscaping section, featuring everything from garden benches to paving materials." },
    { speaker: "Speaker", text: "At the back of the site is our small café, which overlooks a display garden showcasing seasonal planting ideas throughout the year." },
    { speaker: "Speaker", text: "We run free gardening workshops every Saturday morning, covering a different topic each week, from pruning techniques to container gardening." },
    { speaker: "Speaker", text: "Plant health advice is available from our on-site experts daily, completely free of charge, so please don't hesitate to ask if something in your own garden isn't thriving." },
    { speaker: "Speaker", text: "We also offer a plant guarantee: if anything you buy here doesn't survive within the first year, despite following our care advice, we'll replace it free of charge with proof of purchase." },
    { speaker: "Speaker", text: "Delivery is available for larger items like furniture or bulk compost, at a flat fee of fifteen pounds regardless of distance within our local delivery area." },
    { speaker: "Speaker", text: "Finally, please note that dogs are welcome throughout the outdoor sections, but must remain on a lead, and unfortunately aren't permitted inside the indoor houseplants section." },
  ],
  questionGroups: [
    {
      type: "matching",
      matchingPrompt: "Which section does each statement describe?",
      options: [
        { letter: "A", label: "Plants and shrubs" },
        { letter: "B", label: "Indoor houseplants" },
        { letter: "C", label: "Outdoor furniture and landscaping" },
        { letter: "D", label: "Café" },
      ],
      questions: [
        { id: "t30s2q11", number: 11, prompt: "Organised by sunlight requirements", correctAnswer: "A" },
        { id: "t30s2q12", number: 12, prompt: "Stays warm year-round", correctAnswer: "B" },
        { id: "t30s2q13", number: 13, prompt: "Paving materials", correctAnswer: "C" },
        { id: "t30s2q14", number: 14, prompt: "Overlooks a display garden", correctAnswer: "D" },
        { id: "t30s2q15", number: 15, prompt: "Popular in winter", correctAnswer: "B" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t30s2q16", number: 16, prompt: "When are the free gardening workshops?", options: ["Friday afternoon", "Saturday morning", "Sunday afternoon", "Wednesday evening"], correctAnswer: "Saturday morning" },
        { id: "t30s2q17", number: 17, prompt: "How much does plant health advice cost?", options: ["£5", "£10", "free", "£2 per question"], correctAnswer: "free" },
        { id: "t30s2q18", number: 18, prompt: "What does the plant guarantee cover?", options: ["only trees", "anything that doesn't survive within a year with proof of purchase", "only outdoor plants", "nothing, plants aren't guaranteed"], correctAnswer: "anything that doesn't survive within a year with proof of purchase" },
        { id: "t30s2q19", number: 19, prompt: "How much is delivery for larger items?", options: ["£10", "£15", "£20", "free"], correctAnswer: "£15" },
        { id: "t30s2q20", number: 20, prompt: "Where are dogs not permitted?", options: ["outdoor sections", "the café", "indoor houseplants section", "nowhere, dogs are banned entirely"], correctAnswer: "indoor houseplants section" },
      ],
    },
  ],
};

const T30_S3 = {
  id: "lt30-s3",
  sectionNumber: 3,
  title: "Volunteering as Open Day Guides",
  context: "Two students, Esme and Tobias, discuss volunteering to guide visitors at the university's open day.",
  speakers: ["Esme", "Tobias"],
  turns: [
    { speaker: "Esme", text: "Tobias, the university's asked for volunteers to help guide visitors on the upcoming open day, are you interested?" },
    { speaker: "Tobias", text: "Yeah, I did it last year actually, it's good fun, and it looks decent on a CV too." },
    { speaker: "Esme", text: "That's encouraging. What does the role actually involve exactly?" },
    { speaker: "Tobias", text: "Mostly showing prospective students and their parents around campus, answering questions about student life, that kind of thing." },
    { speaker: "Esme", text: "Do we need any specific training beforehand, or do they just expect us to know things already?" },
    { speaker: "Tobias", text: "There's a short training session the week before, covering key facts about the university and common questions people tend to ask." },
    { speaker: "Esme", text: "That's reassuring, I was a bit worried about not knowing enough. How long does the actual open day itself run for?" },
    { speaker: "Tobias", text: "It's a full day, but volunteers usually do half day shifts, either morning or afternoon, not the whole thing." },
    { speaker: "Esme", text: "That's manageable. Is there any payment involved, or is it purely voluntary?" },
    { speaker: "Tobias", text: "It's voluntary, but they do provide lunch and a free t-shirt, and I think a reference letter if you ask for one afterward." },
    { speaker: "Esme", text: "A reference letter would actually be really useful for job applications later. How do we sign up?" },
    { speaker: "Tobias", text: "There's a sign-up form on the student union website, under volunteering opportunities specifically." },
    { speaker: "Esme", text: "I'll fill that in today then. Should we request the same shift, so we can do it together?" },
    { speaker: "Tobias", text: "Good idea, I'll request the morning shift, want to join me for that one?" },
    { speaker: "Esme", text: "Sounds good, I'll request that too when I sign up." },
  ],
  questionGroups: [
    {
      type: "mc",
      questions: [
        { id: "t30s3q21", number: 21, prompt: "What does the volunteer role mainly involve?", options: ["administrative work", "guiding visitors and answering questions", "marking exams", "cooking for the event"], correctAnswer: "guiding visitors and answering questions" },
        { id: "t30s3q22", number: 22, prompt: "When does training take place?", options: ["on the day itself", "the week before", "a month before", "there's no training"], correctAnswer: "the week before" },
        { id: "t30s3q23", number: 23, prompt: "How long do volunteers typically work?", options: ["the full day", "half day shifts", "just one hour", "two days"], correctAnswer: "half day shifts" },
        { id: "t30s3q24", number: 24, prompt: "What is provided to volunteers, besides it being voluntary?", options: ["payment only", "lunch, a t-shirt, and a possible reference letter", "nothing at all", "course credit"], correctAnswer: "lunch, a t-shirt, and a possible reference letter" },
        { id: "t30s3q25", number: 25, prompt: "Where can students sign up?", options: ["by email only", "the student union website", "in person at the office", "by phone"], correctAnswer: "the student union website" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t30s3q26", number: 26, prompt: "What did Tobias do last year?", acceptableAnswers: ["volunteered as a guide", "the same thing"] },
        { id: "t30s3q27", number: 27, prompt: "What does Tobias say the role looks good on?", acceptableAnswers: ["a cv", "cv"] },
        { id: "t30s3q28", number: 28, prompt: "What can be requested after the event, according to Tobias?", acceptableAnswers: ["a reference letter"] },
        { id: "t30s3q29", number: 29, prompt: "What shift will Tobias request?", acceptableAnswers: ["the morning shift", "morning shift"] },
        { id: "t30s3q30", number: 30, prompt: "What will Esme do regarding the shift?", acceptableAnswers: ["request the same shift", "request the morning shift too"] },
      ],
    },
  ],
};

const T30_S4 = {
  id: "lt30-s4",
  sectionNumber: 4,
  title: "The Psychology of Habit Formation",
  context: "A lecturer explains the psychological mechanisms behind how habits form and change.",
  speakers: ["Lecturer"],
  turns: [
    { speaker: "Lecturer", text: "Today's lecture examines habit formation, a topic with genuine everyday relevance to anyone hoping to build new habits or break unwanted ones." },
    { speaker: "Lecturer", text: "Psychologists commonly describe habit formation using what's called the habit loop, consisting of three interconnected components: a cue, a routine, and a reward." },
    { speaker: "Lecturer", text: "The cue is a specific trigger, which might be a particular time of day, location, preceding action, or even a specific emotional state, that signals the brain to initiate a particular automatic behaviour." },
    { speaker: "Lecturer", text: "The routine is the actual behaviour itself, which can be physical, mental, or emotional, performed in direct response to that initial triggering cue." },
    { speaker: "Lecturer", text: "The reward is whatever satisfaction or benefit the brain receives from completing that routine, which reinforces the entire cue-routine connection, making the specific behaviour progressively more likely to be repeated automatically in future." },
    { speaker: "Lecturer", text: "Over repeated cycles, this entire loop becomes progressively more deeply ingrained and effectively automatic, requiring decreasing conscious deliberate thought or willpower each time it's triggered and subsequently performed." },
    { speaker: "Lecturer", text: "A commonly cited, though somewhat oversimplified, figure suggests habit formation takes roughly sixty-six days on average, though actual research indicates this genuinely varies enormously between different specific behaviours and different individual people, ranging anywhere from around eighteen days up to nearly two hundred and fifty days for particularly complex habits." },
    { speaker: "Lecturer", text: "One particularly effective strategy for building new habits is called habit stacking, deliberately linking a desired new habit directly to an already well-established existing routine, using that existing routine itself as the new triggering cue." },
    { speaker: "Lecturer", text: "Breaking unwanted existing habits often proves genuinely more difficult than simply building new ones, since the underlying neural pathway itself doesn't actually disappear entirely, even after the specific unwanted behaviour has technically stopped; it merely becomes progressively less frequently activated and reinforced over time." },
    { speaker: "Lecturer", text: "This particular insight explains why old unwanted habits can sometimes resurface unexpectedly, even after fairly long periods of apparent successful abstinence, particularly when the original triggering cue is unexpectedly encountered again later." },
  ],
  questionGroups: [
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY OR A NUMBER",
      summaryTitle: "Notes: How Habits Form",
      summaryTemplate: "Habit formation is often described using the habit loop, consisting of a cue, a (31)______, and a reward. The cue is a specific (32)______ that signals the brain to begin an automatic behaviour. The routine is the actual (33)______ performed in response to the cue. The reward reinforces the connection, making the behaviour more likely to be (34)______ in future. A commonly cited figure suggests habit formation takes around (35)______ days on average, though this varies enormously. One effective strategy is called habit (36)______, linking a new habit to an already established routine. Breaking unwanted habits is often more (37)______ than building new ones. The underlying neural (38)______ doesn't disappear even after a behaviour has stopped. Old habits can sometimes (39)______ unexpectedly, especially when the original cue is encountered again. This can happen even after long periods of apparent successful (40)______.",
      questions: [
        { id: "t30s4q31", number: 31, acceptableAnswers: ["routine"] },
        { id: "t30s4q32", number: 32, acceptableAnswers: ["trigger"] },
        { id: "t30s4q33", number: 33, acceptableAnswers: ["behaviour", "behavior"] },
        { id: "t30s4q34", number: 34, acceptableAnswers: ["repeated"] },
        { id: "t30s4q35", number: 35, acceptableAnswers: ["66", "sixty-six"] },
        { id: "t30s4q36", number: 36, acceptableAnswers: ["stacking"] },
        { id: "t30s4q37", number: 37, acceptableAnswers: ["difficult"] },
        { id: "t30s4q38", number: 38, acceptableAnswers: ["pathway"] },
        { id: "t30s4q39", number: 39, acceptableAnswers: ["resurface"] },
        { id: "t30s4q40", number: 40, acceptableAnswers: ["abstinence"] },
      ],
    },
  ],
};

const LISTENING_TEST_30 = { id: "ltest-30", number: 30, sections: [T30_S1, T30_S2, T30_S3, T30_S4] };

const LISTENING_TESTS = [LISTENING_TEST_1, LISTENING_TEST_2, LISTENING_TEST_3, LISTENING_TEST_4, LISTENING_TEST_5, LISTENING_TEST_6, LISTENING_TEST_7, LISTENING_TEST_8, LISTENING_TEST_9, LISTENING_TEST_10, LISTENING_TEST_11, LISTENING_TEST_12, LISTENING_TEST_13, LISTENING_TEST_14, LISTENING_TEST_15, LISTENING_TEST_16, LISTENING_TEST_17, LISTENING_TEST_18, LISTENING_TEST_19, LISTENING_TEST_20, LISTENING_TEST_21, LISTENING_TEST_22, LISTENING_TEST_23, LISTENING_TEST_24, LISTENING_TEST_25, LISTENING_TEST_26, LISTENING_TEST_27, LISTENING_TEST_28, LISTENING_TEST_29, LISTENING_TEST_30];
const ALL_SECTIONS = LISTENING_TESTS.flatMap((t) => t.sections.map((s) => ({ ...s, testNumber: t.number })));

/* ============================================================
   TEST LIST SCREEN (Full Tests)
   ============================================================ */
function ListeningTestCard({ test, attempt, onStart, onViewResult }) {
  return (
    <div className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/60 p-4 transition hover:border-emerald-500/40">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="font-data text-xs font-bold tracking-wide text-slate-500">TEST {String(test.number).padStart(2, "0")}</span>
        {attempt ? <BandPill band={attempt.band} /> : <span className="font-data text-xs text-slate-600">Not started</span>}
      </div>
      {test.sections.map((s) => (
        <div key={s.id} className="mb-1 flex items-center gap-1.5">
          <span className="font-data text-xs text-slate-600">S{s.sectionNumber}</span>
          <span className="font-body text-xs text-slate-300">{s.title}</span>
        </div>
      ))}
      <div className="mt-3 flex gap-2">
        {attempt ? (
          <>
            <GhostButton onClick={() => onViewResult(attempt)} className="flex-1 py-1.5 text-xs">Review</GhostButton>
            <GhostButton onClick={() => onStart(test)} className="py-1.5 text-xs">Retake</GhostButton>
          </>
        ) : (
          <PrimaryButton onClick={() => onStart(test)} icon={ArrowRight} className="w-full py-1.5 text-xs">Start test</PrimaryButton>
        )}
      </div>
    </div>
  );
}

function TestListScreen({ testAttempts, onStartTest, onViewResult }) {
  const attemptByTest = useMemo(() => {
    const map = {};
    for (const a of testAttempts) if (!map[a.testId]) map[a.testId] = a;
    return map;
  }, [testAttempts]);
  const completedCount = Object.keys(attemptByTest).length;
  const avgBand = useMemo(() => {
    if (testAttempts.length === 0) return "—";
    return fmtBand(testAttempts.reduce((s, a) => s + a.band, 0) / testAttempts.length);
  }, [testAttempts]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">Module File // IELTS Academic Listening</div>
        <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">
          30 full mock tests.<br />Played once, exactly like the real thing.
        </h1>
        <p className="font-body mt-3 max-w-2xl text-slate-400">
          Each test is 4 sections and 40 questions, exactly like the real exam — a social conversation, a social
          monologue, an academic conversation, and an academic lecture, increasing in difficulty. Audio is generated
          live in your browser with a distinct voice per speaker and plays once, matching real test conditions.
        </p>
        <div className="mt-6 grid grid-cols-3 gap-3 sm:max-w-md">
          <StatReadout label="Tests" value="30" />
          <StatReadout label="Completed" value={`${completedCount}/30`} />
          <StatReadout label="Avg. band" value={avgBand} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {LISTENING_TESTS.map((test) => (
          <ListeningTestCard key={test.id} test={test} attempt={attemptByTest[test.id]} onStart={onStartTest} onViewResult={onViewResult} />
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   TEST RUNNER SCREEN
   ============================================================ */
function TestRunnerScreen({ test, onExit, onComplete }) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [seconds, setSeconds] = useState(0);
  const intervalRef = useRef(null);

  useEffect(() => {
    intervalRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(intervalRef.current);
  }, []);

  function setAnswer(id, val) {
    setAnswers((a) => ({ ...a, [id]: val }));
  }

  const activeSection = test.sections[activeIdx];
  const answeredCount = Object.values(answers).filter((v) => v && v.trim && v.trim() !== "").length;

  function handleFinish() {
    const result = gradeTest(test, answers);
    onComplete({
      id: `lt-${Date.now()}`,
      testId: test.id,
      testNumber: test.number,
      date: new Date().toISOString(),
      raw: result.raw,
      total: result.total,
      band: result.band,
      answers,
      results: result.results,
    });
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="mb-4 flex items-center justify-between">
        <button onClick={onExit} className="font-body inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
          <ChevronLeft className="h-4 w-4" /> Exit test
        </button>
        <div className="flex items-center gap-3">
          <span className="font-data text-xs text-slate-500">{answeredCount}/40 answered</span>
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5">
            <Clock className="h-3.5 w-3.5 text-slate-500" />
            <span className="font-data text-sm font-bold text-slate-100">{formatTime(seconds)}</span>
          </div>
        </div>
      </div>

      <div className="mb-4 flex gap-2">
        {test.sections.map((s, i) => (
          <button
            key={s.id}
            onClick={() => setActiveIdx(i)}
            className={`font-body flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition ${
              activeIdx === i ? "bg-emerald-500 text-slate-950" : "bg-slate-900 text-slate-400 hover:text-slate-200"
            }`}
          >
            Section {i + 1}
          </button>
        ))}
      </div>

      <div className="mb-3 flex items-center gap-2">
        <TypeBadge tone="accent">Section {activeSection.sectionNumber}</TypeBadge>
        <h3 className="font-display text-lg font-bold text-white">{activeSection.title}</h3>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="lg:sticky lg:top-20 lg:self-start">
          <SectionAudioPlayer section={activeSection} />
        </div>
        <div>
          {activeSection.questionGroups.map((g, gi) => (
            <QuestionGroupRenderer key={gi} group={g} answers={answers} onAnswerChange={setAnswer} review={false} resultsById={null} />
          ))}
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between border-t border-slate-800 pt-5">
        <span className="font-body text-xs text-slate-500">Answers are saved as you move between sections — nothing is lost.</span>
        <PrimaryButton onClick={handleFinish} icon={Send}>Finish test &amp; see results</PrimaryButton>
      </div>
    </div>
  );
}

/* ============================================================
   RESULTS / REVIEW SCREEN
   ============================================================ */
function ListeningResultsScreen({ attempt, test, onBack, onRetry, onHistory }) {
  const [revealed, setRevealed] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  useEffect(() => {
    setRevealed(false);
    const t = setTimeout(() => setRevealed(true), 150);
    return () => clearTimeout(t);
  }, [attempt.id]);

  const resultsById = useMemo(() => {
    const map = {};
    attempt.results.forEach((r) => { map[r.questionId] = r; });
    return map;
  }, [attempt]);

  const activeSection = test ? test.sections[activeIdx] : null;
  const sectionScore = useMemo(() => {
    if (!activeSection) return { correct: 0, total: 0 };
    let correct = 0, total = 0;
    activeSection.questionGroups.forEach((g) => g.questions.forEach((q) => {
      total++;
      if (resultsById[q.id] && resultsById[q.id].correct) correct++;
    }));
    return { correct, total };
  }, [activeSection, resultsById]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <button onClick={onBack} className="font-body mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
        <ChevronLeft className="h-4 w-4" /> Back to full tests
      </button>

      <div className="mb-6 rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 via-slate-900 to-slate-900 p-6 text-center sm:p-10">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">
          Test {attempt.testNumber} of 30 · {attempt.raw} / {attempt.total} correct
        </div>
        <div className={`font-display mx-auto text-6xl font-bold text-white transition-all duration-700 sm:text-7xl ${revealed ? "scale-100 opacity-100" : "scale-90 opacity-0"}`}>
          {fmtBand(attempt.band)}
        </div>
        <div className="font-body mt-2 text-sm text-slate-400">Band score, based on the official raw-score conversion table</div>
        <div className="font-body mt-1 text-xs text-slate-600">Scored {new Date(attempt.date).toLocaleDateString()}</div>
      </div>

      {test ? (
        <>
          <div className="mb-4 flex gap-2">
            {test.sections.map((s, i) => (
              <button
                key={s.id}
                onClick={() => setActiveIdx(i)}
                className={`font-body flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  activeIdx === i ? "bg-emerald-500 text-slate-950" : "bg-slate-900 text-slate-400 hover:text-slate-200"
                }`}
              >
                Section {i + 1}
              </button>
            ))}
          </div>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-white">{activeSection.title}</h3>
            <span className="font-data text-sm text-slate-400">{sectionScore.correct}/{sectionScore.total} correct</span>
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="lg:sticky lg:top-20 lg:self-start">
              <SectionAudioPlayer section={activeSection} />
            </div>
            <div>
              {activeSection.questionGroups.map((g, gi) => (
                <QuestionGroupRenderer key={gi} group={g} answers={attempt.answers} onAnswerChange={() => {}} review resultsById={resultsById} />
              ))}
            </div>
          </div>
        </>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-3">
        <PrimaryButton onClick={onBack} icon={ArrowRight}>Back to full tests</PrimaryButton>
        <GhostButton onClick={onHistory} icon={HistoryIcon}>View progress</GhostButton>
      </div>
    </div>
  );
}

/* ============================================================
   QUICK PRACTICE — single section at a time
   ============================================================ */
function SectionListScreen({ sectionAttempts, onSelectSection }) {
  const attemptBySection = useMemo(() => {
    const map = {};
    for (const a of sectionAttempts) if (!map[a.sectionId]) map[a.sectionId] = a;
    return map;
  }, [sectionAttempts]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">Quick Practice · Single Sections</div>
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">Drill one section at a time</h1>
        <p className="font-body mt-2 max-w-2xl text-sm text-slate-400">
          Prefer full timed tests? Head to the <span className="text-slate-200">Full Tests</span> tab. This view lets
          you isolate one section and its 10 questions to focus on a specific format — form filling, matching, or
          note completion.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ALL_SECTIONS.map((s) => {
          const a = attemptBySection[s.id];
          return (
            <button
              key={s.id}
              onClick={() => onSelectSection(s)}
              className="group flex flex-col items-start rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-left transition hover:border-emerald-500/40"
            >
              <div className="mb-2 flex w-full items-center justify-between">
                <TypeBadge tone="accent">Section {s.sectionNumber}</TypeBadge>
                {a ? <BandPill band={a.band} /> : null}
              </div>
              <div className="font-display text-base font-semibold text-slate-100 group-hover:text-white">{s.title}</div>
              <div className="font-body mt-1.5 text-xs text-slate-500">{countQuestions(s)} questions · from Test {s.testNumber}</div>
              <div className="font-body mt-3 inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                {a ? "Practice again" : "Start practising"} <ArrowRight className="h-3 w-3" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SectionRunnerScreen({ section, onBack, onSubmit }) {
  const [answers, setAnswers] = useState({});
  function setAnswer(id, val) {
    setAnswers((a) => ({ ...a, [id]: val }));
  }
  const total = countQuestions(section);
  const answeredCount = Object.values(answers).filter((v) => v && v.trim && v.trim() !== "").length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <button onClick={onBack} className="font-body mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
        <ChevronLeft className="h-4 w-4" /> Back to sections
      </button>
      <div className="mb-4 flex items-center justify-between">
        <span className="font-data text-xs uppercase tracking-widest text-slate-500">Quick Practice</span>
        <span className="font-data text-xs text-slate-500">{answeredCount}/{total} answered</span>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="lg:sticky lg:top-20 lg:self-start">
          <SectionAudioPlayer section={section} />
        </div>
        <div>
          {section.questionGroups.map((g, gi) => (
            <QuestionGroupRenderer key={gi} group={g} answers={answers} onAnswerChange={setAnswer} review={false} resultsById={null} />
          ))}
        </div>
      </div>
      <div className="mt-6 flex items-center justify-between border-t border-slate-800 pt-5">
        <span className="font-body text-xs text-slate-500">Graded instantly against the answer key — no waiting.</span>
        <PrimaryButton onClick={() => onSubmit(answers)} icon={Send}>Check answers</PrimaryButton>
      </div>
    </div>
  );
}

function SectionResultsScreen({ attempt, section, onBack, onRetry }) {
  const resultsById = useMemo(() => {
    const map = {};
    attempt.results.forEach((r) => { map[r.questionId] = r; });
    return map;
  }, [attempt]);
  const pct = Math.round((attempt.raw / attempt.total) * 100);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <button onClick={onBack} className="font-body mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
        <ChevronLeft className="h-4 w-4" /> Back to sections
      </button>
      <div className="mb-6 rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 via-slate-900 to-slate-900 p-6 text-center sm:p-8">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">{section.title}</div>
        <div className="font-display text-5xl font-bold text-white">{attempt.raw} / {attempt.total}</div>
        <div className="font-body mt-2 text-sm text-slate-400">{pct}% correct</div>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="lg:sticky lg:top-20 lg:self-start">
          <SectionAudioPlayer section={section} />
        </div>
        <div>
          {section.questionGroups.map((g, gi) => (
            <QuestionGroupRenderer key={gi} group={g} answers={attempt.answers} onAnswerChange={() => {}} review resultsById={resultsById} />
          ))}
        </div>
      </div>
      <div className="mt-6">
        <PrimaryButton onClick={onRetry} icon={ArrowRight}>Back to sections</PrimaryButton>
      </div>
    </div>
  );
}

function gradeSectionOnly(section, userAnswers) {
  return gradeSection(section, userAnswers);
}

/* ============================================================
   HISTORY / PROGRESS SCREEN
   ============================================================ */
function HistoryScreen({ testAttempts = [], sectionAttempts = [], onOpenTestAttempt, onOpenSectionAttempt, onBack }) {
  const avgBand = testAttempts.length ? fmtBand(testAttempts.reduce((s, a) => s + a.band, 0) / testAttempts.length) : "—";
  const trend = useMemo(() => [...testAttempts].reverse().map((a, i) => ({ attempt: i + 1, band: a.band })), [testAttempts]);

  if (testAttempts.length === 0 && sectionAttempts.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <HistoryIcon className="mx-auto mb-4 h-10 w-10 text-slate-700" />
        <h2 className="font-display text-2xl font-bold text-white">No attempts yet</h2>
        <p className="font-body mx-auto mt-2 max-w-md text-sm text-slate-500">
          Complete a full test or a quick section and your progress will show up here.
        </p>
        <PrimaryButton onClick={onBack} className="mx-auto mt-6" icon={ArrowRight}>Go to full tests</PrimaryButton>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-3xl font-bold text-white">Your progress</h1>
      <p className="font-body mt-2 text-slate-400">Every attempt, scored and tracked over time.</p>

      <div className="mt-8">
        <div className="font-data mb-3 text-xs uppercase tracking-widest text-emerald-400">Full tests</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatReadout label="Tests completed" value={`${new Set(testAttempts.map((a) => a.testId)).size}/30`} />
          <StatReadout label="Total attempts" value={testAttempts.length} />
          <StatReadout label="Avg. band" value={avgBand} />
          <StatReadout label="Latest band" value={testAttempts.length ? fmtBand(testAttempts[0].band) : "—"} />
        </div>

        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="font-body mb-3 text-sm font-semibold text-slate-200">Band trend</div>
          {trend.length > 1 ? (
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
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
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Raw score</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Band</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500"></th>
                </tr>
              </thead>
              <tbody>
                {testAttempts.map((a, i) => (
                  <tr key={a.id} className={i % 2 === 0 ? "bg-slate-950" : "bg-slate-900/40"}>
                    <td className="font-data px-4 py-2.5 text-xs text-slate-500">{new Date(a.date).toLocaleDateString()}</td>
                    <td className="font-body px-4 py-2.5 text-slate-200">Test {a.testNumber}</td>
                    <td className="font-data px-4 py-2.5 text-xs text-slate-500">{a.raw}/{a.total}</td>
                    <td className="px-4 py-2.5"><BandPill band={a.band} /></td>
                    <td className="px-4 py-2.5 text-right">
                      <button onClick={() => onOpenTestAttempt(a)} className="font-body text-xs font-medium text-emerald-400 hover:underline">Review</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      {sectionAttempts.length > 0 ? (
        <div className="mt-10">
          <div className="font-data mb-3 text-xs uppercase tracking-widest text-slate-500">Quick practice</div>
          <div className="overflow-hidden rounded-xl border border-slate-800">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-900">
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Date</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Section</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Score</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500"></th>
                </tr>
              </thead>
              <tbody>
                {sectionAttempts.map((a, i) => {
                  const s = ALL_SECTIONS.find((ss) => ss.id === a.sectionId);
                  return (
                    <tr key={a.id} className={i % 2 === 0 ? "bg-slate-950" : "bg-slate-900/40"}>
                      <td className="font-data px-4 py-2.5 text-xs text-slate-500">{new Date(a.date).toLocaleDateString()}</td>
                      <td className="font-body px-4 py-2.5 text-slate-200">{s ? s.title : "—"}</td>
                      <td className="font-data px-4 py-2.5 text-xs text-slate-500">{a.raw}/{a.total}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button onClick={() => onOpenSectionAttempt(a)} className="font-body text-xs font-medium text-emerald-400 hover:underline">Review</button>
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
   HEADER
   ============================================================ */
function Header({ screen, setScreen }) {
  const tabs = [
    { id: "tests", label: "Full Tests", icon: Layers },
    { id: "bank", label: "Quick Practice", icon: Home },
    { id: "history", label: "Progress", icon: HistoryIcon },
  ];
  return (
    <div className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500">
            <Sparkles className="h-4 w-4 text-slate-950" />
          </div>
          <div>
            <div className="font-display text-sm font-bold leading-none text-white">Listening Lab</div>
            <div className="font-data text-xs leading-none text-slate-500">IELTS PRACTICE · BROWSER TTS AUDIO</div>
          </div>
        </div>
        <nav className="flex items-center gap-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active =
              screen === t.id ||
              (t.id === "tests" && (screen === "testRunner" || screen === "testResults")) ||
              (t.id === "bank" && (screen === "sectionRunner" || screen === "sectionResults"));
            return (
              <button
                key={t.id}
                onClick={() => setScreen(t.id)}
                className={`font-body flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  active ? "bg-slate-800 text-white" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

/* ============================================================
   MAIN APP
   ============================================================ */
export default function App() {
  const [screen, setScreen] = useState("tests");

  const [activeTest, setActiveTest] = useState(null);
  const [testAttempts, setTestAttempts] = useState([]);
  const [currentTestAttempt, setCurrentTestAttempt] = useState(null);

  const [activeSection, setActiveSection] = useState(null);
  const [sectionAttempts, setSectionAttempts] = useState([]);
  const [currentSectionAttempt, setCurrentSectionAttempt] = useState(null);

  useEffect(() => {
    let mounted = true;
    loadFromStorage(STORAGE_KEY_TESTS).then((a) => { if (mounted) setTestAttempts(a); });
    loadFromStorage(STORAGE_KEY_SECTIONS).then((a) => { if (mounted) setSectionAttempts(a); });
    return () => { mounted = false; };
  }, []);

  function goToTests() {
    setScreen("tests");
    setActiveTest(null);
  }
  function goToBank() {
    setScreen("bank");
    setActiveSection(null);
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
    const test = LISTENING_TESTS.find((t) => t.id === attempt.testId) || null;
    setActiveTest(test);
    setCurrentTestAttempt(attempt);
    setScreen("testResults");
  }

  function selectSection(s) {
    setActiveSection(s);
    setScreen("sectionRunner");
  }
  function handleSectionSubmit(answers) {
    const graded = gradeSectionOnly(activeSection, answers);
    const attempt = {
      id: `ls-${Date.now()}`,
      sectionId: activeSection.id,
      date: new Date().toISOString(),
      raw: graded.raw,
      total: graded.total,
      band: rawToBand(Math.round((graded.raw / graded.total) * 40)),
      answers,
      results: graded.results,
    };
    const next = [attempt, ...sectionAttempts];
    setSectionAttempts(next);
    saveToStorage(STORAGE_KEY_SECTIONS, next);
    setCurrentSectionAttempt(attempt);
    setScreen("sectionResults");
  }
  function openSectionAttempt(attempt) {
    const s = ALL_SECTIONS.find((ss) => ss.id === attempt.sectionId) || null;
    setActiveSection(s);
    setCurrentSectionAttempt(attempt);
    setScreen("sectionResults");
  }

  function handleNav(s) {
    if (s === "bank") return goToBank();
    if (s === "tests") return goToTests();
    setScreen(s);
  }

  return (
    <div className="min-h-screen bg-slate-950">
      <FontLoader />
      <Header screen={screen} setScreen={handleNav} />

      {screen === "tests" && (
        <TestListScreen testAttempts={testAttempts} onStartTest={startTest} onViewResult={openTestAttempt} />
      )}

      {screen === "testRunner" && activeTest && (
        <TestRunnerScreen key={activeTest.id} test={activeTest} onExit={goToTests} onComplete={handleTestComplete} />
      )}

      {screen === "testResults" && currentTestAttempt && (
        <ListeningResultsScreen
          attempt={currentTestAttempt}
          test={activeTest}
          onBack={goToTests}
          onRetry={goToTests}
          onHistory={() => setScreen("history")}
        />
      )}

      {screen === "bank" && (
        <SectionListScreen sectionAttempts={sectionAttempts} onSelectSection={selectSection} />
      )}

      {screen === "sectionRunner" && activeSection && (
        <SectionRunnerScreen key={activeSection.id} section={activeSection} onBack={goToBank} onSubmit={handleSectionSubmit} />
      )}

      {screen === "sectionResults" && currentSectionAttempt && activeSection && (
        <SectionResultsScreen attempt={currentSectionAttempt} section={activeSection} onBack={goToBank} onRetry={goToBank} />
      )}

      {screen === "history" && (
        <HistoryScreen
          testAttempts={testAttempts}
          sectionAttempts={sectionAttempts}
          onOpenTestAttempt={openTestAttempt}
          onOpenSectionAttempt={openSectionAttempt}
          onBack={goToTests}
        />
      )}
    </div>
  );
}
