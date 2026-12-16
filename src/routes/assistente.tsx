import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Lightbulb, Mic, Sparkles, Square } from "lucide-react";
import { useAppState } from "@/components/bi/app-state";
import { useGrowth } from "@/components/bi/growth-state";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { answer, type AssistantReply } from "@/lib/bi/assistant";
import { periodLabel } from "@/lib/bi/period";
import { HOLDING_NAME } from "@/lib/bi/brands";
import {
  getSpeechRecognitionCtor,
  speechErrorMessage,
  SPEECH_UNSUPPORTED_MESSAGE,
  transcriptFromEvent,
  type SpeechRecognitionLike,
} from "@/lib/bi/speech";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/assistente")({
  head: () => ({
    meta: [
      { title: "Assistente IA Executivo · Micheleto Company" },
      { name: "description", content: "Converse com os dados da Micheleto Company: receita, ROAS, CAC, metas e leads de cada empresa." },
      { property: "og:title", content: "Assistente IA Executivo" },
      { property: "og:description", content: "Chat analítico para sócios e C-levels da Micheleto Company." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AssistantPage,
});

type Message = { id: number; role: "user" | "assistant"; text?: string; reply?: AssistantReply };

const SUGGESTIONS = [
  "Qual empresa tem o melhor ROAS?",
  "Quais marcas estão abaixo da meta?",
  "Compare o CAC entre as empresas",
  "Como está a geração de leads por empresa e canal?",
  "Qual o investimento por empresa e canal?",
  "Como está a meta de receita?",
  "Qual é a cobertura dos 9 pilares?",
  "A receita está conferida no CRM?",
];

function AssistantPage() {
  const { period } = useAppState();
  const { dataset } = useGrowth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceSupported, setVoiceSupported] = useState<boolean | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVoiceSupported(getSpeechRecognitionCtor() !== null);
    return () => recognitionRef.current?.abort();
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, thinking]);

  const send = (text: string) => {
    const q = text.trim();
    if (!q || thinking) return;
    setMessages((m) => [...m, { id: Date.now(), role: "user", text: q }]);
    setInput("");
    setThinking(true);
    setTimeout(() => {
      setMessages((m) => [...m, { id: Date.now() + 1, role: "assistant", reply: answer(q, period, dataset) }]);
      setThinking(false);
    }, 650);
  };

  const toggleVoice = () => {
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceSupported(false);
      setVoiceError(SPEECH_UNSUPPORTED_MESSAGE);
      return;
    }
    const recognition = new Ctor();
    recognition.lang = "pt-BR";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const { finalText, interimText } = transcriptFromEvent(event);
      if (interimText) setInput(interimText);
      if (finalText) {
        setInput(finalText);
        setVoiceError(null);
        send(finalText);
      }
    };
    recognition.onerror = (event) => {
      setListening(false);
      setVoiceError(speechErrorMessage(event.error));
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setVoiceError(null);
    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
      setVoiceError(speechErrorMessage("aborted"));
    }
  };

  const empty = messages.length === 0;

  return (
    <div className="mx-auto flex h-[calc(100svh-3.5rem)] max-w-3xl flex-col px-4 md:px-6">
      <div className="flex-1 overflow-y-auto py-6">
        {empty ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <span className="bg-brand-gradient mb-5 flex size-12 items-center justify-center rounded-xl text-primary-foreground shadow-lg">
              <Sparkles className="size-5" />
            </span>
            <h1 className="text-2xl font-semibold tracking-tight">Assistente IA Executivo</h1>
            <p className="mt-2 max-w-md text-sm text-muted-foreground">
              Pergunte sobre receita, investimento, ROAS, CAC, metas e leads de todas as empresas da {HOLDING_NAME} — {periodLabel(period).toLowerCase()}.
            </p>
            <div className="mt-8 flex max-w-xl flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} className="rounded-full border bg-card px-3.5 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {messages.map((m) => (
              <div key={m.id} className={cn("animate-fade-up flex gap-3", m.role === "user" && "justify-end")}>
                {m.role === "assistant" && (
                  <span className="bg-brand-gradient mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md text-primary-foreground">
                    <Sparkles className="size-3.5" />
                  </span>
                )}
                {m.role === "user" ? (
                  <p className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm break-words text-primary-foreground sm:max-w-[80%]">{m.text}</p>
                ) : (
                  m.reply && <ReplyView reply={m.reply} />
                )}
              </div>
            ))}
            {thinking && (
              <div className="flex items-center gap-3">
                <span className="bg-brand-gradient flex size-7 items-center justify-center rounded-md text-primary-foreground">
                  <Sparkles className="size-3.5" />
                </span>
                <span className="flex gap-1">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="size-1.5 animate-pulse rounded-full bg-muted-foreground" style={{ animationDelay: `${i * 150}ms` }} />
                  ))}
                </span>
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}
      </div>

      <form
        className="sticky bottom-0 pb-4"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <div className="surface flex items-end gap-2 p-2 focus-within:ring-1 focus-within:ring-ring">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            placeholder="Pergunte algo sobre os resultados da Micheleto Company…"
            className="max-h-40 min-h-9 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0"
          />
          <Button
            type="button"
            size="icon"
            variant={listening ? "destructive" : "outline"}
            onClick={toggleVoice}
            disabled={thinking}
            aria-label={listening ? "Parar de ouvir" : "Falar com o assistente"}
            aria-pressed={listening}
            title={listening ? "Parar de ouvir" : "Falar com o assistente"}
          >
            {listening ? <Square /> : <Mic />}
          </Button>
          <Button type="submit" size="icon" disabled={!input.trim() || thinking} aria-label="Enviar">
            <ArrowUp />
          </Button>
        </div>
        {listening && <p className="mt-2 text-center text-[11px] font-medium text-primary" role="status">Ouvindo… fale a pergunta sobre os dados da {HOLDING_NAME}.</p>}
        {voiceError && <p className="mt-2 text-center text-[11px] text-destructive" role="alert">{voiceError}</p>}
        {!voiceError && voiceSupported === false && (
          <p className="mt-2 text-center text-[11px] text-muted-foreground" role="status">{SPEECH_UNSUPPORTED_MESSAGE}</p>
        )}
        <p className="mt-2 text-center text-[11px] text-muted-foreground">Escreva ou fale pelo microfone. Respostas calculadas a partir dos dados exibidos no painel, com demonstração e importação identificadas.</p>
      </form>
    </div>
  );
}

function ReplyView({ reply }: { reply: AssistantReply }) {
  return (
    <div className="min-w-0 flex-1 space-y-3 text-sm leading-relaxed break-words">
      <p>{reply.text}</p>
      {reply.bullets && (
        <ul className="surface divide-y overflow-hidden">
          {reply.bullets.map((b) => (
            <li key={b} className="num px-4 py-2 text-[13px] text-muted-foreground">
              {b}
            </li>
          ))}
        </ul>
      )}
      {reply.recommendation && (
        <p className="flex gap-2 rounded-lg bg-accent px-3.5 py-2.5 text-[13px] text-accent-foreground">
          <Lightbulb className="mt-0.5 size-4 shrink-0" />
          {reply.recommendation}
        </p>
      )}
    </div>
  );
}
