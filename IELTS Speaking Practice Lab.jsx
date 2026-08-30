import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  Clock, FileText, MessageSquare, CheckCircle2, Circle, ChevronRight, ChevronLeft,
  ArrowRight, ArrowLeft, BarChart2, TrendingUp, Award, Lock, Unlock, Target, Zap, X,
  Mic, MicOff, Play, Square, Loader2, Volume2, VolumeX, Headphones, Users, Mic2,
  History as HistoryIcon, Home, RefreshCw, Send, Layers, Sparkles, PenLine,
  BookOpen, MessageCircle, AlertTriangle, Info, Rewind,
} from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";

/* ============================================================
   FONTS (shared visual identity with Reading / Writing / Listening)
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
function roundToHalf(n) {
  return Math.round(n * 2) / 2;
}
function fmtBand(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "—";
  return Number(n).toFixed(1);
}
function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
function wordCount(text) {
  const t = (text || "").trim();
  if (!t) return 0;
  return t.split(/\s+/).filter(Boolean).length;
}

/* ============================================================
   BAND RUBRIC — paraphrased in our own words, not the verbatim
   official band descriptor document. Three scoreable criteria only.
   Pronunciation is deliberately excluded: it cannot be judged from
   a text transcript, and we don't pretend otherwise (see the
   SCORING HONESTY note near the scorer function below).
   ============================================================ */
const SPEAKING_RUBRIC = `Score this IELTS Speaking transcript on three criteria. Each criterion gets a band from 2 to 9 in steps of 0.5. Most real candidates score between Band 5 and Band 7.5 — reserve Band 8+ for genuinely excellent, near-native performance and Band 4 or below for weak, hard-to-follow answers.

1. FLUENCY AND COHERENCE — Does the speaker keep going without long unnatural pauses or constant self-correction? Do ideas connect logically, with natural (not mechanical) linking? Can they develop a topic at length when asked to, rather than giving minimal answers? Some hesitation, filler words ("um", "like"), and false starts are normal in real speech and should not be penalised heavily on their own — judge whether they meaningfully disrupt communication or just reflect natural spoken delivery.
   Band 9: speaks fluently with only very occasional, content-related hesitation; fully coherent, well-organised speech.
   Band 7: speaks at length without noticeable effort; some hesitation or repetition when finding words or structuring ideas, but coherence is maintained throughout.
   Band 5: keeps going but relies on repetition and self-correction; may lose coherence at times; over-uses some connectives.
   Band 4 or below: frequent, disruptive hesitation; often gives up mid-sentence; little sense of connected discourse.

2. LEXICAL RESOURCE — Range and precision of vocabulary. Can the speaker discuss a variety of topics, including some less common or idiomatic vocabulary, and paraphrase when they don't know a word rather than falling silent? How noticeable and how disruptive are word-choice errors?
   Band 9: wide, precise vocabulary used naturally and accurately, including idiomatic language.
   Band 7: fairly wide vocabulary to discuss topics at length; some inappropriate word choice, but meaning stays clear; some paraphrasing.
   Band 5: vocabulary is enough to talk about familiar and unfamiliar topics but with limited flexibility; noticeable errors in word choice.
   Band 4 or below: vocabulary is basic and repetitive; frequent, sometimes meaning-obscuring errors.

3. GRAMMATICAL RANGE AND ACCURACY — Mix of simple and complex sentence structures (conditionals, relative clauses, passives, varied tenses), used with reasonable control. How frequent and how disruptive are grammar errors?
   Band 9: wide range of structures used naturally and accurately; only occasional, non-systematic slips.
   Band 7: a mix of simple and complex structures with good control; some errors persist but rarely cause misunderstanding.
   Band 5: basic sentence forms are generally accurate; complex structures are attempted but often contain errors.
   Band 4 or below: only very basic sentence forms are used with any real accuracy; attempts at complexity mostly break down.

IMPORTANT CONTEXT FOR SCORING: this transcript comes from a browser speech-recognition tool, not a human transcriber, and from spontaneous spoken (not written) language. Do NOT penalise: missing punctuation or capitalisation, run-on sentences that are just how the transcript was captured, or isolated odd single words that look like a mishearing/misrecognition rather than a genuine language error. DO still judge fluency markers (fillers, repetition, restarts) that are visibly present in the transcript, real grammar patterns, and real vocabulary choices — those are genuine evidence of the speaker's language, not transcription noise.`;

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

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 1000,
      messages: [{ role: "user", content: promptText }],
    }),
  });

  if (!response.ok) {
    throw new Error("Grading service returned an error (" + response.status + ")");
  }
  const data = await response.json();
  const textBlocks = (data.content || [])
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("\n");
  const cleaned = textBlocks.replace(/```json|```/g, "").trim();
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (e) {
    throw new Error("Could not read the scoring result. Please try again.");
  }
  if (!parsed || !parsed.criteria) {
    throw new Error("Scoring result was incomplete. Please try again.");
  }
  return parsed;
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
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          setMicError("Microphone access was blocked, so live transcription can't run. You can still type your answer below.");
        }
      };
      recognition.onend = () => {
        // Some browsers end recognition on brief silence; if we're still
        // meant to be recording, restart it seamlessly.
        if (recognitionRef.current === recognition && recording) {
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
  }, [transcript, recording]);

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
const SPEAKING_TEST_1 = {
  id: "stest-1",
  number: 1,
  part1: {
    topics: [
      {
        topic: "Hometown",
        questions: [
          "Where is your hometown?",
          "What do you like most about living there?",
          "Has your hometown changed much since you were a child?",
          "Would you like to continue living there in the future?",
        ],
      },
      {
        topic: "Daily Routine",
        questions: [
          "Can you describe a typical day for you?",
          "What part of your day do you enjoy the most?",
          "Do you prefer to plan your day in advance, or be more spontaneous?",
          "Has your daily routine changed much in the last few years?",
        ],
      },
      {
        topic: "Free Time",
        questions: [
          "What do you usually do in your free time?",
          "Do you prefer spending free time alone or with other people?",
          "Did your hobbies change as you got older?",
          "Is free time important to you? Why?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a book you have recently read",
    bulletPoints: [
      "what the book was about",
      "why you decided to read it",
      "how long it took you to read",
      "and explain whether you would recommend it to others",
    ],
    followUps: [
      "Do you usually finish books you start, or do you sometimes give up?",
      "Do you prefer reading physical books or e-books?",
    ],
  },
  part3: {
    questions: [
      "Do you think reading habits are changing in your country?",
      "Why do some people prefer watching a film to reading the book it's based on?",
      "Should schools do more to encourage children to read for pleasure?",
      "How might technology change the way people read in the future?",
      "Do you think it's important for adults to keep reading throughout their lives? Why?",
    ],
  },
};

const SPEAKING_TEST_2 = {
  id: "stest-2",
  number: 2,
  part1: {
    topics: [
      {
        topic: "Work or Studies",
        questions: [
          "Do you work or are you a student?",
          "What do you like most about your job or course?",
          "Is there anything you'd like to change about it?",
          "What are your plans for the future in this area?",
        ],
      },
      {
        topic: "Food",
        questions: [
          "What kind of food do you enjoy most?",
          "Do you prefer cooking at home or eating out?",
          "Has your diet changed much over the years?",
          "Is food an important part of celebrations in your culture?",
        ],
      },
      {
        topic: "Weather",
        questions: [
          "What's the weather like in your country at this time of year?",
          "What's your favourite type of weather?",
          "Does weather affect your mood?",
          "How do people in your country usually talk about the weather?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a memorable trip you have taken",
    bulletPoints: [
      "where you went",
      "who you went with",
      "what you did there",
      "and explain why this trip was memorable for you",
    ],
    followUps: [
      "Would you like to go back to that place again?",
      "How is travelling now different from when you were younger?",
    ],
  },
  part3: {
    questions: [
      "What are the benefits of travelling to other countries?",
      "Do you think tourism can have negative effects on local communities?",
      "How has technology changed the way people plan trips?",
      "Some people say travelling is the best form of education — do you agree?",
      "Do you think people will travel more or less in the future?",
    ],
  },
};

const SPEAKING_TEST_3 = {
  id: "stest-3",
  number: 3,
  part1: {
    topics: [
      {
        topic: "Family",
        questions: [
          "Do you have a large or small family?",
          "Who are you closest to in your family?",
          "How often do you see your extended family?",
          "Do you think family is as important to young people today as it was in the past?",
        ],
      },
      {
        topic: "Technology",
        questions: [
          "How much time do you spend using technology each day?",
          "What piece of technology could you not live without?",
          "Has technology made your daily life easier or more complicated?",
          "Do you think you spend too much time on your phone?",
        ],
      },
      {
        topic: "Weekends",
        questions: [
          "What do you usually do at weekends?",
          "Do you prefer busy weekends or relaxing ones?",
          "Do you spend weekends differently in different seasons?",
          "Is a two-day weekend enough, in your opinion?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a skill you would like to learn",
    bulletPoints: [
      "what the skill is",
      "why you want to learn it",
      "how you would go about learning it",
      "and explain how this skill would benefit you",
    ],
    followUps: [
      "Do you think it's harder to learn new skills as an adult?",
      "What's the best way to stay motivated when learning something new?",
    ],
  },
  part3: {
    questions: [
      "What skills do you think are most useful in today's job market?",
      "Should schools focus more on practical skills or academic knowledge?",
      "Do you think online courses are as effective as in-person learning?",
      "How important is it for people to keep learning throughout their careers?",
      "Do you think some skills will become less important because of AI and automation?",
    ],
  },
};


const SPEAKING_TEST_4 = {
  id: "stest-4",
  number: 4,
  part1: {
    topics: [
      {
        topic: "Home / Accommodation",
        questions: [
          "Can you describe the place where you currently live?",
          "What's your favourite room in your home?",
          "Would you prefer to live in a house or an apartment?",
          "What changes would you like to make to your home?",
        ],
      },
      {
        topic: "Books & Reading",
        questions: [
          "Do you enjoy reading? What kind of books do you like?",
          "Did you read a lot as a child?",
          "Do you prefer fiction or non-fiction books?",
          "Where do you usually get your books from?",
        ],
      },
      {
        topic: "Sports",
        questions: [
          "Do you play any sports?",
          "What sport do you enjoy watching most?",
          "Did you do much sport when you were at school?",
          "Do you think sport is important for children to learn?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a piece of clothing you like to wear",
    bulletPoints: ["what the item of clothing is", "when you usually wear it", "where you got it from", "and explain why you like wearing it"],
    followUps: ["Do you think fashion is important to people in your country?", "How has the way people dress changed over the last generation?"],
  },
  part3: {
    questions: [
      "Why do you think fashion trends change so quickly nowadays?",
      "Do you think people spend too much money on clothes?",
      "How has online shopping changed the way people buy clothing?",
      "Should schools require students to wear a uniform? Why or why not?",
      "Do you think clothing says something about a person's personality?",
    ],
  },
};

const SPEAKING_TEST_5 = {
  id: "stest-5",
  number: 5,
  part1: {
    topics: [
      {
        topic: "Neighbours",
        questions: [
          "Do you know the people who live near you?",
          "What makes someone a good neighbour, in your opinion?",
          "Have your neighbours ever helped you with anything?",
          "Do you think people are less close to their neighbours than in the past?",
        ],
      },
      {
        topic: "Music",
        questions: [
          "What kind of music do you like to listen to?",
          "Do you play a musical instrument?",
          "Did your taste in music change as you got older?",
          "Do you prefer listening to music alone or with others?",
        ],
      },
      {
        topic: "Public Holidays",
        questions: [
          "What is your favourite public holiday in your country?",
          "How do you usually spend public holidays?",
          "Are there any public holidays you think should be added?",
          "Do you think public holidays are important for a society?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a memorable meal you had",
    bulletPoints: ["where and when you had this meal", "who you were with", "what you ate", "and explain why this meal was memorable"],
    followUps: ["Do you think it's important for families to eat meals together?", "How have eating habits in your country changed in recent years?"],
  },
  part3: {
    questions: [
      "Why do you think food is such an important part of many cultures?",
      "Do you think fast food has had a negative effect on society?",
      "How has technology changed the way people cook and eat?",
      "Should restaurants be required to display nutritional information?",
      "Do you think traditional recipes will be lost as lifestyles become busier?",
    ],
  },
};

const SPEAKING_TEST_6 = {
  id: "stest-6",
  number: 6,
  part1: {
    topics: [
      {
        topic: "Transportation",
        questions: [
          "How do you usually travel to work or study?",
          "Do you prefer public transport or driving yourself?",
          "Has the way you travel changed in recent years?",
          "What could be done to improve transport in your city?",
        ],
      },
      {
        topic: "Photography",
        questions: [
          "Do you enjoy taking photographs?",
          "What do you usually take photos of?",
          "Do you prefer looking at printed photos or photos on a screen?",
          "How has photography changed since smartphones became common?",
        ],
      },
      {
        topic: "Childhood",
        questions: [
          "What is one of your favourite memories from childhood?",
          "Did you grow up in a big city or a small town?",
          "Who did you spend most of your time with as a child?",
          "Would you say your childhood was a happy one?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a photo that means a lot to you",
    bulletPoints: ["when this photo was taken", "who or what is in the photo", "why you took or kept this photo", "and explain why this photo is meaningful to you"],
    followUps: ["Do you think people take too many photos nowadays?", "How do you think people will store and share photos in the future?"],
  },
  part3: {
    questions: [
      "How has smartphone photography changed the way people document their lives?",
      "Do you think photos can accurately capture a memory or experience?",
      "What role does photography play in journalism and reporting news?",
      "Should there be limits on how much personal photography is shared online?",
      "Do you think professional photography will remain valuable as technology improves?",
    ],
  },
};

const SPEAKING_TEST_7 = {
  id: "stest-7",
  number: 7,
  part1: {
    topics: [
      {
        topic: "Friends",
        questions: [
          "How would you describe a good friend?",
          "Do you have a lot of friends, or a small close group?",
          "How did you meet your closest friend?",
          "Is it easy for you to make new friends?",
        ],
      },
      {
        topic: "Cooking",
        questions: [
          "Do you enjoy cooking?",
          "Who taught you how to cook?",
          "What's a dish you cook often?",
          "Do you think cooking is an important life skill?",
        ],
      },
      {
        topic: "Seasons",
        questions: [
          "What is your favourite season of the year?",
          "Does the season affect what activities you do?",
          "How many seasons does your country have?",
          "Would you prefer to live somewhere with one climate all year, or four distinct seasons?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe an outdoor activity you enjoy",
    bulletPoints: ["what the activity is", "how often you do it", "who you usually do it with", "and explain why you enjoy this activity"],
    followUps: ["Do you think people spend enough time outdoors nowadays?", "What are the benefits of spending time in nature?"],
  },
  part3: {
    questions: [
      "Why do you think some people prefer indoor activities to outdoor ones?",
      "How can cities encourage residents to spend more time outdoors?",
      "Do you think outdoor education should be part of the school curriculum?",
      "What effect does spending time in nature have on mental health?",
      "Do you think access to green spaces is equal across different communities?",
    ],
  },
};

const SPEAKING_TEST_8 = {
  id: "stest-8",
  number: 8,
  part1: {
    topics: [
      {
        topic: "Shopping",
        questions: [
          "Do you enjoy shopping?",
          "Do you prefer shopping online or in physical stores?",
          "What kind of things do you usually buy?",
          "Do you plan your purchases in advance, or buy things spontaneously?",
        ],
      },
      {
        topic: "Animals",
        questions: [
          "Do you like animals?",
          "Did you have any pets when you were growing up?",
          "What's your favourite animal, and why?",
          "Are there many wild animals near where you live?",
        ],
      },
      {
        topic: "Names",
        questions: [
          "What does your name mean?",
          "Were you named after anyone?",
          "Do you like your name?",
          "Is it common in your culture to change your name?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a pet you have had or would like to have",
    bulletPoints: ["what kind of animal it is or would be", "how you got it, or how you would get it", "what it is or would be like", "and explain how you feel or would feel about this pet"],
    followUps: ["Do you think keeping pets is good for children?", "What responsibilities come with owning a pet?"],
  },
  part3: {
    questions: [
      "Why do you think so many people choose to keep pets?",
      "Do you think it's ethical to keep wild animals in zoos?",
      "How does pet ownership differ between countries or cultures?",
      "What impact can pets have on a person's mental wellbeing?",
      "Do you think there should be stricter laws about animal welfare?",
    ],
  },
};

const SPEAKING_TEST_9 = {
  id: "stest-9",
  number: 9,
  part1: {
    topics: [
      {
        topic: "The Internet",
        questions: [
          "How much time do you spend online each day?",
          "What do you mostly use the internet for?",
          "Do you remember your life before you had regular internet access?",
          "Do you think the internet has made life easier or more complicated?",
        ],
      },
      {
        topic: "Newspapers",
        questions: [
          "Do you read newspapers?",
          "Do you prefer print or online news?",
          "How do you usually get your news?",
          "Do you think newspapers will still exist in the future?",
        ],
      },
      {
        topic: "Handwriting",
        questions: [
          "Do you write by hand often?",
          "Do you think your handwriting is neat?",
          "Did you enjoy handwriting practice at school?",
          "Do you think handwriting is becoming a less important skill?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a website you use often",
    bulletPoints: ["what the website is", "how you discovered it", "what you use it for", "and explain why you find it useful"],
    followUps: ["Do you think people should be more careful about their privacy online?", "How has the internet changed the way people access information?"],
  },
  part3: {
    questions: [
      "How reliable do you think information found online generally is?",
      "Do you think the internet has made people more or less informed?",
      "What are the risks of children spending a lot of time online?",
      "Should governments regulate what content is available on the internet?",
      "Do you think face-to-face communication is being replaced by online communication?",
    ],
  },
};

const SPEAKING_TEST_10 = {
  id: "stest-10",
  number: 10,
  part1: {
    topics: [
      {
        topic: "Art",
        questions: [
          "Are you interested in art?",
          "Did you study art at school?",
          "Do you ever visit art galleries or museums?",
          "Do you think art education is important for children?",
        ],
      },
      {
        topic: "Advertising",
        questions: [
          "Do you notice advertisements much in your daily life?",
          "What kind of advertising do you find most effective?",
          "Do advertisements ever influence what you buy?",
          "Do you think there is too much advertising nowadays?",
        ],
      },
      {
        topic: "Languages",
        questions: [
          "How many languages do you speak?",
          "Do you think it's important to learn foreign languages?",
          "What's the most difficult part of learning a new language for you?",
          "Would you like to learn another language in the future?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a piece of art or a painting you like",
    bulletPoints: ["what the artwork is", "where you saw it", "who created it, if you know", "and explain why you like this piece of art"],
    followUps: ["Do you think art should be funded by the government?", "How important is art in expressing a culture's identity?"],
  },
  part3: {
    questions: [
      "Why do you think some people are drawn to abstract art while others prefer realistic art?",
      "Do you think art created by AI can be considered real art?",
      "How has the way people experience art changed with technology?",
      "Should schools spend more time on creative subjects like art?",
      "Do you think art can genuinely change the way people think about social issues?",
    ],
  },
};

const SPEAKING_TEST_11 = {
  id: "stest-11",
  number: 11,
  part1: {
    topics: [
      {
        topic: "Celebrations",
        questions: [
          "What celebrations are important in your family?",
          "How do you usually celebrate your birthday?",
          "Do you prefer big celebrations or small, quiet ones?",
          "Has the way your family celebrates changed over the years?",
        ],
      },
      {
        topic: "Punctuality",
        questions: [
          "Are you usually a punctual person?",
          "How do you feel when other people are late?",
          "Is punctuality considered important in your culture?",
          "What do you do to make sure you're not late for something important?",
        ],
      },
      {
        topic: "Dreams",
        questions: [
          "Do you often remember your dreams?",
          "Do you think dreams have meaning?",
          "Have you ever had a dream that felt very real?",
          "Do you enjoy talking about your dreams with other people?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a celebration or festival you enjoyed",
    bulletPoints: ["what the celebration or festival was", "when and where it took place", "what you did during the celebration", "and explain why you enjoyed it"],
    followUps: ["Do you think festivals are important for bringing communities together?", "How do celebrations in your country compare to those in other countries?"],
  },
  part3: {
    questions: [
      "Why do you think festivals and celebrations are important to cultures?",
      "Do you think traditional festivals are losing their original meaning over time?",
      "How has commercialisation affected the way people celebrate certain holidays?",
      "Should workplaces give more time off for cultural or religious celebrations?",
      "Do you think celebrations will look very different in the future?",
    ],
  },
};

const SPEAKING_TEST_12 = {
  id: "stest-12",
  number: 12,
  part1: {
    topics: [
      {
        topic: "Maps",
        questions: [
          "Are you good at reading maps?",
          "Do you use paper maps or digital maps more often?",
          "Have you ever gotten lost somewhere?",
          "Do you enjoy exploring new places without a map?",
        ],
      },
      {
        topic: "Letters and Emails",
        questions: [
          "Do you ever write letters by hand?",
          "How often do you check your email?",
          "Do you prefer receiving a handwritten letter or an email?",
          "Have you ever kept a letter that was important to you?",
        ],
      },
      {
        topic: "Patience",
        questions: [
          "Would you describe yourself as a patient person?",
          "What situations test your patience the most?",
          "Do you think patience is a skill that can be learned?",
          "Has your level of patience changed as you've gotten older?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a letter or message you received that made you happy",
    bulletPoints: ["who it was from", "when you received it", "what it said", "and explain why it made you happy"],
    followUps: ["Do you think handwritten letters will disappear completely in the future?", "How has instant messaging changed the way people communicate?"],
  },
  part3: {
    questions: [
      "How has the speed of communication changed people's expectations of each other?",
      "Do you think something is lost when communication becomes purely digital?",
      "What are the advantages and disadvantages of instant messaging compared to letters?",
      "Should schools still teach children how to write formal letters?",
      "Do you think people express themselves differently in writing compared to speaking?",
    ],
  },
};

const SPEAKING_TEST_13 = {
  id: "stest-13",
  number: 13,
  part1: {
    topics: [
      {
        topic: "History",
        questions: [
          "Are you interested in history?",
          "What historical period interests you most?",
          "Did you enjoy studying history at school?",
          "Do you think it's important to learn about the past?",
        ],
      },
      {
        topic: "Public Transport",
        questions: [
          "Is public transport good where you live?",
          "What form of public transport do you use most often?",
          "Do you think public transport should be free?",
          "How could public transport in your city be improved?",
        ],
      },
      {
        topic: "Colours",
        questions: [
          "What's your favourite colour?",
          "Do you think colours can affect people's mood?",
          "Does the colour of a room matter to you?",
          "Are certain colours more popular in your culture than others?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a historical place you have visited",
    bulletPoints: ["where this place is", "when you visited it", "what you saw and did there", "and explain why this place is historically important"],
    followUps: ["Do you think historical sites should be preserved even if it's costly?", "How can visiting historical places help people understand the present?"],
  },
  part3: {
    questions: [
      "Why do you think some countries invest heavily in preserving historical sites?",
      "Do you think tourism can sometimes damage historical places?",
      "How can technology, like virtual reality, help people experience history?",
      "Should history taught in schools focus more on local or world history?",
      "Do you think younger generations are less interested in history than older ones?",
    ],
  },
};

const SPEAKING_TEST_14 = {
  id: "stest-14",
  number: 14,
  part1: {
    topics: [
      {
        topic: "Computers",
        questions: [
          "How often do you use a computer?",
          "What do you mainly use your computer for?",
          "Are you good at fixing computer problems yourself?",
          "Do you think you could manage without a computer for a week?",
        ],
      },
      {
        topic: "Gardening",
        questions: [
          "Do you enjoy gardening?",
          "Do you have a garden or any plants at home?",
          "Did anyone in your family enjoy gardening?",
          "Do you think gardening is a relaxing activity?",
        ],
      },
      {
        topic: "Weekends",
        questions: [
          "What do you usually do on weekends?",
          "Do you prefer to relax or stay busy on weekends?",
          "Do you spend weekends differently depending on the season?",
          "How important are weekends to you?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a garden or park you like",
    bulletPoints: ["where this garden or park is", "what it looks like", "what people usually do there", "and explain why you like this place"],
    followUps: ["Do you think cities should have more green spaces?", "How do parks benefit people living in urban areas?"],
  },
  part3: {
    questions: [
      "Why do you think green spaces are important in busy cities?",
      "Do you think urban planning generally gives enough priority to parks and gardens?",
      "How can access to nature affect people's physical and mental health?",
      "Should there be a limit on how much land can be used for building instead of green space?",
      "Do you think future cities will have more or less green space than today?",
    ],
  },
};

const SPEAKING_TEST_15 = {
  id: "stest-15",
  number: 15,
  part1: {
    topics: [
      {
        topic: "Sports (spectator)",
        questions: [
          "Do you ever go to watch live sports events?",
          "What's the atmosphere like at a sports event in your country?",
          "Do you prefer watching sports live or on television?",
          "Which sport do you think is most popular in your country?",
        ],
      },
      {
        topic: "Hometown (revisited)",
        questions: [
          "What is your hometown known for?",
          "What do visitors usually enjoy about your hometown?",
          "Is your hometown a good place to raise a family?",
          "What would you show a visitor if they came to your hometown for one day?",
        ],
      },
      {
        topic: "Free Time (revisited)",
        questions: [
          "How much free time do you usually have?",
          "What's your ideal way to spend a free afternoon?",
          "Do you feel guilty when you're not being productive in your free time?",
          "Do you think people value free time enough nowadays?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a sports event you watched or attended",
    bulletPoints: ["what the event was", "where and when it took place", "who you were with", "and explain what made this event memorable"],
    followUps: ["Do you think major sports events benefit the cities that host them?", "How has watching sport changed with modern technology?"],
  },
  part3: {
    questions: [
      "Why do you think sport generates such strong emotions in spectators?",
      "Do you think professional athletes are paid too much money?",
      "How do major international sports events affect a host country's economy?",
      "Should more funding go toward grassroots sport rather than professional sport?",
      "Do you think e-sports should be considered a real sport?",
    ],
  },
};

const SPEAKING_TEST_16 = {
  id: "stest-16",
  number: 16,
  part1: {
    topics: [
      {
        topic: "Work",
        questions: [
          "What kind of work would you like to do in the future?",
          "What's more important to you: a high salary or job satisfaction?",
          "Do you think it's common for people to change careers nowadays?",
          "What was your first job, or what would you like it to be?",
        ],
      },
      {
        topic: "Technology (revisited)",
        questions: [
          "What piece of technology do you use most in a typical day?",
          "Do you find it easy to learn how to use new technology?",
          "Is there any technology you think is overrated?",
          "How do you think technology will change in the next ten years?",
        ],
      },
      {
        topic: "Weather (revisited)",
        questions: [
          "Do you check the weather forecast often?",
          "How does bad weather usually affect your plans?",
          "Have you experienced any extreme weather?",
          "Do you think weather patterns are changing where you live?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a job you would like to have in the future",
    bulletPoints: ["what the job is", "what skills or qualifications it requires", "why this job appeals to you", "and explain what steps you would need to take to get this job"],
    followUps: ["Do you think job satisfaction matters more than salary?", "How is the modern workplace different from workplaces in the past?"],
  },
  part3: {
    questions: [
      "What qualities make someone successful in their career?",
      "Do you think automation will eliminate many jobs in the coming decades?",
      "Should people expect to change careers multiple times in their lives?",
      "How important is work-life balance to people in your country?",
      "Do you think remote work will remain common in the future?",
    ],
  },
};

const SPEAKING_TEST_17 = {
  id: "stest-17",
  number: 17,
  part1: {
    topics: [
      {
        topic: "Family (revisited)",
        questions: [
          "Who in your family are you closest to?",
          "Do you have any family traditions?",
          "Do you think it's important for families to spend time together?",
          "Has your relationship with your family changed as you've grown older?",
        ],
      },
      {
        topic: "Music (revisited)",
        questions: [
          "Do you enjoy going to live music concerts?",
          "What was the first concert you ever attended?",
          "Do you listen to music while working or studying?",
          "Do you think music can affect people's emotions strongly?",
        ],
      },
      {
        topic: "Books & Reading (revisited)",
        questions: [
          "What's the last book you read?",
          "Do you prefer reading a series or standalone books?",
          "Do you ever discuss books with other people?",
          "Do you think reading fiction has any real benefits?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a musician or band you admire",
    bulletPoints: ["who this musician or band is", "how you first heard their music", "what kind of music they make", "and explain why you admire them"],
    followUps: ["Do you think streaming has changed how musicians earn money?", "Why do certain songs or artists become popular across generations?"],
  },
  part3: {
    questions: [
      "How has streaming technology changed the music industry?",
      "Do you think live concerts will always remain popular despite streaming?",
      "What role does music play in shaping a country's culture?",
      "Should music education be a compulsory part of the school curriculum?",
      "Do you think AI-generated music could ever replace music made by humans?",
    ],
  },
};

const SPEAKING_TEST_18 = {
  id: "stest-18",
  number: 18,
  part1: {
    topics: [
      {
        topic: "Food (revisited)",
        questions: [
          "What's your favourite type of cuisine?",
          "Do you enjoy trying food from other countries?",
          "Is there a food you disliked as a child but enjoy now?",
          "Do you think people in your country eat healthily overall?",
        ],
      },
      {
        topic: "Neighbours (revisited)",
        questions: [
          "Do you ever spend time socialising with your neighbours?",
          "Have you ever had a disagreement with a neighbour?",
          "Do you think apartment living changes how people interact with neighbours?",
          "What would you do if you had a problem with a neighbour?",
        ],
      },
      {
        topic: "Home (revisited)",
        questions: [
          "How long have you lived in your current home?",
          "What do you think makes a house feel like a home?",
          "Do you enjoy decorating your living space?",
          "Would you like to move somewhere new in the future?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a restaurant you enjoyed visiting",
    bulletPoints: ["where the restaurant is", "who you went with", "what you ate there", "and explain why you enjoyed this restaurant"],
    followUps: ["Do you think eating out is more popular now than in the past?", "What makes a restaurant successful, in your opinion?"],
  },
  part3: {
    questions: [
      "Why do you think eating out has become more common in many countries?",
      "Do you think online reviews genuinely help people choose good restaurants?",
      "How has the restaurant industry been affected by delivery apps?",
      "Should restaurants be required to reduce food waste by law?",
      "Do you think fine dining will remain popular as casual dining grows?",
    ],
  },
};

const SPEAKING_TEST_19 = {
  id: "stest-19",
  number: 19,
  part1: {
    topics: [
      {
        topic: "Daily Routine (revisited)",
        questions: [
          "What time do you usually wake up?",
          "Does your routine change much between weekdays and weekends?",
          "Is there a part of your daily routine you'd like to change?",
          "Do you think having a fixed routine is a good thing?",
        ],
      },
      {
        topic: "Shopping (revisited)",
        questions: [
          "Do you enjoy browsing shops even when you don't need to buy anything?",
          "How do you decide whether to buy something expensive?",
          "Do you ever return things you've bought?",
          "Do you think people buy too many things they don't need?",
        ],
      },
      {
        topic: "Friends (revisited)",
        questions: [
          "How often do you meet up with your friends?",
          "Do you prefer having a few close friends or many acquaintances?",
          "Have you ever lost touch with a close friend?",
          "How do you usually stay in contact with friends who live far away?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a shop you like to visit",
    bulletPoints: ["what kind of shop it is", "where it is located", "how often you visit it", "and explain why you like this shop"],
    followUps: ["Do you think small independent shops can survive against large chains?", "How has online shopping changed high streets in your country?"],
  },
  part3: {
    questions: [
      "Why do you think some people prefer shopping in person to shopping online?",
      "Do you think online shopping has had a mostly positive or negative effect on local businesses?",
      "How do advertisements influence people's shopping habits?",
      "Should there be limits on how much personal data companies can collect from shoppers?",
      "Do you think physical shops will still exist in fifty years?",
    ],
  },
};

const SPEAKING_TEST_20 = {
  id: "stest-20",
  number: 20,
  part1: {
    topics: [
      {
        topic: "Social Media",
        questions: [
          "Do you use social media regularly?",
          "What do you mostly use social media for?",
          "Have you ever taken a break from social media?",
          "Do you think social media has a positive or negative effect on society?",
        ],
      },
      {
        topic: "Films and TV",
        questions: [
          "What kind of films do you enjoy watching?",
          "Do you prefer watching films at the cinema or at home?",
          "Do you often watch TV series?",
          "Has streaming changed the way you watch films and TV?",
        ],
      },
      {
        topic: "Childhood (revisited)",
        questions: [
          "What games did you enjoy playing as a child?",
          "Did you have a best friend when you were young?",
          "What did you want to be when you grew up?",
          "Do you think children today have a different childhood from yours?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a film or TV programme you enjoyed",
    bulletPoints: ["what the film or programme was", "what it was about", "who you watched it with", "and explain why you enjoyed it"],
    followUps: ["Do you think streaming services have improved the quality of television?", "How do you usually decide what to watch next?"],
  },
  part3: {
    questions: [
      "How has streaming changed the way people consume films and television?",
      "Do you think films can influence how people think about social issues?",
      "What effect might AI have on how films and television are made in the future?",
      "Should there be stricter regulations on violent or explicit content in media?",
      "Do you think cinemas will still exist in the coming decades?",
    ],
  },
};

const SPEAKING_TEST_21 = {
  id: "stest-21",
  number: 21,
  part1: {
    topics: [
      {
        topic: "Studies",
        questions: [
          "What did you study, or what are you currently studying?",
          "What was your favourite subject at school?",
          "Do you think exams are a fair way to assess students?",
          "Would you like to study something new in the future?",
        ],
      },
      {
        topic: "Cooking (revisited)",
        questions: [
          "Do you enjoy trying new recipes?",
          "Do you cook mostly for yourself or for other people?",
          "What's the most difficult dish you've ever cooked?",
          "Do you think cooking skills are declining among young people?",
        ],
      },
      {
        topic: "Public Holidays (revisited)",
        questions: [
          "Do you travel during public holidays?",
          "How does your family usually spend the biggest holiday of the year?",
          "Do public holidays feel different from regular weekends to you?",
          "Should there be more public holidays in your country?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a subject you enjoyed studying at school",
    bulletPoints: ["what the subject was", "who taught you this subject", "why you enjoyed it", "and explain how it has been useful to you since"],
    followUps: ["Do you think schools should let students choose more of their own subjects?", "How has the way subjects are taught changed since you were at school?"],
  },
  part3: {
    questions: [
      "Do you think the school curriculum should be the same for every student?",
      "What subjects do you think should be given more importance in schools?",
      "How can teachers make difficult subjects more engaging for students?",
      "Do you think online learning is as effective as traditional classroom learning?",
      "Should education systems focus more on practical skills or academic knowledge?",
    ],
  },
};

const SPEAKING_TEST_22 = {
  id: "stest-22",
  number: 22,
  part1: {
    topics: [
      {
        topic: "Transportation (revisited)",
        questions: [
          "What's your least favourite way to travel?",
          "Do you enjoy long journeys or prefer them to be short?",
          "Have you ever missed a bus, train, or flight?",
          "Do you think self-driving cars will become common in your lifetime?",
        ],
      },
      {
        topic: "Photography (revisited)",
        questions: [
          "Do you like being in photos, or do you prefer taking them?",
          "Do you edit your photos before sharing them?",
          "Have you ever taken a photography course?",
          "What makes a photograph a good one, in your opinion?",
        ],
      },
      {
        topic: "Weekends (revisited)",
        questions: [
          "Do you plan your weekends in advance?",
          "What's your ideal weekend activity?",
          "Do you spend weekends with family or friends more often?",
          "Do you ever feel like weekends go by too quickly?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a form of transport you like to use",
    bulletPoints: ["what form of transport it is", "how often you use it", "where you usually go using it", "and explain why you prefer this form of transport"],
    followUps: ["Do you think cities should invest more in public transport?", "How might transport change in cities over the next twenty years?"],
  },
  part3: {
    questions: [
      "What are the advantages and disadvantages of owning a private car in a city?",
      "How can governments encourage people to use public transport more?",
      "Do you think electric vehicles will fully replace petrol vehicles?",
      "What effect does traffic congestion have on a city's economy?",
      "Should cities restrict car use in certain areas to reduce pollution?",
    ],
  },
};

const SPEAKING_TEST_23 = {
  id: "stest-23",
  number: 23,
  part1: {
    topics: [
      {
        topic: "Animals (revisited)",
        questions: [
          "Are there any animals you're afraid of?",
          "Have you ever visited a zoo or wildlife park?",
          "Do you think it's important to protect endangered species?",
          "What animal do you think best represents your country?",
        ],
      },
      {
        topic: "Sports (revisited)",
        questions: [
          "Did you play any team sports growing up?",
          "Do you think competitive sport teaches useful life skills?",
          "Would you rather play a sport or watch it?",
          "Do you follow any professional sports teams?",
        ],
      },
      {
        topic: "Seasons (revisited)",
        questions: [
          "Which season do you find most difficult to deal with?",
          "Do you dress very differently depending on the season?",
          "Does your mood change with the seasons?",
          "What activities can only be done in a certain season where you live?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe an animal that interests you",
    bulletPoints: ["what the animal is", "where this animal is usually found", "what you know about its behaviour", "and explain why this animal interests you"],
    followUps: ["Do you think humans are doing enough to protect wildlife?", "How does climate change affect animal habitats?"],
  },
  part3: {
    questions: [
      "Why do you think some species become endangered while others thrive?",
      "Do you think zoos play a useful role in conservation?",
      "How does habitat loss affect biodiversity in a region?",
      "Should hunting be banned entirely to protect wildlife populations?",
      "What can ordinary individuals do to help protect endangered animals?",
    ],
  },
};

const SPEAKING_TEST_24 = {
  id: "stest-24",
  number: 24,
  part1: {
    topics: [
      {
        topic: "The Internet (revisited)",
        questions: [
          "What was the first thing you searched for online today?",
          "Do you trust most of the information you find online?",
          "Have you ever taught yourself something using online resources?",
          "Do you think internet access should be considered a basic right?",
        ],
      },
      {
        topic: "Music (revisited)",
        questions: [
          "Do you enjoy singing, even if just casually?",
          "Have you ever been to a music festival?",
          "Does music help you concentrate, or does it distract you?",
          "What kind of music did your parents listen to?",
        ],
      },
      {
        topic: "Names (revisited)",
        questions: [
          "Do people often mispronounce your name?",
          "Would you ever consider changing your name?",
          "How do people in your country usually choose names for babies?",
          "Do you know anyone with an unusual name?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe an app or piece of software you find useful",
    bulletPoints: ["what the app or software is", "how you found out about it", "how you use it", "and explain why you find it useful"],
    followUps: ["Do you think people rely too heavily on apps for everyday tasks?", "How do you decide whether to trust a new app with your data?"],
  },
  part3: {
    questions: [
      "How has the growth of mobile apps changed daily life over the last decade?",
      "Do you think app developers have enough responsibility for how their products affect users?",
      "What are the risks of becoming too dependent on smartphone apps?",
      "Should there be stricter rules about how apps collect and use personal data?",
      "Do you think some traditional skills are being lost because apps now do the work for us?",
    ],
  },
};

const SPEAKING_TEST_25 = {
  id: "stest-25",
  number: 25,
  part1: {
    topics: [
      {
        topic: "Art (revisited)",
        questions: [
          "Have you ever tried painting or drawing yourself?",
          "Do you have any artwork displayed in your home?",
          "Do you prefer modern art or classical art?",
          "Do you think everyone has some level of artistic ability?",
        ],
      },
      {
        topic: "Family (revisited)",
        questions: [
          "Do you resemble anyone in your family, in personality or appearance?",
          "What values did your family teach you growing up?",
          "Do you think family size has changed in your country over generations?",
          "How do you usually stay connected with family members who live far away?",
        ],
      },
      {
        topic: "Free Time (revisited)",
        questions: [
          "Do you have a hobby you've kept for a long time?",
          "Have you picked up any new hobbies recently?",
          "Do you prefer active or relaxing hobbies?",
          "Do you think hobbies are important for a balanced life?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a creative person you know or admire",
    bulletPoints: ["who this person is", "what they do that is creative", "how you know about this person", "and explain why you admire their creativity"],
    followUps: ["Do you think creativity can be taught, or is it something people are born with?", "How important is creativity in jobs that aren't traditionally seen as creative?"],
  },
  part3: {
    questions: [
      "Why do you think some societies value creativity more than others?",
      "Do you think creativity is becoming more or less important in the modern workplace?",
      "How might AI tools change what it means to be creative?",
      "Should creative subjects be given equal importance to academic subjects in schools?",
      "Do you think financial pressure can stop people from pursuing creative careers?",
    ],
  },
};

const SPEAKING_TEST_26 = {
  id: "stest-26",
  number: 26,
  part1: {
    topics: [
      {
        topic: "History (revisited)",
        questions: [
          "Is there a historical figure you find particularly interesting?",
          "Do you enjoy watching historical documentaries or films?",
          "Have you visited any museums recently?",
          "Do you think your country teaches its history accurately?",
        ],
      },
      {
        topic: "Weather (revisited)",
        questions: [
          "What's the most extreme weather you've ever experienced?",
          "Do you prefer hot or cold weather?",
          "Does weather affect how productive you feel?",
          "Do people in your country talk about the weather often?",
        ],
      },
      {
        topic: "Books & Reading (revisited)",
        questions: [
          "Do you have a favourite author?",
          "Do you prefer reading before bed or during the day?",
          "Have you ever read a book that changed how you think about something?",
          "Do you think people read less than they used to?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe an old building or historical site",
    bulletPoints: ["where this building or site is", "what it looks like", "what its history is, if you know", "and explain why you find it interesting"],
    followUps: ["Do you think old buildings should always be preserved rather than demolished?", "How can cities balance modern development with protecting historical sites?"],
  },
  part3: {
    questions: [
      "Why do you think some countries prioritise preserving old buildings more than others?",
      "Do you think historical buildings should be adapted for modern use, or kept as they originally were?",
      "How does rapid urban development affect a city's cultural identity?",
      "Should there be stricter laws protecting historical sites from private development?",
      "Do you think future generations will value preservation as much as we do today?",
    ],
  },
};

const SPEAKING_TEST_27 = {
  id: "stest-27",
  number: 27,
  part1: {
    topics: [
      {
        topic: "Celebrations (revisited)",
        questions: [
          "What was the best celebration you've ever attended?",
          "Do you enjoy planning celebrations for other people?",
          "Are gifts an important part of celebrations in your culture?",
          "Do you prefer celebrating with a large group or a few close people?",
        ],
      },
      {
        topic: "Technology (revisited)",
        questions: [
          "What was the first piece of technology you remember owning?",
          "Do you get frustrated when technology doesn't work properly?",
          "Do you upgrade your devices often?",
          "Is there any technology you deliberately avoid using?",
        ],
      },
      {
        topic: "Daily Routine (revisited)",
        questions: [
          "What's the first thing you do after waking up?",
          "Do you follow the same routine every weekday?",
          "How do you usually wind down before bed?",
          "Would you like your daily routine to be more structured or more flexible?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a gift you gave or received that was special",
    bulletPoints: ["what the gift was", "who gave or received it", "the occasion it was for", "and explain why this gift was special"],
    followUps: ["Do you think the value of a gift matters more than the thought behind it?", "How do gift-giving customs differ between cultures?"],
  },
  part3: {
    questions: [
      "Why do you think gift-giving is such a common practice across different cultures?",
      "Do you think people feel pressured to spend more than they can afford on gifts?",
      "How has online shopping changed the way people choose and give gifts?",
      "Should children be taught about the value of giving rather than just receiving?",
      "Do you think handmade gifts are more meaningful than store-bought ones?",
    ],
  },
};

const SPEAKING_TEST_28 = {
  id: "stest-28",
  number: 28,
  part1: {
    topics: [
      {
        topic: "Hometown (revisited)",
        questions: [
          "How has your hometown changed since you were young?",
          "What's the best time of year to visit your hometown?",
          "Do most of your friends still live in your hometown?",
          "Would you recommend your hometown as a place to live?",
        ],
      },
      {
        topic: "Cooking (revisited)",
        questions: [
          "Do you enjoy cooking for other people?",
          "What's a dish from your culture that you're proud of being able to cook?",
          "Do you follow recipes exactly, or do you like to experiment?",
          "Do you think cooking at home is healthier than eating out?",
        ],
      },
      {
        topic: "Neighbours (revisited)",
        questions: [
          "Do you think it's important to introduce yourself to new neighbours?",
          "Have your neighbours ever caused you any problems?",
          "Do you feel safe in the neighbourhood where you live?",
          "What would make an ideal neighbourhood, in your opinion?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a local event or community activity",
    bulletPoints: ["what the event or activity was", "where and when it took place", "who was involved", "and explain what you liked about it"],
    followUps: ["Do you think community events are important for bringing people together?", "How can local governments encourage more community involvement?"],
  },
  part3: {
    questions: [
      "Why do you think a strong sense of community matters in a neighbourhood?",
      "Do you think people today are less involved in their local communities than in the past?",
      "How can technology help or hurt community connections?",
      "Should local governments invest more money in community events and spaces?",
      "Do you think volunteering benefits the volunteer as much as the community?",
    ],
  },
};

const SPEAKING_TEST_29 = {
  id: "stest-29",
  number: 29,
  part1: {
    topics: [
      {
        topic: "Work (revisited)",
        questions: [
          "Do you prefer working alone or as part of a team?",
          "What kind of work environment helps you be most productive?",
          "Have you ever had a mentor at work or in your studies?",
          "Do you think it's important to enjoy the work you do?",
        ],
      },
      {
        topic: "Free Time (revisited)",
        questions: [
          "Do you ever feel like you don't have enough free time?",
          "What would you do with an extra hour of free time each day?",
          "Do you prefer spending free time indoors or outdoors?",
          "Has the way you spend your free time changed as you've gotten older?",
        ],
      },
      {
        topic: "Shopping (revisited)",
        questions: [
          "Do you enjoy shopping for gifts for other people?",
          "Do you compare prices before buying something expensive?",
          "Have you ever regretted buying something?",
          "Do you prefer shopping alone or with someone else?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe an item of technology you recently bought",
    bulletPoints: ["what the item was", "why you decided to buy it", "how you use it", "and explain whether it has met your expectations"],
    followUps: ["Do you research a lot before buying new technology?", "How often do you think people should upgrade their electronic devices?"],
  },
  part3: {
    questions: [
      "Why do you think people are drawn to buying the newest technology?",
      "Do you think planned obsolescence is a real problem in the technology industry?",
      "How does electronic waste affect the environment?",
      "Should companies be required to make devices easier to repair?",
      "Do you think people will need to own less physical technology in the future?",
    ],
  },
};

const SPEAKING_TEST_30 = {
  id: "stest-30",
  number: 30,
  part1: {
    topics: [
      {
        topic: "Friends (revisited)",
        questions: [
          "What activities do you usually do with your friends?",
          "Do you think it's harder to make friends as an adult?",
          "Have your friendships changed much over time?",
          "What do you value most in a friendship?",
        ],
      },
      {
        topic: "Weather (revisited)",
        questions: [
          "Do you enjoy rainy days, or do you find them dull?",
          "How does the local climate affect people's lifestyle where you live?",
          "Do you check weather apps before planning outdoor activities?",
          "Would you ever move somewhere for the climate alone?",
        ],
      },
      {
        topic: "Public Holidays (revisited)",
        questions: [
          "Do you usually travel abroad or stay local during public holidays?",
          "What's your favourite memory from a public holiday?",
          "Do public holidays in your country have religious or historical origins?",
          "Do you think it's important to keep traditional holiday customs alive?",
        ],
      },
    ],
  },
  part2: {
    cueCardTitle: "Describe a happy memory from your childhood",
    bulletPoints: ["what the memory is", "who was involved", "where it took place", "and explain why this memory makes you happy"],
    followUps: ["Do you think childhood memories shape a person's adult personality?", "Why do you think certain memories stay with us more clearly than others?"],
  },
  part3: {
    questions: [
      "Why do you think people often feel nostalgic about their childhood?",
      "Do you think children today will have very different memories from those of previous generations?",
      "How does memory change or become less reliable over time?",
      "Should parents make a deliberate effort to create special memories for their children?",
      "Do you think technology, like photos and videos, changes the way people remember their past?",
    ],
  },
};




const SPEAKING_TESTS = [SPEAKING_TEST_1, SPEAKING_TEST_2, SPEAKING_TEST_3, SPEAKING_TEST_4, SPEAKING_TEST_5, SPEAKING_TEST_6, SPEAKING_TEST_7, SPEAKING_TEST_8, SPEAKING_TEST_9, SPEAKING_TEST_10, SPEAKING_TEST_11, SPEAKING_TEST_12, SPEAKING_TEST_13, SPEAKING_TEST_14, SPEAKING_TEST_15, SPEAKING_TEST_16, SPEAKING_TEST_17, SPEAKING_TEST_18, SPEAKING_TEST_19, SPEAKING_TEST_20, SPEAKING_TEST_21, SPEAKING_TEST_22, SPEAKING_TEST_23, SPEAKING_TEST_24, SPEAKING_TEST_25, SPEAKING_TEST_26, SPEAKING_TEST_27, SPEAKING_TEST_28, SPEAKING_TEST_29, SPEAKING_TEST_30];

/* ============================================================
   DATA: QUICK PRACTICE QUESTION BANK
   Exact-replica-style individual questions across all three
   parts, browsable one at a time — no full test required, no
   pressure to complete a set. This is the "just practise
   speaking to a real-format question" mode.
   ============================================================ */
const PRACTICE_PART1 = [
  { id: "qp1-1", topic: "Studies or Work", question: "What subject or field do you study or work in?" },
  { id: "qp1-2", topic: "Music", question: "What kind of music do you enjoy listening to?" },
  { id: "qp1-3", topic: "Neighbours", question: "Do you know your neighbours well?" },
  { id: "qp1-4", topic: "Cooking", question: "Do you enjoy cooking? Why or why not?" },
  { id: "qp1-5", topic: "Public Transport", question: "How do you usually travel around your city?" },
  { id: "qp1-6", topic: "Shopping", question: "Do you enjoy shopping, or do you find it stressful?" },
  { id: "qp1-7", topic: "Sport", question: "Do you play or watch any sports?" },
  { id: "qp1-8", topic: "Social Media", question: "How often do you use social media?" },
  { id: "qp1-9", topic: "Films", question: "What kind of films do you like to watch?" },
  { id: "qp1-10", topic: "Mornings", question: "Are you a morning person or a night person?" },
  { id: "qp1-11", topic: "Colours", question: "What's your favourite colour, and why?" },
  { id: "qp1-12", topic: "Gifts", question: "Do you enjoy giving gifts to other people?" },
];

const PRACTICE_PART2 = [
  {
    id: "qp2-1",
    cueCardTitle: "Describe a person who has influenced you",
    bulletPoints: ["who this person is", "how you know them", "what they have done that influenced you", "and explain how this influence has affected your life"],
  },
  {
    id: "qp2-2",
    cueCardTitle: "Describe a piece of technology you find useful",
    bulletPoints: ["what it is", "how often you use it", "how you learned to use it", "and explain why you find it useful"],
  },
  {
    id: "qp2-3",
    cueCardTitle: "Describe a place you would like to visit in the future",
    bulletPoints: ["where it is", "how you learned about this place", "what you would do there", "and explain why you want to go there"],
  },
  {
    id: "qp2-4",
    cueCardTitle: "Describe an important decision you have made",
    bulletPoints: ["what the decision was", "when you made it", "what factors you considered", "and explain how this decision affected your life"],
  },
  {
    id: "qp2-5",
    cueCardTitle: "Describe a time you helped someone",
    bulletPoints: ["who you helped", "what the situation was", "what you did to help", "and explain how you felt about helping them"],
  },
  {
    id: "qp2-6",
    cueCardTitle: "Describe a tradition or custom in your country",
    bulletPoints: ["what the tradition is", "when it takes place", "how people usually celebrate or observe it", "and explain why this tradition is important"],
  },
  {
    id: "qp2-7",
    cueCardTitle: "Describe a goal you would like to achieve",
    bulletPoints: ["what the goal is", "why this goal is important to you", "what steps you need to take to achieve it", "and explain how you would feel if you achieved it"],
  },
  {
    id: "qp2-8",
    cueCardTitle: "Describe a change you would like to make in your life",
    bulletPoints: ["what the change is", "why you want to make this change", "how you plan to make it happen", "and explain how this change would benefit you"],
  },
];

const PRACTICE_PART3 = [
  { id: "qp3-1", topic: "Technology & Society", question: "How has technology changed the way people communicate with each other?" },
  { id: "qp3-2", topic: "Technology & Society", question: "Do you think people are becoming too dependent on technology?" },
  { id: "qp3-3", topic: "Work & Careers", question: "What qualities do you think make someone a good leader?" },
  { id: "qp3-4", topic: "Work & Careers", question: "Do you think job security is less common now than in the past?" },
  { id: "qp3-5", topic: "Environment", question: "What can individuals do to help protect the environment?" },
  { id: "qp3-6", topic: "Environment", question: "Should governments do more to tackle climate change, even if it costs businesses money?" },
  { id: "qp3-7", topic: "Education", question: "Do you think university education is necessary for a successful career?" },
  { id: "qp3-8", topic: "Education", question: "How might the way children learn change over the next twenty years?" },
  { id: "qp3-9", topic: "Culture & Society", question: "How important is it for a country to preserve its traditional customs?" },
  { id: "qp3-10", topic: "Culture & Society", question: "Do you think globalisation is making cultures around the world more similar?" },
];

/* ============================================================
   TEST RUNNER — steps through Part 1 (multiple short questions
   across 3 topics) -> Part 2 (prep timer, long turn, follow-ups)
   -> Part 3 (discussion questions), then compiles one transcript
   for scoring, same way a real 11-14 minute interview is judged
   holistically rather than question-by-question.
   ============================================================ */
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
const CRITERION_LABELS = {
  fluency: "Fluency & Coherence",
  lexical: "Lexical Resource",
  grammar: "Grammatical Range & Accuracy",
};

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
   HEADER
   ============================================================ */
function Header({ screen, setScreen }) {
  const tabs = [
    { id: "tests", label: "Full Tests", icon: Layers },
    { id: "practice", label: "Quick Practice", icon: Sparkles },
    { id: "history", label: "Progress", icon: HistoryIcon },
  ];
  return (
    <div className="sticky top-0 z-10 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <Mic2 className="h-5 w-5 text-emerald-400" />
          <span className="font-display text-sm font-bold text-white">IELTS Speaking Lab</span>
        </div>
        <div className="flex gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setScreen(t.id)}
              className={`font-body inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                screen === t.id || (screen === "runner" && t.id === "tests") || (screen === "results" && t.id === "tests")
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <t.icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   APP SHELL
   ============================================================ */
function App() {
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
    <div className="min-h-screen bg-slate-950">
      <FontLoader />
      <Header screen={screen} setScreen={setScreen} />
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

export default App;
