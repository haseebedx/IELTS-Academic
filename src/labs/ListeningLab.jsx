import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  Clock, ChevronLeft, ArrowRight, Check, Loader2, History as HistoryIcon, Send, Play, Square, Headphones, Users, Mic2, VolumeX,
} from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import data from "../../ielts-listening.json";
import {
  normalize, answerMatches, fmtBand, formatTime, loadFromStorage, saveToStorage, TypeBadge, StatReadout, BandPill, PrimaryButton, GhostButton, questionRange, QuestionsHeader, QuestionRow, TextAnswer, LabTabs, useUnsavedWork,
} from "../shared.jsx";

/* ============================================================
   HELPERS
   ============================================================ */

// Official-style Listening raw score -> band conversion.
// Same single table applies to both Academic and General Training.
const BAND_TABLE = data.bandScoreTable;
function rawToBand(raw) {
  for (const row of BAND_TABLE) {
    if (raw >= row.min) return row.band;
  }
  return 2.0;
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
function useSectionAudio(turns, alreadyPlayed) {
  const [supported, setSupported] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [playedOnce, setPlayedOnce] = useState(alreadyPlayed);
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
      if (!v || !v.length) return;
      // The scripts are English, so only fall back to other voices if there is no English one.
      const english = v.filter((x) => /^en/i.test(x.lang));
      voicesRef.current = english.length ? english : v;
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

/* ============================================================
   SECTION AUDIO PLAYER — the "exact replica" piece.
   Plays once by default (real exam behaviour); a clearly-labelled
   practice override allows replay. Uses the browser's own
   text-to-speech voices — never claims to be human narration.
   ============================================================ */
function SectionAudioPlayer({ section, alreadyPlayed = false, onPlay }) {
  const { supported, playing, playedOnce, turnIndex, play, stop } = useSectionAudio(section.turns, alreadyPlayed);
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
            <PrimaryButton onClick={() => { if (onPlay) onPlay(); play(); }} disabled={!canPlay} icon={playing ? Loader2 : Play}>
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

const LISTENING_TESTS = data.tests;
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
  useUnsavedWork();
  const [activeIdx, setActiveIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [seconds, setSeconds] = useState(0);
  const [playedIds, setPlayedIds] = useState([]); // sections whose one play has been used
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
          <SectionAudioPlayer
            key={activeSection.id}
            section={activeSection}
            alreadyPlayed={playedIds.includes(activeSection.id)}
            onPlay={() => setPlayedIds((ids) => [...ids, activeSection.id])}
          />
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
              <SectionAudioPlayer key={activeSection.id} section={activeSection} />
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
   MAIN APP
   ============================================================ */
export default function ListeningLab() {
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
    <div>
      <LabTabs name="Listening" practiceId="bank" practiceScreens={["sectionRunner", "sectionResults"]} screen={screen} setScreen={handleNav} />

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
