import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import { api, Exercise, Level, Message } from "./api";
import logo from "./assets/ragabot-original.svg";

const levels: Array<{ value: Level; label: string; description: string }> = [
  { value: "Beginner", label: "Pemula", description: "Baru memulai atau kembali aktif setelah jeda." },
  { value: "Intermediate", label: "Menengah", description: "Sudah rutin dan siap meningkatkan intensitas." },
  { value: "Advanced", label: "Lanjutan", description: "Berpengalaman dengan latihan yang menantang." },
];

const prompts = [
  { label: "Lengan & dada", message: "Berikan olahraga lengan dan dada" },
  { label: "Perut", message: "Berikan olahraga perut" },
  { label: "Kaki", message: "Berikan olahraga kaki" },
  { label: "Seluruh tubuh", message: "Berikan olahraga seluruh tubuh" },
  { label: "Kardio", message: "Berikan olahraga cardio" },
];
const storageKey = "ragabot-conversation-id";

function levelLabel(level: Level) {
  return levels.find((item) => item.value === level)?.label ?? level;
}

export default function App() {
  const [conversationId, setConversationId] = useState<string | null>(() => localStorage.getItem(storageKey));
  const [level, setLevel] = useState<Level | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [isLoading, setIsLoading] = useState(Boolean(conversationId));
  const [isSending, setIsSending] = useState(false);
  const [isLevelMenuOpen, setIsLevelMenuOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!conversationId) return;
    api.getConversation(conversationId)
      .then((conversation) => {
        setLevel(conversation.level);
        setMessages(conversation.messages);
      })
      .catch(() => {
        localStorage.removeItem(storageKey);
        setConversationId(null);
      })
      .finally(() => setIsLoading(false));
  }, [conversationId]);

  useEffect(() => {
    transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, isSending]);

  function resizeTextarea() {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 136)}px`;
  }

  async function chooseLevel(nextLevel: Level) {
    setIsLevelMenuOpen(false);
    setError(null);
    try {
      if (!conversationId) {
        const conversation = await api.createConversation(nextLevel);
        localStorage.setItem(storageKey, conversation.id);
        setConversationId(conversation.id);
        setLevel(conversation.level);
        setMessages([{ id: 0, sender: "bot", content: `Halo, saya RagaBot. Level ${levelLabel(nextLevel)} sudah dipilih. Bagian tubuh mana yang ingin kamu latih hari ini?`, exercises: [], createdAt: "" }]);
      } else {
        await api.updateLevel(conversationId, nextLevel);
        setLevel(nextLevel);
        setMessages((current) => [...current, { id: Date.now(), sender: "bot", content: `Level latihan diubah menjadi ${levelLabel(nextLevel)}.`, exercises: [], createdAt: "" }]);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Level tidak dapat diubah. Coba lagi.");
    }
  }

  async function sendMessage(content = draft) {
    if (!conversationId || !content.trim() || isSending) return;
    setIsSending(true);
    setError(null);
    const text = content.trim();
    setDraft("");
    const temporary: Message = { id: Date.now(), sender: "user", content: text, exercises: [], createdAt: "" };
    setMessages((current) => [...current, temporary]);
    try {
      const response = await api.sendMessage(conversationId, text);
      setMessages((current) => [...current.filter((message) => message.id !== temporary.id), temporary, response.message]);
    } catch (caught) {
      setMessages((current) => current.filter((message) => message.id !== temporary.id));
      setDraft(text);
      setError(caught instanceof Error ? caught.message : "Pesan tidak dapat dikirim. Coba lagi.");
    } finally {
      setIsSending(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void sendMessage();
  }

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  }

  async function reset() {
    if (!conversationId || !window.confirm("Hapus semua riwayat percakapan? Tindakan ini tidak dapat dibatalkan.")) return;
    setError(null);
    try {
      await api.clearMessages(conversationId);
      setMessages([]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Riwayat tidak dapat dihapus. Coba lagi.");
    }
  }

  return (
    <main className="app-shell">
      {isLoading ? <section className="loading-screen"><img src={logo} alt="RagaBot" /><p>Menyiapkan latihanmu...</p></section> : !level ? (
        <WelcomeScreen error={error} onChooseLevel={chooseLevel} />
      ) : (
        <section className="chat-shell">
          <header className="chat-topbar">
            <div className="topbar-brand"><img src={logo} alt="" /><div><strong>RagaBot</strong><span>Teman latihanmu</span></div></div>
            <div className="topbar-actions"><div className="level-control"><button className="level-trigger" type="button" onClick={() => setIsLevelMenuOpen((open) => !open)} disabled={isSending} aria-expanded={isLevelMenuOpen} aria-haspopup="menu"><span className={`level-status ${level.toLowerCase()}`} /><span className="level-trigger-label">Level</span><strong>{levelLabel(level)}</strong><span className="chevron" aria-hidden="true">⌄</span></button>{isLevelMenuOpen && <div className="level-menu" role="menu" aria-label="Pilih level latihan">{levels.map((item) => <button key={item.value} type="button" role="menuitem" className={item.value === level ? "selected" : ""} onClick={() => void chooseLevel(item.value)}><span className={`level-status ${item.value.toLowerCase()}`} /><span>{item.label}</span>{item.value === level && <span aria-hidden="true">✓</span>}</button>)}</div>}</div><button className="clear-button" type="button" onClick={() => void reset()} disabled={isSending}>Hapus riwayat</button></div>
          </header>
          <section className="conversation-panel">
            <header className="conversation-header"><h1>Latihan hari ini</h1><span>Ruang latihanmu bersama RagaBot</span></header>
            <div className="transcript" ref={transcriptRef} aria-live="polite">{messages.length === 0 && !isSending && <EmptyChat onSend={sendMessage} />}{messages.map((message) => <ChatMessage key={message.id} message={message} />)}{isSending && <div className="message bot"><span className="message-label">RagaBot</span><p className="typing">Menyiapkan latihan...</p></div>}</div>
            <div className="compose-area">
              {(messages.length > 0 || isSending) && <nav className="workout-bar" aria-label="Pilih jenis latihan"><span>Coba latihan</span>{prompts.map((prompt) => <button key={prompt.message} type="button" onClick={() => void sendMessage(prompt.message)} disabled={isSending}>{prompt.label}</button>)}</nav>}
              <form className="composer" onSubmit={submit}><label className="sr-only" htmlFor="message">Pesan untuk RagaBot</label><textarea ref={textareaRef} id="message" value={draft} onChange={(event) => { setDraft(event.target.value); resizeTextarea(); }} onKeyDown={keyDown} placeholder="Tulis tujuan latihanmu..." rows={1} maxLength={1000} /><button type="submit" disabled={!draft.trim() || isSending} aria-label="Kirim pesan"><SendIcon /></button></form>
              <p className="composer-hint">Enter untuk kirim · Shift + Enter untuk baris baru</p>
              {error && <p className="error" role="alert">{error}</p>}
            </div>
          </section>
        </section>
      )}
    </main>
  );
}

function WelcomeScreen({ error, onChooseLevel }: { error: string | null; onChooseLevel: (level: Level) => Promise<void> }) {
  return <section className="welcome-screen"><div className="welcome-copy"><div className="welcome-brand"><img src={logo} alt="" /><strong>RagaBot</strong></div><p>Teman latihanmu, setiap hari.</p><span>Latihan yang dimulai dari tempatmu sekarang.</span></div><div className="level-picker"><div className="picker-inner"><h1>Pilih level latihan</h1><p>Mulai dengan level yang paling sesuai. Kamu bisa mengubahnya kapan saja.</p><div className="level-options">{levels.map((item) => <button key={item.value} type="button" className="level-card" onClick={() => void onChooseLevel(item.value)}><strong>{item.label}</strong><span>{item.description}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></button>)}</div>{error && <p className="error" role="alert">{error}</p>}<p className="picker-note">Pilih level untuk mulai mengobrol dengan RagaBot.</p></div></div></section>;
}

function EmptyChat({ onSend }: { onSend: (content: string) => Promise<void> }) {
  return <div className="empty-chat"><div className="empty-intro"><h2>Mulai dari mana<br />hari ini?</h2><p>Pilih bagian tubuh yang ingin kamu latih, atau tulis pesanmu sendiri.</p></div><nav className="empty-prompts" aria-label="Pilih jenis latihan">{prompts.map((prompt) => <button key={prompt.message} type="button" onClick={() => void onSend(prompt.message)}><span>{prompt.label}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></button>)}</nav></div>;
}

function ChatMessage({ message }: { message: Message }) {
  const isBot = message.sender === "bot";
  return <div className={`message ${message.sender}`}><span className="message-label">{isBot ? "RagaBot" : "Kamu"}</span><p className="message-text">{message.content}</p>{message.exercises.length > 0 && <ol className="exercise-list">{message.exercises.map((exercise, index) => <ExerciseCard key={`${exercise.exercise_name}-${exercise.prescription}-${index}`} exercise={exercise} index={index} />)}</ol>}</div>;
}

function ExerciseCard({ exercise, index }: { exercise: Exercise; index: number }) {
  return <li className="exercise-card"><span className="exercise-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span><div className="exercise-content"><div className="exercise-title"><h2>{exercise.exercise_name}</h2><span>{exercise.prescription}</span></div><p className="exercise-target">Target: {exercise.target}</p><p className="exercise-instructions">{exercise.instructions}</p></div></li>;
}

function SendIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 3-7.7 18-2.8-7.5L3 10.7 21 3Z" /><path d="m10.5 13.5 4-4" /></svg>;
}
