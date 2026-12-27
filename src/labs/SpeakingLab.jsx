import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  Clock, CheckCircle2, ChevronLeft, ArrowRight, BarChart2, Target, Mic, Play, Square, Loader2, Volume2, Users, Mic2, History as HistoryIcon, RefreshCw, Send, Sparkles, AlertTriangle, Info,
} from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import data from "../../ielts-speaking.json";
import { gradeWithClaude } from "../grading.js";
import {
  fmtBand, formatTime, roundToHalf, wordCount, loadFromStorage, saveToStorage, TypeBadge, StatReadout, BandPill, PrimaryButton, GhostButton, LabTabs, useUnsavedWork, AiScoringNotice,
} from "../shared.jsx";

/* ============================================================
   BAND RUBRIC — paraphrased in our own words, not the verbatim
   official band descriptor document. Three scoreable criteria only.
   Pronunciation is deliberately excluded: it cannot be judged from
   a text transcript, and we don't pretend otherwise (see the
   SCORING HONESTY note near the scorer function below).
   ============================================================ */
const SPEAKING_RUBRIC = data.scoringRubric;

async function gradeSpeaking({ partLabel, contextText, transcriptText }) {
  const wc = wordCount(transcriptText);
  const promptText = `You are an experienced, calibrated IELTS Speaking examiner. Score the following spoken response strictly according to the rubric below. Base every score and comment only on the actual transcript given.

RUBRIC:
${SPEAKING_RUBRIC}

TEST PART: ${partLabel}
QUESTION / TASK CONTEXT:
"${contextText}"

STUDENT'S SPOKEN RESPONSE, AS TRANSCRIBED (word count: ${wc}):
"""
${transcriptText}
"""

Respond with ONLY valid JSON, no markdown code fences, no commentary before or after, exactly matching this shape:
{"criteria":{"fluency":{"band":0,"feedback":""},"lexical":{"band":0,"feedback":""},"grammar":{"band":0,"feedback":""}},"strengths":["",""],"improvements":["",""]}

Rules: band values must be multiples of 0.5 between 2 and 9. Each feedback string: 1-2 sentences, specific to this response, under 30 words. strengths and improvements: exactly 2 short items each, under 14 words each. If the transcript is empty or under 5 words, give band 2 for all criteria and feedback noting there wasn't enough speech to assess.`;

  return gradeWithClaude(promptText);
}

function computeOverallBand(criteria) {
  const vals = [criteria.fluency.band, criteria.lexical.band, criteria.grammar.band];
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  return roundToHalf(avg);
}

/* ============================================================
   STORAGE
   ============================================================ */
const STORAGE_KEY_PRACTICE = "speaking-lab-practice-attempts";
const STORAGE_KEY_TESTS = "speaking-lab-test-attempts";

/* ============================================================
   SPEECH CAPTURE HOOK
   Two independent capabilities, gracefully degraded:
   - Live transcript via the browser's SpeechRecognition API
     (Chrome/Edge only — used for scoring). Falls back to a
     typed answer everywhere else.
   - Audio recording via MediaRecorder, attempted independently
     of transcript support, purely so the student can play back
     their own voice — this is NEVER sent anywhere or analysed,
     it's for self-review only (real pronunciation feedback has
     to come from a human or a dedicated audio tool, not this).
   ============================================================ */
function useSpeechCapture() {
  const [recognitionSupported, setRecognitionSupported] = useState(false);
  const [micSupported, setMicSupported] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [audioUrl, setAudioUrl] = useState(null);
  const [micError, setMicError] = useState(null);

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const baseTranscriptRef = useRef("");

  useEffect(() => {
    const SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
    setRecognitionSupported(!!SR);
    setMicSupported(typeof navigator !== "undefined" && !!navigator.mediaDevices && !!window.MediaRecorder);
  }, []);

  const start = useCallback(async () => {
    setMicError(null);
    setAudioUrl(null);
    setInterim("");
    chunksRef.current = [];
    baseTranscriptRef.current = transcript ? transcript + " " : "";

    const SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (SR) {
      const recognition = new SR();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";
      recognition.onresult = (event) => {
        let finalChunk = "";
        let interimChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) finalChunk += res[0].transcript + " ";
          else interimChunk += res[0].transcript;
        }
        if (finalChunk) {
          baseTranscriptRef.current = (baseTranscriptRef.current + finalChunk).replace(/\s+/g, " ");
          setTranscript(baseTranscriptRef.current.trim());
        }
        setInterim(interimChunk);
      };
      recognition.onerror = (e) => {
        // Only silence is worth restarting after (see onend); anything else would loop.
        if (e.error !== "no-speech") recognitionRef.current = null;
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          setMicError("Microphone access was blocked, so live transcription can't run. You can still type your answer below.");
        }
      };
      recognition.onend = () => {
        // Some browsers end recognition on brief silence; if we're still
        // meant to be recording, restart it seamlessly.
        if (recognitionRef.current === recognition) {
          try { recognition.start(); } catch (e) { /* already stopped elsewhere */ }
        }
      };
      try {
        recognition.start();
        recognitionRef.current = recognition;
      } catch (e) { /* ignore double-start */ }
    }

    if (typeof navigator !== "undefined" && navigator.mediaDevices && window.MediaRecorder) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        const mr = new MediaRecorder(stream);
        mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
        mr.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: mr.mimeType || "audio/webm" });
          setAudioUrl(URL.createObjectURL(blob));
          stream.getTracks().forEach((t) => t.stop());
        };
        mr.start();
        mediaRecorderRef.current = mr;
      } catch (e) {
        setMicError((prev) => prev || "Microphone access wasn't available, so there's no audio playback for this answer — live transcription may still work.");
      }
    }

    setRecording(true);
  }, [transcript]);

  const stop = useCallback(() => {
    if (recognitionRef.current) {
      const r = recognitionRef.current;
      recognitionRef.current = null;
      try { r.stop(); } catch (e) { /* already stopped */ }
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try { mediaRecorderRef.current.stop(); } catch (e) { /* already stopped */ }
    }
    setRecording(false);
    setInterim("");
  }, []);

  const reset = useCallback(() => {
    setTranscript("");
    setInterim("");
    setAudioUrl(null);
    setMicError(null);
    baseTranscriptRef.current = "";
  }, []);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) { try { recognitionRef.current.stop(); } catch (e) {} }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") { try { mediaRecorderRef.current.stop(); } catch (e) {} }
      if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); }
    };
  }, []);

  return {
    recognitionSupported, micSupported, recording, transcript, interim, audioUrl, micError,
    start, stop, reset, setTranscript,
  };
}

/* ============================================================
   COUNTDOWN / STOPWATCH TIMER HOOK
   direction: "up" counts elapsed seconds; "down" counts seconds
   remaining from `seconds` and calls onComplete once at zero.
   ============================================================ */
function useTimer(direction, seconds, onComplete) {
  const [value, setValue] = useState(direction === "down" ? seconds : 0);
  const [running, setRunning] = useState(false);
  const intervalRef = useRef(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!running) return;
    intervalRef.current = setInterval(() => {
      setValue((v) => {
        if (direction === "down") {
          if (v <= 1) {
            clearInterval(intervalRef.current);
            setRunning(false);
            if (onCompleteRef.current) onCompleteRef.current();
            return 0;
          }
          return v - 1;
        }
        return v + 1;
      });
    }, 1000);
    return () => clearInterval(intervalRef.current);
  }, [running, direction]);

  function start() { setRunning(true); }
  function stop() { setRunning(false); if (intervalRef.current) clearInterval(intervalRef.current); }
  function reset(newSeconds) { setValue(direction === "down" ? (newSeconds ?? seconds) : 0); }

  return { value, running, start, stop, reset };
}

/* ============================================================
   RECORDER WIDGET — the shared piece every question uses.
   Shows a live transcript (or a typing fallback), a record
   button, playback of the student's own audio, and is always
   upfront that pronunciation isn't part of the AI score.
   ============================================================ */
function RecorderWidget({ capture, minSeconds = 0, autoStopSeconds = null, onAutoStop }) {
  const { recognitionSupported, micSupported, recording, transcript, interim, audioUrl, micError, start, stop, reset, setTranscript } = capture;
  const [elapsed, setElapsed] = useState(0);
  const intervalRef = useRef(null);

  useEffect(() => {
    if (recording) {
      intervalRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [recording]);

  useEffect(() => {
    if (autoStopSeconds && recording && elapsed >= autoStopSeconds) {
      stop();
      if (onAutoStop) onAutoStop();
    }
  }, [elapsed, autoStopSeconds, recording, stop, onAutoStop]);

  function handleStart() {
    setElapsed(0);
    start();
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Mic2 className="h-4 w-4 text-emerald-400" />
          <span className="font-body text-sm font-semibold text-slate-200">Your answer</span>
        </div>
        {recording ? (
          <span className="font-data flex items-center gap-1.5 text-xs text-red-400">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" /> {formatTime(elapsed)}
          </span>
        ) : null}
      </div>

      {!recognitionSupported ? (
        <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-400" />
          <p className="font-body text-xs text-amber-200">
            Your browser doesn't support live speech-to-text (try Chrome or Edge for that). Type what you'd say instead — it's still scored the same way.
          </p>
        </div>
      ) : null}

      {micError ? (
        <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-400" />
          <p className="font-body text-xs text-amber-200">{micError}</p>
        </div>
      ) : null}

      {recognitionSupported ? (
        <>
          <div className="mb-3 flex items-center gap-3">
            {!recording ? (
              <PrimaryButton onClick={handleStart} icon={Mic}>{transcript ? "Record again" : "Start speaking"}</PrimaryButton>
            ) : (
              <GhostButton onClick={stop} icon={Square} className="border-red-500/40 text-red-300 hover:border-red-400">Stop</GhostButton>
            )}
            {transcript && !recording ? (
              <GhostButton onClick={reset} icon={RefreshCw}>Clear</GhostButton>
            ) : null}
          </div>
          <div className="min-h-20 rounded-lg border border-slate-800 bg-slate-900/60 p-3">
            <p className="font-body text-sm leading-relaxed text-slate-300">
              {transcript}
              {interim ? <span className="text-slate-600"> {interim}</span> : null}
              {!transcript && !interim ? <span className="text-slate-600">Your live transcript will appear here as you speak.</span> : null}
            </p>
          </div>
        </>
      ) : (
        <textarea
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder="Type what you'd say out loud..."
          className="font-body min-h-24 w-full rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-sm text-slate-200 placeholder-slate-600 focus:border-emerald-500/50 focus:outline-none"
        />
      )}

      {audioUrl ? (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
          <Volume2 className="h-3.5 w-3.5 flex-shrink-0 text-emerald-400" />
          <audio controls src={audioUrl} className="h-8 w-full" />
        </div>
      ) : null}

      <p className="font-body mt-3 text-xs text-slate-600">
        {micSupported ? "Audio playback above is for your own review only — it's never uploaded or analysed. " : ""}
        Scoring below is based on what you actually said (the transcript), not how it sounded.
      </p>
    </div>
  );
}

/* ============================================================
   PRONUNCIATION HONESTY NOTE — shown wherever a band breakdown
   is displayed, right next to the other three criteria, not
   buried in fine print.
   ============================================================ */
function PronunciationNote() {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2.5">
      <Info className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-500" />
      <p className="font-body text-xs text-slate-500">
        <span className="font-semibold text-slate-400">Pronunciation isn't scored here.</span> The real IELTS test weighs it as a full quarter of your band, but it genuinely can't be judged from a text transcript — that needs a human examiner or dedicated audio analysis, which this tool doesn't have. Play back your own recording above and, ideally, get feedback from a teacher or fluent speaker on that specific criterion.
      </p>
    </div>
  );
}

/* ============================================================
   DATA: FULL SPEAKING TESTS
   Structure mirrors the real exam: Part 1 (Introduction &
   Interview, 3 topic areas), Part 2 (Individual Long Turn, one
   cue card), Part 3 (Two-Way Discussion, connected to Part 2).
   ============================================================ */
const SPEAKING_TESTS = data.tests;

/* ============================================================
   DATA: QUICK PRACTICE QUESTION BANK
   Exact-replica-style individual questions across all three
   parts, browsable one at a time — no full test required, no
   pressure to complete a set. This is the "just practise
   speaking to a real-format question" mode.
   ============================================================ */
const PRACTICE_PART1 = data.quickPractice.part1;
const PRACTICE_PART2 = data.quickPractice.part2;
const PRACTICE_PART3 = data.quickPractice.part3;

function flattenPart1(part1) {
  const flat = [];
  part1.topics.forEach((t) => {
    t.questions.forEach((q, i) => flat.push({ key: `${t.topic}-${i}`, topic: t.topic, question: q }));
  });
  return flat;
}

/* Strips the "Describe " prefix so the same cue-card title can be
   folded naturally into the examiner's Part 3 transition line —
   works for all 30 tests since every cue card follows that format. */
function topicPhrase(cueCardTitle) {
  return cueCardTitle.replace(/^Describe\s+/i, "");
}

function getTimeGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

/* ============================================================
   EXAMINER VOICE — speaks the examiner's own lines aloud using
   the browser's built-in text-to-speech, same honesty rules as
   the Listening lab: it's a synthesised voice, never claimed to
   be a real person, always replayable, never the only way to
   get the line (the text is always shown too).
   ============================================================ */
function useExaminerVoice() {
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const voiceRef = useRef(null);

  useEffect(() => {
    const ok = typeof window !== "undefined" && "speechSynthesis" in window;
    setSupported(ok);
    if (ok) {
      const pickVoice = () => {
        const voices = window.speechSynthesis.getVoices();
        voiceRef.current =
          voices.find((v) => /en[-_]GB/i.test(v.lang)) ||
          voices.find((v) => /^en/i.test(v.lang)) ||
          voices[0] ||
          null;
      };
      pickVoice();
      window.speechSynthesis.onvoiceschanged = pickVoice;
    }
    return () => { if (ok) window.speechSynthesis.cancel(); };
  }, []);

  const speak = useCallback((text) => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    if (voiceRef.current) utter.voice = voiceRef.current;
    utter.rate = 0.95;
    utter.onstart = () => setSpeaking(true);
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utter);
  }, [supported]);

  const stop = useCallback(() => {
    if (supported) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [supported]);

  return { supported, speaking, speak, stop };
}

function ExaminerLine({ text }) {
  const voice = useExaminerVoice();
  const spokenForRef = useRef(null);

  useEffect(() => {
    if (voice.supported && spokenForRef.current !== text) {
      spokenForRef.current = text;
      voice.speak(text);
    }
    return () => voice.stop();
  }, [text, voice.supported]);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-data flex items-center gap-1.5 text-xs uppercase tracking-wider text-slate-500">
          <Users className="h-3.5 w-3.5" /> Examiner
        </span>
        {voice.supported ? (
          <button onClick={() => voice.speak(text)} className="font-body inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:underline">
            <Volume2 className="h-3 w-3" /> {voice.speaking ? "Speaking..." : "Replay"}
          </button>
        ) : null}
      </div>
      <p className="font-display text-lg font-semibold leading-relaxed text-white">{text}</p>
      {!voice.supported ? (
        <p className="font-body mt-2 text-xs text-slate-600">Your browser doesn't support text-to-speech — just read this line as if the examiner said it.</p>
      ) : null}
    </div>
  );
}

/* ============================================================
   TEST RUNNER — steps through the full real-exam sequence:
   greeting & identity check -> Part 1 (interview across 3
   topics) -> Part 2 (examiner's instructions, cue card, prep
   timer, long turn, follow-ups) -> Part 3 transition & discussion
   -> closing line, then compiles one transcript for scoring, the
   same way a real 11-14 minute interview is judged holistically
   rather than question-by-question. The greeting/name exchange
   and every examiner script line are never sent for scoring —
   only the actual Part 1/2/3 answers are.
   ============================================================ */
function TestRunnerScreen({ test, onExit, onComplete }) {
  useUnsavedWork();
  const part1Flat = useMemo(() => flattenPart1(test.part1), [test]);
  const [phase, setPhase] = useState("greeting-name");
  const [fullName, setFullName] = useState("");
  const [preferredName, setPreferredName] = useState("");
  const [part1Idx, setPart1Idx] = useState(0);
  const [part1Answers, setPart1Answers] = useState({});
  const [part2Notes, setPart2Notes] = useState("");
  const [part2MainAnswer, setPart2MainAnswer] = useState("");
  const [part2FollowupIdx, setPart2FollowupIdx] = useState(0);
  const [part2FollowupAnswers, setPart2FollowupAnswers] = useState({});
  const [part3Idx, setPart3Idx] = useState(0);
  const [part3Answers, setPart3Answers] = useState({});
  const [error, setError] = useState(null);

  const greeting = useMemo(() => getTimeGreeting(), []);
  const capture = useSpeechCapture();
  const prepTimer = useTimer("down", 60, () => setPhase("part2-speak"));

  function commitAndReset() {
    const t = capture.transcript;
    capture.stop();
    capture.reset();
    return t;
  }

  function goToNextPart1() {
    const t = commitAndReset();
    setPart1Answers((a) => ({ ...a, [part1Flat[part1Idx].key]: t }));
    if (part1Idx < part1Flat.length - 1) {
      setPart1Idx((i) => i + 1);
    } else {
      setPhase("part2-instructions");
    }
  }

  function startPart2Prep() {
    setPhase("part2-prep");
    prepTimer.reset(60);
    prepTimer.start();
  }

  function skipPrep() {
    prepTimer.stop();
    setPhase("part2-speak");
  }

  function finishPart2Main() {
    const t = commitAndReset();
    setPart2MainAnswer(t);
    setPhase("part2-followup");
  }

  function goToNextPart2Followup() {
    const t = commitAndReset();
    setPart2FollowupAnswers((a) => ({ ...a, [part2FollowupIdx]: t }));
    if (part2FollowupIdx < test.part2.followUps.length - 1) {
      setPart2FollowupIdx((i) => i + 1);
    } else {
      setPhase("part3-transition");
    }
  }

  function goToNextPart3() {
    const t = commitAndReset();
    setPart3Answers((a) => ({ ...a, [part3Idx]: t }));
    if (part3Idx < test.part3.questions.length - 1) {
      setPart3Idx((i) => i + 1);
    } else {
      setPhase("closing");
    }
  }

  async function finishTest() {
    setPhase("finishing");
    setError(null);
    const lines = [];
    lines.push("PART 1 — INTRODUCTION AND INTERVIEW");
    part1Flat.forEach((q) => {
      const ans = part1Answers[q.key] || "";
      lines.push(`[${q.topic}] Q: ${q.question}\nA: ${ans || "(no answer given)"}`);
    });
    lines.push("\nPART 2 — INDIVIDUAL LONG TURN");
    lines.push(`Cue card: "${test.part2.cueCardTitle}" (${test.part2.bulletPoints.join("; ")})`);
    lines.push(`A: ${part2MainAnswer || "(no answer given)"}`);
    test.part2.followUps.forEach((q, i) => {
      lines.push(`Follow-up Q: ${q}\nA: ${part2FollowupAnswers[i] || "(no answer given)"}`);
    });
    lines.push("\nPART 3 — TWO-WAY DISCUSSION");
    test.part3.questions.forEach((q, i) => {
      lines.push(`Q: ${q}\nA: ${part3Answers[i] || "(no answer given)"}`);
    });
    const fullTranscript = lines.join("\n\n");

    try {
      const result = await gradeSpeaking({
        partLabel: "Full test (Parts 1-3)",
        contextText: `A full IELTS Speaking mock test covering: Part 1 topics ${test.part1.topics.map((t) => t.topic).join(", ")}; Part 2 cue card "${test.part2.cueCardTitle}"; Part 3 discussion connected to that cue card.`,
        transcriptText: fullTranscript,
      });
      const overall = computeOverallBand(result.criteria);
      onComplete({
        id: `st-${Date.now()}`,
        testId: test.id,
        testNumber: test.number,
        date: new Date().toISOString(),
        criteria: result.criteria,
        strengths: result.strengths,
        improvements: result.improvements,
        band: overall,
        transcript: fullTranscript,
      });
    } catch (e) {
      setError(e.message || "Something went wrong while scoring your test.");
      setPhase("closing");
    }
  }

  const totalPart1 = part1Flat.length;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <div className="mb-4 flex items-center justify-between">
        <button onClick={onExit} className="font-body inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
          <ChevronLeft className="h-4 w-4" /> Exit test
        </button>
        <TypeBadge tone="accent">Test {test.number}</TypeBadge>
      </div>

      {phase === "greeting-name" ? (
        <div>
          <ExaminerLine text={`${greeting}. My name's your examiner for today. Can you tell me your full name, please?`} />
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Say your full name out loud, then type it here..."
            className="font-body mt-4 w-full rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-sm text-slate-200 placeholder-slate-600 focus:border-emerald-500/50 focus:outline-none"
          />
          <div className="mt-4 flex justify-end">
            <PrimaryButton onClick={() => setPhase("greeting-nickname")} disabled={!fullName.trim()} icon={ArrowRight}>Continue</PrimaryButton>
          </div>
        </div>
      ) : null}

      {phase === "greeting-nickname" ? (
        <div>
          <ExaminerLine text="Thank you. And what shall I call you?" />
          <input
            value={preferredName}
            onChange={(e) => setPreferredName(e.target.value)}
            placeholder="Say it out loud, then type it here..."
            className="font-body mt-4 w-full rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-sm text-slate-200 placeholder-slate-600 focus:border-emerald-500/50 focus:outline-none"
          />
          <div className="mt-4 flex justify-end">
            <PrimaryButton onClick={() => setPhase("part1-transition")} disabled={!preferredName.trim()} icon={ArrowRight}>Continue</PrimaryButton>
          </div>
        </div>
      ) : null}

      {phase === "part1-transition" ? (
        <div>
          <ExaminerLine text={`Thank you, ${preferredName}. In this first part, I'd like to ask you some questions about yourself.`} />
          <div className="mx-auto mt-5 grid max-w-sm grid-cols-3 gap-2 text-left">
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
              <p className="font-data text-xs text-emerald-400">Part 1</p>
              <p className="font-body text-xs text-slate-500">Interview · {totalPart1} questions</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
              <p className="font-data text-xs text-emerald-400">Part 2</p>
              <p className="font-body text-xs text-slate-500">Long turn · 1 min prep + talk</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
              <p className="font-data text-xs text-emerald-400">Part 3</p>
              <p className="font-body text-xs text-slate-500">Discussion · {test.part3.questions.length} questions</p>
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <PrimaryButton onClick={() => setPhase("part1")} icon={Mic}>Begin Part 1</PrimaryButton>
          </div>
        </div>
      ) : null}

      {phase === "part1" ? (
        <div>
          <div className="mb-4">
            <div className="mb-1.5 flex items-center justify-between">
              <TypeBadge>Part 1 — Introduction &amp; Interview</TypeBadge>
              <span className="font-data text-xs text-slate-500">{part1Idx + 1} / {totalPart1}</span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${((part1Idx + 1) / totalPart1) * 100}%` }} />
            </div>
          </div>
          <ExaminerLine text={part1Flat[part1Idx].question} />
          <p className="font-data mb-4 mt-1.5 text-xs uppercase tracking-wider text-slate-600">Topic: {part1Flat[part1Idx].topic}</p>
          <RecorderWidget capture={capture} />
          {error ? <p className="font-body mt-3 text-xs text-red-400">{error}</p> : null}
          <div className="mt-5 flex justify-end">
            <PrimaryButton onClick={goToNextPart1} icon={ArrowRight}>
              {part1Idx < totalPart1 - 1 ? "Next question" : "Continue to Part 2"}
            </PrimaryButton>
          </div>
        </div>
      ) : null}

      {phase === "part2-instructions" ? (
        <div>
          <TypeBadge>Part 2 — Individual Long Turn</TypeBadge>
          <div className="mt-3">
            <ExaminerLine text="Now, I'm going to give you a topic, and I'd like you to talk about it for one to two minutes. Before you talk, you'll have one minute to think about what you're going to say. You can make notes if you wish. Do you understand?" />
          </div>
          <div className="mt-5 flex justify-end">
            <PrimaryButton onClick={startPart2Prep} icon={ArrowRight}>Yes, I understand</PrimaryButton>
          </div>
        </div>
      ) : null}

      {phase === "part2-prep" ? (
        <div>
          <TypeBadge>Part 2 — Individual Long Turn</TypeBadge>
          <div className="mt-3">
            <ExaminerLine text="All right. Here's your topic. Remember you have one to two minutes for this — I'll let you know when the time is up." />
          </div>
          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
            <p className="font-display text-lg font-bold text-white">{test.part2.cueCardTitle}</p>
            <p className="font-body mt-2 text-xs uppercase tracking-wider text-slate-500">You should say:</p>
            <ul className="font-body mt-1.5 space-y-1 text-sm text-slate-300">
              {test.part2.bulletPoints.map((b, i) => (
                <li key={i} className="flex gap-2"><span className="text-emerald-500">–</span> {b}</li>
              ))}
            </ul>
          </div>
          <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-4 py-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-emerald-400" />
              <span className="font-body text-sm text-slate-300">Preparation time</span>
            </div>
            <span className="font-data text-2xl font-bold text-emerald-400">{formatTime(prepTimer.value)}</span>
          </div>
          <textarea
            value={part2Notes}
            onChange={(e) => setPart2Notes(e.target.value)}
            placeholder="Jot down notes here — these aren't scored, just for you to glance at while speaking."
            className="font-body mt-3 min-h-20 w-full rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-sm text-slate-200 placeholder-slate-600 focus:border-emerald-500/50 focus:outline-none"
          />
          {!prepTimer.running ? (
            <GhostButton onClick={skipPrep} icon={ArrowRight} className="mt-4">I'm ready — start speaking now</GhostButton>
          ) : null}
        </div>
      ) : null}

      {phase === "part2-speak" ? (
        <div>
          <TypeBadge>Part 2 — Speak for 1–2 minutes</TypeBadge>
          <div className="mt-3">
            <ExaminerLine text="Can you start speaking now, please?" />
          </div>
          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
            <p className="font-display text-lg font-bold text-white">{test.part2.cueCardTitle}</p>
            {part2Notes ? (
              <p className="font-body mt-2 rounded-lg bg-slate-950 p-2.5 text-xs text-slate-400">Your notes: {part2Notes}</p>
            ) : null}
          </div>
          <div className="mt-4">
            <RecorderWidget capture={capture} autoStopSeconds={150} onAutoStop={finishPart2Main} />
          </div>
          <p className="font-body mt-2 text-xs text-slate-600">Aim for 1–2 minutes. Recording stops automatically at 2:30.</p>
          <div className="mt-5 flex justify-end">
            <PrimaryButton onClick={finishPart2Main} icon={ArrowRight}>Done speaking</PrimaryButton>
          </div>
        </div>
      ) : null}

      {phase === "part2-followup" ? (
        <div>
          <TypeBadge>Part 2 — Follow-up question</TypeBadge>
          <div className="mt-3">
            <ExaminerLine text={part2FollowupIdx === 0 ? `Thank you. ${test.part2.followUps[0]}` : test.part2.followUps[part2FollowupIdx]} />
          </div>
          <div className="mt-4"><RecorderWidget capture={capture} /></div>
          <div className="mt-5 flex justify-end">
            <PrimaryButton onClick={goToNextPart2Followup} icon={ArrowRight}>
              {part2FollowupIdx < test.part2.followUps.length - 1 ? "Next question" : "Continue to Part 3"}
            </PrimaryButton>
          </div>
        </div>
      ) : null}

      {phase === "part3-transition" ? (
        <div>
          <TypeBadge>Part 3 — Two-Way Discussion</TypeBadge>
          <div className="mt-3">
            <ExaminerLine text={`We've been talking about ${topicPhrase(test.part2.cueCardTitle)}, and I'd now like to discuss with you one or two more general questions related to this.`} />
          </div>
          <div className="mt-5 flex justify-end">
            <PrimaryButton onClick={() => setPhase("part3")} icon={ArrowRight}>Continue</PrimaryButton>
          </div>
        </div>
      ) : null}

      {phase === "part3" ? (
        <div>
          <div className="mb-4">
            <div className="mb-1.5 flex items-center justify-between">
              <TypeBadge>Part 3 — Two-Way Discussion</TypeBadge>
              <span className="font-data text-xs text-slate-500">{part3Idx + 1} / {test.part3.questions.length}</span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${((part3Idx + 1) / test.part3.questions.length) * 100}%` }} />
            </div>
          </div>
          <ExaminerLine text={test.part3.questions[part3Idx]} />
          {error ? <p className="font-body mt-3 text-xs text-red-400">{error}</p> : null}
          <div className="mt-4"><RecorderWidget capture={capture} /></div>
          <div className="mt-5 flex justify-end">
            <PrimaryButton onClick={goToNextPart3} icon={part3Idx < test.part3.questions.length - 1 ? ArrowRight : ArrowRight}>
              {part3Idx < test.part3.questions.length - 1 ? "Next question" : "Finish discussion"}
            </PrimaryButton>
          </div>
        </div>
      ) : null}

      {phase === "closing" ? (
        <div>
          <ExaminerLine text="Thank you. That is the end of the speaking test." />
          {error ? <p className="font-body mt-3 text-xs text-red-400">{error}</p> : null}
          <div className="mt-5 flex justify-end">
            <PrimaryButton onClick={finishTest} icon={Send}>See my results</PrimaryButton>
          </div>
        </div>
      ) : null}

      {phase === "finishing" ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          <p className="font-body mt-4 text-sm text-slate-400">Scoring your test against the band descriptors...</p>
        </div>
      ) : null}
    </div>
  );
}

/* ============================================================
   RESULTS SCREEN
   ============================================================ */
const CRITERION_LABELS = data.criterionLabels;

function CriterionCard({ label, band, feedback }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-body text-sm font-semibold text-slate-200">{label}</span>
        <BandPill band={band} />
      </div>
      <p className="font-body text-xs leading-relaxed text-slate-500">{feedback}</p>
    </div>
  );
}

function SpeakingResultsScreen({ attempt, test, onBack, onRetry, onHistory }) {
  const [revealed, setRevealed] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setRevealed(true), 150);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <button onClick={onBack} className="font-body mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
        <ChevronLeft className="h-4 w-4" /> Back to full tests
      </button>

      <div className="mb-6 rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 via-slate-900 to-slate-900 p-6 text-center sm:p-10">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">Test {attempt.testNumber} complete</div>
        <div className={`font-display mx-auto text-6xl font-bold text-white transition-all duration-700 sm:text-7xl ${revealed ? "scale-100 opacity-100" : "scale-90 opacity-0"}`}>
          {fmtBand(attempt.band)}
        </div>
        <p className="font-body mt-2 text-sm text-slate-400">Band score, averaged across Fluency, Lexical Resource, and Grammar</p>
      </div>

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {Object.keys(CRITERION_LABELS).map((key) => (
          <CriterionCard key={key} label={CRITERION_LABELS[key]} band={attempt.criteria[key].band} feedback={attempt.criteria[key].feedback} />
        ))}
      </div>

      <div className="mb-6"><PronunciationNote /></div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <p className="font-body mb-2 text-sm font-semibold text-emerald-400">What went well</p>
          <ul className="space-y-1.5">
            {(attempt.strengths || []).map((s, i) => (
              <li key={i} className="font-body flex gap-2 text-xs text-slate-400"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" /> {s}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <p className="font-body mb-2 text-sm font-semibold text-amber-400">Focus on next time</p>
          <ul className="space-y-1.5">
            {(attempt.improvements || []).map((s, i) => (
              <li key={i} className="font-body flex gap-2 text-xs text-slate-400"><Target className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-amber-500" /> {s}</li>
            ))}
          </ul>
        </div>
      </div>

      <button
        onClick={() => setShowTranscript((s) => !s)}
        className="font-body mb-6 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-300"
      >
        {showTranscript ? "Hide full transcript" : "Show full transcript"}
      </button>
      {showTranscript ? (
        <pre className="font-body mb-6 max-h-96 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs leading-relaxed text-slate-400">
          {attempt.transcript}
        </pre>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <PrimaryButton onClick={onRetry} icon={RefreshCw}>Retry this test</PrimaryButton>
        <GhostButton onClick={onHistory} icon={HistoryIcon}>View progress</GhostButton>
      </div>
    </div>
  );
}

/* ============================================================
   QUICK PRACTICE — browse individual, exact-replica-format
   questions across all three parts and just practise speaking.
   No pressure to finish a whole test; feedback is optional and
   scored one answer at a time.
   ============================================================ */
function QuickPracticeScreen({ onSaveAttempt }) {
  const [activePart, setActivePart] = useState(1);
  const [index, setIndex] = useState(0);
  const [prepRunning, setPrepRunning] = useState(false);
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [loadingFeedback, setLoadingFeedback] = useState(false);
  const [feedbackError, setFeedbackError] = useState(null);

  const capture = useSpeechCapture();
  const prepTimer = useTimer("down", 60, () => setPrepRunning(false));

  const bank = activePart === 1 ? PRACTICE_PART1 : activePart === 2 ? PRACTICE_PART2 : PRACTICE_PART3;
  const current = bank[index % bank.length];

  function switchPart(p) {
    setActivePart(p);
    setIndex(0);
    setNotes("");
    setFeedback(null);
    setFeedbackError(null);
    capture.stop();
    capture.reset();
    prepTimer.stop();
    prepTimer.reset(60);
    setPrepRunning(false);
  }

  function nextQuestion() {
    setIndex((i) => i + 1);
    setNotes("");
    setFeedback(null);
    setFeedbackError(null);
    capture.stop();
    capture.reset();
    prepTimer.stop();
    prepTimer.reset(60);
    setPrepRunning(false);
  }

  function startPrep() {
    setPrepRunning(true);
    prepTimer.reset(60);
    prepTimer.start();
  }

  async function getFeedback() {
    if (!capture.transcript || capture.transcript.trim().length < 5) {
      setFeedbackError("Record or type an answer first — there's not enough there to score yet.");
      return;
    }
    setLoadingFeedback(true);
    setFeedbackError(null);
    setFeedback(null);
    const contextText = activePart === 2
      ? `Cue card: "${current.cueCardTitle}" (${current.bulletPoints.join("; ")})`
      : `${current.topic ? `[${current.topic}] ` : ""}${current.question}`;
    try {
      const result = await gradeSpeaking({
        partLabel: `Quick Practice — Part ${activePart}`,
        contextText,
        transcriptText: capture.transcript,
      });
      const overall = computeOverallBand(result.criteria);
      setFeedback({ ...result, band: overall });
      onSaveAttempt({
        id: `sqp-${Date.now()}`,
        date: new Date().toISOString(),
        part: activePart,
        prompt: activePart === 2 ? current.cueCardTitle : current.question,
        band: overall,
        criteria: result.criteria,
      });
    } catch (e) {
      setFeedbackError(e.message || "Something went wrong while scoring your answer.");
    } finally {
      setLoadingFeedback(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">Quick Practice</h1>
      <p className="font-body mt-2 max-w-2xl text-sm text-slate-400">
        Pick a part and a question, and just speak — like rehearsing for the real interview. Feedback is optional and scores just this one answer.
      </p>

      <div className="mt-5 flex gap-2">
        {[1, 2, 3].map((p) => (
          <button
            key={p}
            onClick={() => switchPart(p)}
            className={`font-body flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition ${
              activePart === p ? "bg-emerald-500 text-slate-950" : "bg-slate-900 text-slate-400 hover:text-slate-200"
            }`}
          >
            Part {p}
          </button>
        ))}
      </div>

      <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        {activePart === 2 ? (
          <>
            <p className="font-display text-lg font-bold text-white">{current.cueCardTitle}</p>
            <p className="font-body mt-2 text-xs uppercase tracking-wider text-slate-500">You should say:</p>
            <ul className="font-body mt-1.5 space-y-1 text-sm text-slate-300">
              {current.bulletPoints.map((b, i) => (
                <li key={i} className="flex gap-2"><span className="text-emerald-500">–</span> {b}</li>
              ))}
            </ul>
          </>
        ) : (
          <>
            {current.topic ? <p className="font-data mb-1.5 text-xs uppercase tracking-wider text-slate-500">{current.topic}</p> : null}
            <p className="font-display text-lg font-semibold text-white">{current.question}</p>
          </>
        )}
      </div>

      {activePart === 2 ? (
        <div className="mt-4">
          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-4 py-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-emerald-400" />
              <span className="font-body text-sm text-slate-300">Optional 1-minute prep</span>
            </div>
            {prepRunning ? (
              <span className="font-data text-xl font-bold text-emerald-400">{formatTime(prepTimer.value)}</span>
            ) : (
              <button onClick={startPrep} className="font-body text-xs font-medium text-emerald-400 hover:underline">Start prep timer</button>
            )}
          </div>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes — not scored."
            className="font-body mt-2 min-h-16 w-full rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-sm text-slate-200 placeholder-slate-600 focus:border-emerald-500/50 focus:outline-none"
          />
        </div>
      ) : null}

      <div className="mt-4">
        <RecorderWidget capture={capture} />
      </div>

      {feedbackError ? <p className="font-body mt-3 text-xs text-red-400">{feedbackError}</p> : null}

      <div className="mt-4 flex flex-wrap gap-3">
        <PrimaryButton onClick={getFeedback} disabled={loadingFeedback} icon={loadingFeedback ? Loader2 : Sparkles}>
          {loadingFeedback ? "Scoring..." : "Get feedback on this answer"}
        </PrimaryButton>
        <GhostButton onClick={nextQuestion} icon={ArrowRight}>Next question</GhostButton>
      </div>

      {feedback ? (
        <div className="mt-5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-body text-sm font-semibold text-white">Feedback on this answer</span>
            <BandPill band={feedback.band} />
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {Object.keys(CRITERION_LABELS).map((key) => (
              <CriterionCard key={key} label={CRITERION_LABELS[key]} band={feedback.criteria[key].band} feedback={feedback.criteria[key].feedback} />
            ))}
          </div>
          <div className="mt-3"><PronunciationNote /></div>
        </div>
      ) : null}
    </div>
  );
}

/* ============================================================
   TEST LIST SCREEN
   ============================================================ */
function TestListScreen({ testAttempts, onStartTest, onViewResult }) {
  const completedCount = new Set(testAttempts.map((a) => a.testId)).size;
  const avgBand = useMemo(() => {
    if (testAttempts.length === 0) return "—";
    return fmtBand(testAttempts.reduce((s, a) => s + a.band, 0) / testAttempts.length);
  }, [testAttempts]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">Module File // IELTS Academic Speaking</div>
        <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">
          30 full mock tests.<br />Scored by AI, honestly.
        </h1>
        <p className="font-body mt-3 max-w-2xl text-slate-400">
          Each test follows the real format — Part 1 interview, Part 2 long turn, Part 3 discussion — timed the same way.
          Your spoken answers are scored on Fluency, Lexical Resource, and Grammar. Pronunciation genuinely can't be judged
          from text, so it's left out rather than faked — see the note on your results page.
        </p>
        <div className="mt-6 grid grid-cols-3 gap-3 sm:max-w-md">
          <StatReadout label="Tests" value="30" />
          <StatReadout label="Completed" value={`${completedCount}/30`} />
          <StatReadout label="Avg. band" value={avgBand} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SPEAKING_TESTS.map((t) => {
          const attempts = testAttempts.filter((a) => a.testId === t.id);
          const best = attempts.length ? Math.max(...attempts.map((a) => a.band)) : null;
          return (
            <div key={t.id} className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
              <div className="mb-3 flex items-center justify-between">
                <TypeBadge tone="accent">Test {t.number}</TypeBadge>
                {best !== null ? <BandPill band={best} /> : null}
              </div>
              <p className="font-body text-sm text-slate-400">Part 2: {t.part2.cueCardTitle}</p>
              <p className="font-body mt-1 text-xs text-slate-600">
                Part 1: {t.part1.topics.map((x) => x.topic).join(", ")}
              </p>
              <div className="mt-4 flex gap-2">
                <PrimaryButton onClick={() => onStartTest(t)} icon={Mic} className="flex-1">
                  {attempts.length ? "Retake" : "Start"}
                </PrimaryButton>
                {attempts.length ? (
                  <GhostButton onClick={() => onViewResult(attempts[0])} icon={BarChart2} />
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================
   HISTORY / PROGRESS SCREEN
   ============================================================ */
function SpeakingHistoryScreen({ testAttempts = [], practiceAttempts = [], onOpenTestAttempt, onBack }) {
  const trend = useMemo(
    () => [...testAttempts].reverse().map((a, i) => ({ attempt: i + 1, band: a.band })),
    [testAttempts]
  );
  const avgTestBand = testAttempts.length ? fmtBand(testAttempts.reduce((s, a) => s + a.band, 0) / testAttempts.length) : "—";
  const avgPracticeBand = practiceAttempts.length ? fmtBand(practiceAttempts.reduce((s, a) => s + a.band, 0) / practiceAttempts.length) : "—";

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <button onClick={onBack} className="font-body mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
        <ChevronLeft className="h-4 w-4" /> Back
      </button>
      <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">Progress</h1>
      <p className="font-body mt-2 text-slate-400">Every attempt, scored and tracked over time.</p>

      <div className="mt-8">
        <div className="font-data mb-3 text-xs uppercase tracking-widest text-emerald-400">Full tests</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatReadout label="Tests completed" value={`${new Set(testAttempts.map((a) => a.testId)).size}/30`} />
          <StatReadout label="Total attempts" value={testAttempts.length} />
          <StatReadout label="Avg. band" value={avgTestBand} />
          <StatReadout label="Latest band" value={testAttempts.length ? fmtBand(testAttempts[0].band) : "—"} />
        </div>

        {trend.length >= 2 ? (
          <div className="mt-4 h-56 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="attempt" stroke="#64748b" fontSize={11} />
                <YAxis domain={[0, 9]} stroke="#64748b" fontSize={11} />
                <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #1e293b", borderRadius: 8, fontSize: 12 }} />
                <Line type="monotone" dataKey="band" stroke="#34d399" strokeWidth={2} dot={{ fill: "#34d399" }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : null}

        {testAttempts.length ? (
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-800">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-900 text-xs text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">Test</th>
                  <th className="px-4 py-2.5 font-medium">Band</th>
                  <th className="px-4 py-2.5 font-medium text-right">Review</th>
                </tr>
              </thead>
              <tbody>
                {testAttempts.map((a, i) => (
                  <tr key={a.id} className={i % 2 === 0 ? "bg-slate-950" : "bg-slate-900/40"}>
                    <td className="font-data px-4 py-2.5 text-xs text-slate-500">{new Date(a.date).toLocaleDateString()}</td>
                    <td className="font-body px-4 py-2.5 text-slate-200">Test {a.testNumber}</td>
                    <td className="px-4 py-2.5"><BandPill band={a.band} /></td>
                    <td className="px-4 py-2.5 text-right">
                      <button onClick={() => onOpenTestAttempt(a)} className="font-body text-xs font-medium text-emerald-400 hover:underline">Review</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="font-body mt-4 text-sm text-slate-600">No full tests completed yet.</p>
        )}
      </div>

      <div className="mt-10">
        <div className="font-data mb-3 text-xs uppercase tracking-widest text-emerald-400">Quick practice</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatReadout label="Answers scored" value={practiceAttempts.length} />
          <StatReadout label="Avg. band" value={avgPracticeBand} />
        </div>
        {practiceAttempts.length ? (
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-800">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-900 text-xs text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">Part</th>
                  <th className="px-4 py-2.5 font-medium">Question</th>
                  <th className="px-4 py-2.5 font-medium">Band</th>
                </tr>
              </thead>
              <tbody>
                {practiceAttempts.slice(0, 15).map((a, i) => (
                  <tr key={a.id} className={i % 2 === 0 ? "bg-slate-950" : "bg-slate-900/40"}>
                    <td className="font-data px-4 py-2.5 text-xs text-slate-500">{new Date(a.date).toLocaleDateString()}</td>
                    <td className="font-body px-4 py-2.5 text-slate-200">Part {a.part}</td>
                    <td className="font-body max-w-xs truncate px-4 py-2.5 text-xs text-slate-400">{a.prompt}</td>
                    <td className="px-4 py-2.5"><BandPill band={a.band} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="font-body mt-4 text-sm text-slate-600">No quick practice answers scored yet.</p>
        )}
      </div>
    </div>
  );
}

/* ============================================================
   APP SHELL
   ============================================================ */
export default function SpeakingLab() {
  const [screen, setScreen] = useState("tests");
  const [activeTest, setActiveTest] = useState(null);
  const [activeAttempt, setActiveAttempt] = useState(null);
  const [testAttempts, setTestAttempts] = useState([]);
  const [practiceAttempts, setPracticeAttempts] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      const [t, p] = await Promise.all([loadFromStorage(STORAGE_KEY_TESTS), loadFromStorage(STORAGE_KEY_PRACTICE)]);
      setTestAttempts(t);
      setPracticeAttempts(p);
      setLoaded(true);
    })();
  }, []);

  function handleStartTest(test) {
    setActiveTest(test);
    setScreen("runner");
  }

  async function handleCompleteTest(attempt) {
    const updated = [attempt, ...testAttempts];
    setTestAttempts(updated);
    saveToStorage(STORAGE_KEY_TESTS, updated);
    setActiveAttempt(attempt);
    setScreen("results");
  }

  async function handleSavePracticeAttempt(attempt) {
    const updated = [attempt, ...practiceAttempts];
    setPracticeAttempts(updated);
    saveToStorage(STORAGE_KEY_PRACTICE, updated);
  }

  function handleViewResult(attempt) {
    const test = SPEAKING_TESTS.find((t) => t.id === attempt.testId);
    setActiveTest(test);
    setActiveAttempt(attempt);
    setScreen("results");
  }

  function handleRetry() {
    setScreen("runner");
  }

  if (!loaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  return (
    <div>
      <LabTabs name="Speaking" practiceId="practice" screen={screen} setScreen={setScreen} />
      <AiScoringNotice />
      {screen === "tests" ? (
        <TestListScreen testAttempts={testAttempts} onStartTest={handleStartTest} onViewResult={handleViewResult} />
      ) : null}
      {screen === "runner" && activeTest ? (
        <TestRunnerScreen test={activeTest} onExit={() => setScreen("tests")} onComplete={handleCompleteTest} />
      ) : null}
      {screen === "results" && activeAttempt && activeTest ? (
        <SpeakingResultsScreen
          attempt={activeAttempt}
          test={activeTest}
          onBack={() => setScreen("tests")}
          onRetry={handleRetry}
          onHistory={() => setScreen("history")}
        />
      ) : null}
      {screen === "practice" ? <QuickPracticeScreen onSaveAttempt={handleSavePracticeAttempt} /> : null}
      {screen === "history" ? (
        <SpeakingHistoryScreen
          testAttempts={testAttempts}
          practiceAttempts={practiceAttempts}
          onOpenTestAttempt={handleViewResult}
          onBack={() => setScreen("tests")}
        />
      ) : null}
    </div>
  );
}
