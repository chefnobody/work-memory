import { useState, useEffect, useRef, useCallback } from "react";

const DEBRIEF_QUESTIONS = [
  "What was the most important thing you worked on today?",
  "What did you learn or discover that was new?",
  "Was there anything that confused you or that you'd like to understand better?",
  "Any key decisions made, or context you want to remember for next week?",
  "Anything you want to follow up on tomorrow?",
];

const STORAGE_KEY = "workmemory:entries";

// --- Storage helpers (localStorage) ---

function loadEntries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function persistEntries(entries) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch (err) {
    console.error("Failed to save entries:", err);
  }
}

// --- Utilities ---

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric", year: "numeric",
  });
}

// --- Speech recognition hook ---

function useSpeechRecognition() {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const recognitionRef = useRef(null);

  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      const recognition = new SR();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";
      recognition.onresult = (event) => {
        let final = "";
        let interim = "";
        for (let i = 0; i < event.results.length; i++) {
          if (event.results[i].isFinal) final += event.results[i][0].transcript + " ";
          else interim += event.results[i][0].transcript;
        }
        setTranscript(final + interim);
      };
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);
      recognitionRef.current = recognition;
    }
  }, []);

  const startListening = useCallback(() => {
    if (recognitionRef.current) {
      setTranscript("");
      recognitionRef.current.start();
      setIsListening(true);
    }
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }
  }, []);

  const supported = typeof window !== "undefined" &&
    !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  return { isListening, transcript, startListening, stopListening, supported, setTranscript };
}

// --- Quiz generation via serverless function ---

async function generateQuizFromAPI(entrySummaries) {
  const res = await fetch("/api/quiz", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entries: entrySummaries }),
  });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

// =============================================
// Components
// =============================================

function MicButton({ isListening, onClick, supported }) {
  if (!supported) return null;
  return (
    <button
      onClick={onClick}
      className="mic-btn"
      data-active={isListening}
      title={isListening ? "Stop recording" : "Start recording"}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
        stroke={isListening ? "#c0392b" : "#8b7355"}
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
        <line x1="12" y1="19" x2="12" y2="23" />
        <line x1="8" y1="23" x2="16" y2="23" />
      </svg>
    </button>
  );
}

function DebriefView({ onSave }) {
  const [currentQ, setCurrentQ] = useState(0);
  const [answers, setAnswers] = useState(Array(DEBRIEF_QUESTIONS.length).fill(""));
  const [inputValue, setInputValue] = useState("");
  const [saved, setSaved] = useState(false);
  const speech = useSpeechRecognition();
  const textareaRef = useRef(null);

  useEffect(() => {
    if (speech.transcript) {
      setInputValue((prev) => {
        const base = prev.endsWith(" ") ? prev : prev ? prev + " " : "";
        return base + speech.transcript;
      });
    }
  }, [speech.transcript]);

  useEffect(() => {
    if (textareaRef.current) textareaRef.current.focus();
  }, [currentQ]);

  const handleNext = () => {
    const updated = [...answers];
    updated[currentQ] = inputValue.trim();
    setAnswers(updated);
    setInputValue("");
    speech.setTranscript("");
    if (currentQ < DEBRIEF_QUESTIONS.length - 1) setCurrentQ(currentQ + 1);
  };

  const handleBack = () => {
    const updated = [...answers];
    updated[currentQ] = inputValue.trim();
    setAnswers(updated);
    if (currentQ > 0) {
      setCurrentQ(currentQ - 1);
      setInputValue(answers[currentQ - 1]);
    }
  };

  const handleSave = () => {
    const updated = [...answers];
    updated[currentQ] = inputValue.trim();
    onSave({
      id: generateId(),
      date: new Date().toISOString(),
      responses: DEBRIEF_QUESTIONS.map((q, i) => ({ question: q, answer: updated[i] })),
    });
    setSaved(true);
  };

  const isLast = currentQ === DEBRIEF_QUESTIONS.length - 1;
  const progress = ((currentQ + 1) / DEBRIEF_QUESTIONS.length) * 100;

  if (saved) {
    return (
      <div className="empty-state">
        <div className="empty-icon">✓</div>
        <h2 className="serif-heading">Debrief saved</h2>
        <p className="muted">Come back tomorrow, or head to Review to quiz yourself.</p>
      </div>
    );
  }

  return (
    <div className="content-col">
      {/* Progress bar */}
      <div className="progress-wrap">
        <div className="progress-labels">
          <span>Question {currentQ + 1} of {DEBRIEF_QUESTIONS.length}</span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <h2 className="serif-heading question-text">{DEBRIEF_QUESTIONS[currentQ]}</h2>

      <div className="input-row">
        <textarea
          ref={textareaRef}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && e.metaKey) isLast ? handleSave() : handleNext(); }}
          placeholder="Type or speak your answer..."
          rows={4}
          className="answer-input"
        />
        <MicButton
          isListening={speech.isListening}
          onClick={speech.isListening ? speech.stopListening : speech.startListening}
          supported={speech.supported}
        />
      </div>

      {speech.isListening && (
        <div className="listening-indicator">
          <span className="listening-dot" />
          Listening… speak naturally, then stop when done.
        </div>
      )}

      <div className="nav-row">
        <button onClick={handleBack} disabled={currentQ === 0} className="btn-outline">← Back</button>
        <button onClick={isLast ? handleSave : handleNext} disabled={!inputValue.trim()} className="btn-primary">
          {isLast ? "Save Debrief ✓" : "Next →"}
        </button>
      </div>
      <p className="hint">⌘+Enter to continue</p>
    </div>
  );
}

function LogView({ entries, onDelete }) {
  const [expanded, setExpanded] = useState(null);

  if (!entries.length) {
    return (
      <div className="empty-state">
        <div className="empty-icon">📓</div>
        <p className="muted">No entries yet. Complete a daily debrief to get started.</p>
      </div>
    );
  }

  return (
    <div className="content-col">
      {entries.map((entry, i) => (
        <div key={entry.id} className="log-card" style={{ animationDelay: `${i * 0.05}s` }}>
          <button
            className="log-card-header"
            onClick={() => setExpanded(expanded === entry.id ? null : entry.id)}
          >
            <div>
              <span className="log-date">{formatDate(entry.date)}</span>
              <span className="log-count">{entry.responses.filter(r => r.answer).length} answers</span>
            </div>
            <span className="log-chevron" data-open={expanded === entry.id}>▾</span>
          </button>
          {expanded === entry.id && (
            <div className="log-card-body">
              {entry.responses.map((r, j) => r.answer && (
                <div key={j} className="log-qa">
                  <p className="log-q">{r.question}</p>
                  <p className="log-a">{r.answer}</p>
                </div>
              ))}
              <button onClick={() => onDelete(entry.id)} className="btn-ghost">Delete entry</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function ReviewView({ entries }) {
  const [quizData, setQuizData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [revealed, setRevealed] = useState({});
  const [range, setRange] = useState("week");

  const filtered = entries.filter((e) => {
    const diff = (Date.now() - new Date(e.date).getTime()) / 86400000;
    if (range === "week") return diff <= 7;
    if (range === "2weeks") return diff <= 14;
    return true;
  });

  const generateQuiz = async () => {
    if (!filtered.length) return;
    setLoading(true);
    setError(null);
    setRevealed({});

    const summaries = filtered.map((e) =>
      `[${formatDate(e.date)}]\n` +
      e.responses.filter((r) => r.answer).map((r) => `Q: ${r.question}\nA: ${r.answer}`).join("\n")
    ).join("\n\n---\n\n");

    try {
      const quiz = await generateQuizFromAPI(summaries);
      setQuizData(quiz);
    } catch (err) {
      setError("Couldn't generate quiz. Check that your API key is set and try again.");
      console.error(err);
    }
    setLoading(false);
  };

  if (!entries.length) {
    return (
      <div className="empty-state">
        <div className="empty-icon">🧠</div>
        <p className="muted">Log a few debriefs first, then come back to quiz yourself.</p>
      </div>
    );
  }

  return (
    <div className="content-col">
      <div className="range-row">
        {[["week", "Past week"], ["2weeks", "Past 2 weeks"], ["all", "All time"]].map(([v, l]) => (
          <button key={v} onClick={() => setRange(v)} className="range-btn" data-active={range === v}>{l}</button>
        ))}
      </div>
      <p className="muted center">{filtered.length} entr{filtered.length === 1 ? "y" : "ies"} in range</p>

      {!quizData && !loading && (
        <div className="center">
          <button onClick={generateQuiz} disabled={!filtered.length} className="btn-primary large">
            Generate Quiz
          </button>
          <p className="hint" style={{ marginTop: 12 }}>AI will create questions from your journal entries</p>
        </div>
      )}

      {loading && (
        <div className="center" style={{ padding: 40 }}>
          <div className="spinner" />
          <p className="muted" style={{ marginTop: 16 }}>Creating your quiz…</p>
        </div>
      )}

      {error && (
        <div className="center" style={{ color: "#c0392b" }}>
          <p>{error}</p>
          <button onClick={generateQuiz} className="btn-outline" style={{ marginTop: 12, borderColor: "#c0392b", color: "#c0392b" }}>Retry</button>
        </div>
      )}

      {quizData && (
        <div>
          {quizData.map((item, i) => (
            <div key={i} className="quiz-card" style={{ animationDelay: `${i * 0.08}s` }}>
              <span className="quiz-num">{i + 1}</span>
              <div className="quiz-body">
                <p className="quiz-q">{item.question}</p>
                {revealed[i] ? (
                  <div className="quiz-answer">{item.answer}</div>
                ) : (
                  <button onClick={() => setRevealed({ ...revealed, [i]: true })} className="btn-reveal">
                    Reveal answer
                  </button>
                )}
              </div>
            </div>
          ))}
          <div className="center" style={{ marginTop: 24 }}>
            <button onClick={generateQuiz} className="btn-outline">New Quiz</button>
          </div>
        </div>
      )}
    </div>
  );
}

// =============================================
// Main App
// =============================================

export default function App() {
  const [tab, setTab] = useState("debrief");
  const [entries, setEntries] = useState(() => loadEntries());

  const saveEntries = (updated) => {
    setEntries(updated);
    persistEntries(updated);
  };

  const tabs = [
    { id: "debrief", label: "Debrief", icon: "✦" },
    { id: "log", label: "Log", icon: "◫" },
    { id: "review", label: "Review", icon: "◇" },
  ];

  return (
    <div className="app">
      <style>{STYLES}</style>

      <header className="header">
        <h1 className="app-title">Work Memory</h1>
        <p className="app-subtitle">debrief · remember · review</p>
      </header>

      <nav className="tab-bar">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className="tab-btn" data-active={tab === t.id}>
            <span className="tab-icon">{t.icon}</span>{t.label}
          </button>
        ))}
      </nav>

      <main className="main">
        {tab === "debrief" && <DebriefView onSave={(e) => saveEntries([e, ...entries])} />}
        {tab === "log" && <LogView entries={entries} onDelete={(id) => saveEntries(entries.filter(e => e.id !== id))} />}
        {tab === "review" && <ReviewView entries={entries} />}
      </main>
    </div>
  );
}

// =============================================
// Styles
// =============================================

const STYLES = `
@import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700&family=Source+Serif+4:ital,wght@0,300;0,400;0,600;1,400&display=swap');

*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
::selection { background: #d4c9b8; }
textarea::placeholder { color: #c4b8a5; }

@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }

.app {
  min-height: 100vh;
  background: linear-gradient(180deg, #faf6f0 0%, #f3ede4 100%);
  font-family: 'Source Serif 4', Georgia, serif;
  color: #3e3225;
}

.header { padding: 32px 24px 0; text-align: center; }
.app-title {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 28px; font-weight: 700; color: #3e3225; letter-spacing: -0.02em;
}
.app-subtitle { font-size: 14px; color: #8b7355; margin-top: 4px; font-style: italic; }

.tab-bar { display: flex; justify-content: center; gap: 4px; padding: 20px 24px 0; }
.tab-btn {
  padding: 10px 24px; font-size: 14px;
  font-family: 'Source Serif 4', Georgia, serif;
  font-weight: 400; border: none;
  border-bottom: 2px solid transparent;
  background: none; color: #b0a48e; cursor: pointer; transition: all 0.2s;
}
.tab-btn[data-active="true"] { font-weight: 600; border-bottom-color: #3e3225; color: #3e3225; }
.tab-icon { margin-right: 6px; font-size: 12px; }

.main { padding: 32px 24px 60px; }
.content-col { max-width: 620px; margin: 0 auto; }
.center { text-align: center; }

.serif-heading {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 22px; font-weight: 600; color: #3e3225; line-height: 1.4;
}
.question-text { margin-bottom: 24px; }
.muted { color: #8b7355; font-size: 15px; }
.hint { text-align: center; margin-top: 16px; font-size: 12px; color: #b0a48e; }

/* Progress */
.progress-wrap { margin-bottom: 32px; }
.progress-labels { display: flex; justify-content: space-between; margin-bottom: 6px; font-size: 12px; color: #8b7355; letter-spacing: 0.06em; text-transform: uppercase; }
.progress-track { height: 3px; background: #e8e0d4; border-radius: 2px; overflow: hidden; }
.progress-fill { height: 100%; background: #8b7355; border-radius: 2px; transition: width 0.4s ease; }

/* Input area */
.input-row { display: flex; gap: 10px; align-items: flex-end; margin-bottom: 24px; }
.answer-input {
  flex: 1; padding: 14px 16px; font-size: 15px; line-height: 1.6;
  font-family: 'Source Serif 4', Georgia, serif;
  border: 1.5px solid #d4c9b8; border-radius: 10px;
  background: #fffdf9; color: #3e3225; resize: vertical; outline: none;
  transition: border-color 0.2s;
}
.answer-input:focus { border-color: #8b7355; }

.mic-btn {
  width: 44px; height: 44px; border-radius: 50%;
  border: 2px solid #8b7355; background: #faf6f0;
  cursor: pointer; display: flex; align-items: center; justify-content: center;
  transition: all 0.2s; flex-shrink: 0;
}
.mic-btn[data-active="true"] { border-color: #c0392b; background: #fde8e8; animation: pulse 1.2s infinite; }

.listening-indicator {
  padding: 8px 14px; background: #fde8e8; border-radius: 8px;
  font-size: 13px; color: #c0392b; margin-bottom: 16px;
  display: flex; align-items: center; gap: 8px;
}
.listening-dot {
  width: 8px; height: 8px; border-radius: 50%; background: #c0392b; animation: pulse 1.2s infinite;
}

/* Buttons */
.nav-row { display: flex; justify-content: space-between; }
.btn-outline {
  padding: 10px 20px; font-size: 14px; border: 1.5px solid #d4c9b8; border-radius: 8px;
  background: transparent; color: #8b7355; cursor: pointer;
  font-family: 'Source Serif 4', Georgia, serif;
}
.btn-outline:disabled { color: #c4b8a5; cursor: default; }
.btn-primary {
  padding: 10px 24px; font-size: 14px; border: none; border-radius: 8px;
  background: #3e3225; color: #faf6f0; cursor: pointer;
  font-family: 'Source Serif 4', Georgia, serif; font-weight: 600; transition: background 0.2s;
}
.btn-primary:disabled { background: #c4b8a5; cursor: default; }
.btn-primary.large { padding: 14px 32px; font-size: 16px; border-radius: 10px; font-family: 'Playfair Display', Georgia, serif; }
.btn-ghost {
  margin-top: 8px; padding: 6px 14px; font-size: 12px;
  border: 1px solid #e0d0c0; border-radius: 6px;
  background: transparent; color: #b0a48e; cursor: pointer;
}
.btn-reveal {
  padding: 8px 16px; font-size: 13px; border: 1.5px dashed #d4c9b8; border-radius: 8px;
  background: transparent; color: #8b7355; cursor: pointer;
  font-family: 'Source Serif 4', Georgia, serif;
}

/* Range buttons */
.range-row { display: flex; gap: 8px; margin-bottom: 24px; justify-content: center; }
.range-btn {
  padding: 8px 16px; font-size: 13px; border-radius: 20px;
  border: 1.5px solid #d4c9b8; background: transparent; color: #8b7355;
  cursor: pointer; font-family: 'Source Serif 4', Georgia, serif; transition: all 0.2s;
}
.range-btn[data-active="true"] { border-color: #3e3225; background: #3e3225; color: #faf6f0; }

/* Log cards */
.log-card {
  margin-bottom: 12px; border-radius: 10px; border: 1.5px solid #e8e0d4;
  background: #fffdf9; overflow: hidden; animation: fadeIn 0.3s ease both;
}
.log-card-header {
  width: 100%; padding: 16px 20px; display: flex; justify-content: space-between;
  align-items: center; background: none; border: none; cursor: pointer; text-align: left;
}
.log-date { font-family: 'Playfair Display', Georgia, serif; font-size: 16px; font-weight: 600; color: #3e3225; }
.log-count { font-size: 12px; color: #b0a48e; margin-left: 12px; }
.log-chevron { color: #8b7355; font-size: 18px; transition: transform 0.2s; }
.log-chevron[data-open="true"] { transform: rotate(180deg); }
.log-card-body { padding: 0 20px 20px; }
.log-qa { margin-bottom: 16px; }
.log-q { font-size: 12px; color: #8b7355; margin-bottom: 4px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
.log-a { font-size: 14px; color: #3e3225; line-height: 1.6; font-family: 'Source Serif 4', Georgia, serif; }

/* Quiz */
.quiz-card {
  display: flex; gap: 12px; align-items: flex-start;
  margin-bottom: 16px; padding: 20px; border-radius: 10px;
  border: 1.5px solid #e8e0d4; background: #fffdf9;
  animation: fadeIn 0.3s ease both;
}
.quiz-num {
  width: 28px; height: 28px; border-radius: 50%; background: #f0ebe2;
  display: flex; align-items: center; justify-content: center;
  font-size: 13px; font-weight: 700; color: #8b7355; flex-shrink: 0;
}
.quiz-body { flex: 1; }
.quiz-q {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 15px; font-weight: 600; color: #3e3225; line-height: 1.5; margin-bottom: 10px;
}
.quiz-answer {
  padding: 12px 16px; background: #f0ebe2; border-radius: 8px;
  font-size: 14px; color: #5a4a36; line-height: 1.5;
  font-family: 'Source Serif 4', Georgia, serif; border-left: 3px solid #8b7355;
}

/* Empty state */
.empty-state { text-align: center; padding: 60px 20px; }
.empty-icon { font-size: 48px; margin-bottom: 16px; }

/* Spinner */
.spinner {
  width: 32px; height: 32px; border: 3px solid #e8e0d4;
  border-top-color: #8b7355; border-radius: 50%;
  animation: spin 0.8s linear infinite; margin: 0 auto;
}
`;
