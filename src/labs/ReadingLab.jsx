import { useState, useEffect, useMemo, useRef } from "react";
import {
  Clock, ChevronLeft, ArrowRight, Check, History as HistoryIcon, Send,
} from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import data from "../../ielts-reading.json";
import {
  normalize, answerMatches, fmtBand, formatTime, loadFromStorage, saveToStorage, TypeBadge, StatReadout, BandPill, PrimaryButton, GhostButton, questionRange, QuestionsHeader, QuestionRow, TextAnswer, LabTabs, useUnsavedWork,
} from "../shared.jsx";

/* ============================================================
   HELPERS
   ============================================================ */

// Official-style Academic Reading raw score -> band conversion.
// Cambridge fixes this per test version; individual papers can shift ~1 mark.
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
function gradeTest(test, userAnswers) {
  const results = [];
  let raw = 0;
  test.passages.forEach((passage, pIdx) => {
    passage.questionGroups.forEach((group) => {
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
          passageIndex: pIdx,
          passageTitle: passage.title,
          type: group.type,
          prompt: q.prompt,
          userAnswer: userAnswer || "(blank)",
          correctAnswer: correctDisplay,
          correct,
        });
      });
    });
  });
  results.sort((a, b) => a.number - b.number);
  return { raw, total: results.length, band: rawToBand(raw), results };
}

function countQuestions(passage) {
  return passage.questionGroups.reduce((s, g) => s + g.questions.length, 0);
}

const READING_TESTS = data.tests;
const ALL_PASSAGES = READING_TESTS.flatMap((t) => t.passages.map((p) => ({ ...p, testNumber: t.number })));

/* ============================================================
   STORAGE
   ============================================================ */
const STORAGE_KEY_TESTS = "reading-lab-test-attempts";
const STORAGE_KEY_PASSAGES = "reading-lab-passage-attempts";

/* ============================================================
   PASSAGE READER
   ============================================================ */
function PassageReader({ passage }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">
      <div className="mb-3 flex items-center gap-2">
        <TypeBadge tone="accent">{passage.topicArea}</TypeBadge>
        <TypeBadge>{passage.difficulty}</TypeBadge>
      </div>
      <h3 className="font-display mb-3 text-xl font-bold text-white">{passage.title}</h3>
      <div className="space-y-3">
        {passage.paragraphs.map((para) => (
          <div key={para.label} className="flex gap-3">
            <div className="font-data flex h-6 w-6 flex-shrink-0 items-center justify-center rounded bg-slate-800 text-xs font-bold text-emerald-400">
              {para.label}
            </div>
            <p className="font-body text-sm leading-relaxed text-slate-300">{para.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   QUESTION GROUP RENDERER
   Handles all question types; in review mode shows correct/
   incorrect state and reveals correct answers.
   ============================================================ */
function ToggleAnswer({ options, value, onChange, review, correct, disabled }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((opt) => {
        const active = value === opt;
        let cls = "border-slate-700 text-slate-400 hover:border-slate-500";
        if (active && !review) cls = "border-emerald-500 bg-emerald-500/10 text-emerald-300";
        if (review) {
          if (opt === correct) cls = "border-emerald-500 bg-emerald-500/10 text-emerald-300";
          else if (active && opt !== correct) cls = "border-red-500 bg-red-500/10 text-red-300";
        }
        return (
          <button
            key={opt}
            disabled={disabled}
            onClick={() => onChange(opt)}
            className={`font-data rounded-md border px-2.5 py-1 text-xs font-semibold transition ${cls}`}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}

/* ============================================================
   OFFICIAL-STYLE INSTRUCTIONS — generated dynamically so box
   numbers always match the actual question range, exactly the
   way Cambridge phrases each task type on the real paper.
   ============================================================ */
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"];

function officialInstructions(group) {
  const range = questionRange(group.questions);
  switch (group.type) {
    case "tfng":
      return `Do the following statements agree with the information given in the passage?\n\nIn boxes ${range} on your answer sheet, write\n\nTRUE\u2003\u2003if the statement agrees with the information\nFALSE\u2003\u2003if the statement contradicts the information\nNOT GIVEN\u2003\u2003if there is no information on this`;
    case "ynng":
      return `Do the following statements agree with the claims of the writer?\n\nIn boxes ${range} on your answer sheet, write\n\nYES\u2003\u2003if the statement agrees with the claims of the writer\nNO\u2003\u2003if the statement contradicts the claims of the writer\nNOT GIVEN\u2003\u2003if it is impossible to say what the writer thinks about this`;
    case "mc":
      return `Choose the correct letter, A, B, C or D.\n\nWrite your answers in boxes ${range} on your answer sheet.`;
    case "matching_heading": {
      const lastRoman = ROMAN[group.options.length - 1];
      return `The reading passage has ${group.questions.length} paragraphs. Choose the correct heading for each paragraph from the list of headings below.\n\nWrite the correct number, i\u2013${lastRoman}, in boxes ${range} on your answer sheet.\n\nNB There are more headings than paragraphs, so you will not use all of them.`;
    }
    case "matching_info": {
      const lastLetter = group.options[group.options.length - 1];
      return `Which paragraph contains the following information?\n\nWrite the correct letter, A\u2013${lastLetter}, in boxes ${range} on your answer sheet.\n\nNB You may use any letter more than once.`;
    }
    case "matching_ending": {
      const lastLetter = String.fromCharCode(65 + group.options.length - 1);
      return `Complete each sentence with the correct ending, A\u2013${lastLetter}, below.\n\nWrite the correct letter in boxes ${range} on your answer sheet.`;
    }
    case "completion":
      return `Complete the ${group.summaryTemplate ? "summary" : "sentences"} below.\n\nChoose ${group.wordLimit} from the passage for each answer.\n\nWrite your answers in boxes ${range} on your answer sheet.`;
    case "short_answer":
      return `Answer the questions below.\n\nChoose ${group.wordLimit} from the passage for each answer.\n\nWrite your answers in boxes ${range} on your answer sheet.`;
    default:
      return "";
  }
}

function QuestionGroupRenderer({ group, answers, onAnswerChange, review, resultsById }) {
  const setAns = (id, val) => onAnswerChange(id, val);

  if (group.type === "tfng" || group.type === "ynng") {
    const options = group.type === "tfng" ? ["TRUE", "FALSE", "NOT GIVEN"] : ["YES", "NO", "NOT GIVEN"];
    return (
      <div className="mb-6">
        <QuestionsHeader group={group} />
        <p className="font-body mb-3 whitespace-pre-line text-xs italic leading-relaxed text-slate-500">{officialInstructions(group)}</p>
        {group.questions.map((q) => {
          const r = resultsById ? resultsById[q.id] : null;
          return (
            <QuestionRow key={q.id} number={q.number} review={review} isCorrect={r ? r.correct : false}>
              <p className="font-body mb-1.5 text-sm text-slate-200">{q.prompt}</p>
              <ToggleAnswer
                options={options}
                value={answers[q.id] || ""}
                onChange={(v) => setAns(q.id, v)}
                review={review}
                correct={q.correctAnswer}
                disabled={review}
              />
            </QuestionRow>
          );
        })}
      </div>
    );
  }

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

  if (group.type === "matching_heading") {
    return (
      <div className="mb-6">
        <QuestionsHeader group={group} />
        <p className="font-body mb-3 whitespace-pre-line text-xs italic leading-relaxed text-slate-500">{officialInstructions(group)}</p>
        <div className="mb-3 rounded-lg border border-slate-800 bg-slate-900/60 p-3">
          <div className="font-data mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">List of Headings</div>
          {group.options.map((opt, i) => (
            <p key={i} className="font-body text-xs text-slate-400">
              <span className="font-data text-slate-600">{ROMAN[i]}.</span> {opt}
            </p>
          ))}
        </div>
        {group.questions.map((q) => {
          const r = resultsById ? resultsById[q.id] : null;
          return (
            <QuestionRow key={q.id} number={q.number} review={review} isCorrect={r ? r.correct : false}>
              <p className="font-body mb-1.5 text-sm font-semibold text-slate-200">{q.prompt}</p>
              <select
                value={answers[q.id] || ""}
                onChange={(e) => setAns(q.id, e.target.value)}
                disabled={review}
                className={`font-data rounded-lg border bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none ${
                  review ? (r && r.correct ? "border-emerald-500/60" : "border-red-500/60") : "border-slate-700"
                }`}
              >
                <option value="">— choose —</option>
                {group.options.map((opt, i) => (
                  <option key={i} value={ROMAN[i]}>
                    {ROMAN[i]}. {opt}
                  </option>
                ))}
              </select>
              {review && r && !r.correct ? (
                <span className="font-body ml-2 text-xs text-emerald-400">
                  Correct: {q.correctAnswer}. {group.options[ROMAN.indexOf(q.correctAnswer)]}
                </span>
              ) : null}
            </QuestionRow>
          );
        })}
      </div>
    );
  }

  if (group.type === "matching_info" || group.type === "matching_ending") {
    return (
      <div className="mb-6">
        <QuestionsHeader group={group} />
        <p className="font-body mb-3 whitespace-pre-line text-xs italic leading-relaxed text-slate-500">{officialInstructions(group)}</p>
        {group.type === "matching_ending" ? (
          <div className="mb-3 rounded-lg border border-slate-800 bg-slate-900/60 p-3">
            {group.options.map((opt, i) => (
              <p key={i} className="font-body text-xs text-slate-400">
                <span className="font-data text-slate-600">{String.fromCharCode(65 + i)}.</span> {opt}
              </p>
            ))}
          </div>
        ) : null}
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
                {group.options.map((opt, i) => (
                  <option key={i} value={group.type === "matching_ending" ? opt : opt}>
                    {group.type === "matching_ending" ? `${String.fromCharCode(65 + i)}. ${opt}` : opt}
                  </option>
                ))}
              </select>
              {review && r && !r.correct ? (
                <span className="font-body ml-2 text-xs text-emerald-400">
                  Correct: {group.type === "matching_ending" ? `${String.fromCharCode(65 + group.options.indexOf(q.correctAnswer))}. ${q.correctAnswer}` : q.correctAnswer}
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
   TEST LIST SCREEN (Full Tests)
   ============================================================ */
function ReadingTestCard({ test, attempt, onStart, onViewResult }) {
  return (
    <div className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/60 p-4 transition hover:border-emerald-500/40">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="font-data text-xs font-bold tracking-wide text-slate-500">TEST {String(test.number).padStart(2, "0")}</span>
        {attempt ? <BandPill band={attempt.band} /> : <span className="font-data text-xs text-slate-600">Not started</span>}
      </div>
      {test.passages.map((p, i) => (
        <div key={p.id} className="mb-1 flex items-center gap-1.5">
          <span className="font-data text-xs text-slate-600">P{i + 1}</span>
          <span className="font-body text-xs text-slate-300">{p.title}</span>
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
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">Module File // IELTS Academic Reading</div>
        <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">
          30 full mock tests.<br />Real answer-key grading.
        </h1>
        <p className="font-body mt-3 max-w-2xl text-slate-400">
          Each test is 3 original passages and 40 questions, exactly like the real exam — 60 minutes, every official
          question type. Every answer is checked against a fixed key, instantly, the same way the real test works.
        </p>
        <div className="mt-6 grid grid-cols-3 gap-3 sm:max-w-md">
          <StatReadout label="Tests" value="30" />
          <StatReadout label="Completed" value={`${completedCount}/30`} />
          <StatReadout label="Avg. band" value={avgBand} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {READING_TESTS.map((test) => (
          <ReadingTestCard key={test.id} test={test} attempt={attemptByTest[test.id]} onStart={onStartTest} onViewResult={onViewResult} />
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
  const [seconds, setSeconds] = useState(60 * 60);
  const [running, setRunning] = useState(true);
  const intervalRef = useRef(null);

  useEffect(() => {
    if (running) intervalRef.current = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(intervalRef.current);
  }, [running]);

  function setAnswer(id, val) {
    setAnswers((a) => ({ ...a, [id]: val }));
  }

  const activePassage = test.passages[activeIdx];
  const answeredCount = Object.values(answers).filter((v) => v && v.trim && v.trim() !== "").length;

  function handleFinish() {
    setRunning(false);
    const result = gradeTest(test, answers);
    onComplete({
      id: `rt-${Date.now()}`,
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
            <Clock className={`h-3.5 w-3.5 ${seconds < 300 ? "text-red-400" : "text-slate-500"}`} />
            <span className={`font-data text-sm font-bold ${seconds < 300 ? "text-red-400" : "text-slate-100"}`}>{formatTime(seconds)}</span>
          </div>
        </div>
      </div>

      <div className="mb-4 flex gap-2">
        {test.passages.map((p, i) => (
          <button
            key={p.id}
            onClick={() => setActiveIdx(i)}
            className={`font-body flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition ${
              activeIdx === i ? "bg-emerald-500 text-slate-950" : "bg-slate-900 text-slate-400 hover:text-slate-200"
            }`}
          >
            Passage {i + 1}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="lg:sticky lg:top-20 lg:self-start">
          <PassageReader passage={activePassage} />
        </div>
        <div>
          {activePassage.questionGroups.map((g, gi) => (
            <QuestionGroupRenderer key={gi} group={g} answers={answers} onAnswerChange={setAnswer} review={false} resultsById={null} />
          ))}
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between border-t border-slate-800 pt-5">
        <span className="font-body text-xs text-slate-500">Answers are saved as you move between passages — nothing is lost.</span>
        <PrimaryButton onClick={handleFinish} icon={Send}>Finish test &amp; see results</PrimaryButton>
      </div>
    </div>
  );
}

/* ============================================================
   RESULTS / REVIEW SCREEN
   ============================================================ */
function ReadingResultsScreen({ attempt, test, onBack, onRetry, onHistory }) {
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

  const activePassage = test ? test.passages[activeIdx] : null;
  const passageScore = useMemo(() => {
    if (!activePassage) return { correct: 0, total: 0 };
    let correct = 0, total = 0;
    activePassage.questionGroups.forEach((g) => g.questions.forEach((q) => {
      total++;
      if (resultsById[q.id] && resultsById[q.id].correct) correct++;
    }));
    return { correct, total };
  }, [activePassage, resultsById]);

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
            {test.passages.map((p, i) => (
              <button
                key={p.id}
                onClick={() => setActiveIdx(i)}
                className={`font-body flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  activeIdx === i ? "bg-emerald-500 text-slate-950" : "bg-slate-900 text-slate-400 hover:text-slate-200"
                }`}
              >
                Passage {i + 1}
              </button>
            ))}
          </div>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-white">{activePassage.title}</h3>
            <span className="font-data text-sm text-slate-400">{passageScore.correct}/{passageScore.total} correct</span>
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="lg:sticky lg:top-20 lg:self-start">
              <PassageReader passage={activePassage} />
            </div>
            <div>
              {activePassage.questionGroups.map((g, gi) => (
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
   QUICK PRACTICE — single passage at a time
   ============================================================ */
function PassageListScreen({ passageAttempts, onSelectPassage }) {
  const attemptByPassage = useMemo(() => {
    const map = {};
    for (const a of passageAttempts) if (!map[a.passageId]) map[a.passageId] = a;
    return map;
  }, [passageAttempts]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">Quick Practice · Single Passages</div>
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">Drill one passage at a time</h1>
        <p className="font-body mt-2 max-w-2xl text-sm text-slate-400">
          Prefer full timed tests? Head to the <span className="text-slate-200">Full Tests</span> tab. This view lets
          you isolate one passage and its ~13 questions without the 60-minute clock.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ALL_PASSAGES.map((p) => {
          const a = attemptByPassage[p.id];
          return (
            <button
              key={p.id}
              onClick={() => onSelectPassage(p)}
              className="group flex flex-col items-start rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-left transition hover:border-emerald-500/40"
            >
              <div className="mb-2 flex w-full items-center justify-between">
                <TypeBadge tone="accent">{p.topicArea}</TypeBadge>
                {a ? <BandPill band={a.band} /> : null}
              </div>
              <div className="font-display text-base font-semibold text-slate-100 group-hover:text-white">{p.title}</div>
              <div className="font-body mt-1.5 text-xs text-slate-500">{p.difficulty} · {countQuestions(p)} questions · from Test {p.testNumber}</div>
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

function PassageRunnerScreen({ passage, onBack, onSubmit }) {
  const [answers, setAnswers] = useState({});
  function setAnswer(id, val) {
    setAnswers((a) => ({ ...a, [id]: val }));
  }
  const total = countQuestions(passage);
  const answeredCount = Object.values(answers).filter((v) => v && v.trim && v.trim() !== "").length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <button onClick={onBack} className="font-body mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
        <ChevronLeft className="h-4 w-4" /> Back to passages
      </button>
      <div className="mb-4 flex items-center justify-between">
        <span className="font-data text-xs uppercase tracking-widest text-slate-500">Quick Practice</span>
        <span className="font-data text-xs text-slate-500">{answeredCount}/{total} answered</span>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="lg:sticky lg:top-20 lg:self-start">
          <PassageReader passage={passage} />
        </div>
        <div>
          {passage.questionGroups.map((g, gi) => (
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

function gradePassage(passage, userAnswers) {
  const results = [];
  let raw = 0;
  passage.questionGroups.forEach((group) => {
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
      results.push({ questionId: q.id, number: q.number, userAnswer: userAnswer || "(blank)", correctAnswer: correctDisplay, correct });
    });
  });
  results.sort((a, b) => a.number - b.number);
  return { raw, total: results.length, results };
}

function PassageResultsScreen({ attempt, passage, onBack, onRetry }) {
  const resultsById = useMemo(() => {
    const map = {};
    attempt.results.forEach((r) => { map[r.questionId] = r; });
    return map;
  }, [attempt]);
  const pct = Math.round((attempt.raw / attempt.total) * 100);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <button onClick={onBack} className="font-body mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
        <ChevronLeft className="h-4 w-4" /> Back to passages
      </button>
      <div className="mb-6 rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 via-slate-900 to-slate-900 p-6 text-center sm:p-8">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">{passage.title}</div>
        <div className="font-display text-5xl font-bold text-white">{attempt.raw} / {attempt.total}</div>
        <div className="font-body mt-2 text-sm text-slate-400">{pct}% correct</div>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="lg:sticky lg:top-20 lg:self-start">
          <PassageReader passage={passage} />
        </div>
        <div>
          {passage.questionGroups.map((g, gi) => (
            <QuestionGroupRenderer key={gi} group={g} answers={attempt.answers} onAnswerChange={() => {}} review resultsById={resultsById} />
          ))}
        </div>
      </div>
      <div className="mt-6">
        <PrimaryButton onClick={onRetry} icon={ArrowRight}>Back to passages</PrimaryButton>
      </div>
    </div>
  );
}

/* ============================================================
   HISTORY / PROGRESS SCREEN
   ============================================================ */
function HistoryScreen({ testAttempts = [], passageAttempts = [], onOpenTestAttempt, onOpenPassageAttempt, onBack }) {
  const avgBand = testAttempts.length ? fmtBand(testAttempts.reduce((s, a) => s + a.band, 0) / testAttempts.length) : "—";
  const trend = useMemo(() => [...testAttempts].reverse().map((a, i) => ({ attempt: i + 1, band: a.band })), [testAttempts]);

  if (testAttempts.length === 0 && passageAttempts.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <HistoryIcon className="mx-auto mb-4 h-10 w-10 text-slate-700" />
        <h2 className="font-display text-2xl font-bold text-white">No attempts yet</h2>
        <p className="font-body mx-auto mt-2 max-w-md text-sm text-slate-500">
          Complete a full test or a quick passage and your progress will show up here.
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

      {passageAttempts.length > 0 ? (
        <div className="mt-10">
          <div className="font-data mb-3 text-xs uppercase tracking-widest text-slate-500">Quick practice</div>
          <div className="overflow-hidden rounded-xl border border-slate-800">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-900">
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Date</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Passage</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Score</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500"></th>
                </tr>
              </thead>
              <tbody>
                {passageAttempts.map((a, i) => {
                  const p = ALL_PASSAGES.find((pp) => pp.id === a.passageId);
                  return (
                    <tr key={a.id} className={i % 2 === 0 ? "bg-slate-950" : "bg-slate-900/40"}>
                      <td className="font-data px-4 py-2.5 text-xs text-slate-500">{new Date(a.date).toLocaleDateString()}</td>
                      <td className="font-body px-4 py-2.5 text-slate-200">{p ? p.title : "—"}</td>
                      <td className="font-data px-4 py-2.5 text-xs text-slate-500">{a.raw}/{a.total}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button onClick={() => onOpenPassageAttempt(a)} className="font-body text-xs font-medium text-emerald-400 hover:underline">Review</button>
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
export default function ReadingLab() {
  const [screen, setScreen] = useState("tests");

  const [activeTest, setActiveTest] = useState(null);
  const [testAttempts, setTestAttempts] = useState([]);
  const [currentTestAttempt, setCurrentTestAttempt] = useState(null);

  const [activePassage, setActivePassage] = useState(null);
  const [passageAttempts, setPassageAttempts] = useState([]);
  const [currentPassageAttempt, setCurrentPassageAttempt] = useState(null);

  useEffect(() => {
    let mounted = true;
    loadFromStorage(STORAGE_KEY_TESTS).then((a) => { if (mounted) setTestAttempts(a); });
    loadFromStorage(STORAGE_KEY_PASSAGES).then((a) => { if (mounted) setPassageAttempts(a); });
    return () => { mounted = false; };
  }, []);

  function goToTests() {
    setScreen("tests");
    setActiveTest(null);
  }
  function goToBank() {
    setScreen("bank");
    setActivePassage(null);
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
    const test = READING_TESTS.find((t) => t.id === attempt.testId) || null;
    setActiveTest(test);
    setCurrentTestAttempt(attempt);
    setScreen("testResults");
  }

  function selectPassage(p) {
    setActivePassage(p);
    setScreen("passageRunner");
  }
  function handlePassageSubmit(answers) {
    const graded = gradePassage(activePassage, answers);
    const attempt = {
      id: `rp-${Date.now()}`,
      passageId: activePassage.id,
      date: new Date().toISOString(),
      raw: graded.raw,
      total: graded.total,
      band: rawToBand(Math.round((graded.raw / graded.total) * 40)),
      answers,
      results: graded.results,
    };
    const next = [attempt, ...passageAttempts];
    setPassageAttempts(next);
    saveToStorage(STORAGE_KEY_PASSAGES, next);
    setCurrentPassageAttempt(attempt);
    setScreen("passageResults");
  }
  function openPassageAttempt(attempt) {
    const p = ALL_PASSAGES.find((pp) => pp.id === attempt.passageId) || null;
    setActivePassage(p);
    setCurrentPassageAttempt(attempt);
    setScreen("passageResults");
  }

  function handleNav(s) {
    if (s === "bank") return goToBank();
    if (s === "tests") return goToTests();
    setScreen(s);
  }

  return (
    <div>
      <LabTabs name="Reading" practiceId="bank" practiceScreens={["passageRunner", "passageResults"]} screen={screen} setScreen={handleNav} />

      {screen === "tests" && (
        <TestListScreen testAttempts={testAttempts} onStartTest={startTest} onViewResult={openTestAttempt} />
      )}

      {screen === "testRunner" && activeTest && (
        <TestRunnerScreen key={activeTest.id} test={activeTest} onExit={goToTests} onComplete={handleTestComplete} />
      )}

      {screen === "testResults" && currentTestAttempt && (
        <ReadingResultsScreen
          attempt={currentTestAttempt}
          test={activeTest}
          onBack={goToTests}
          onRetry={goToTests}
          onHistory={() => setScreen("history")}
        />
      )}

      {screen === "bank" && (
        <PassageListScreen passageAttempts={passageAttempts} onSelectPassage={selectPassage} />
      )}

      {screen === "passageRunner" && activePassage && (
        <PassageRunnerScreen key={activePassage.id} passage={activePassage} onBack={goToBank} onSubmit={handlePassageSubmit} />
      )}

      {screen === "passageResults" && currentPassageAttempt && activePassage && (
        <PassageResultsScreen attempt={currentPassageAttempt} passage={activePassage} onBack={goToBank} onRetry={goToBank} />
      )}

      {screen === "history" && (
        <HistoryScreen
          testAttempts={testAttempts}
          passageAttempts={passageAttempts}
          onOpenTestAttempt={openTestAttempt}
          onOpenPassageAttempt={openPassageAttempt}
          onBack={goToTests}
        />
      )}
    </div>
  );
}
