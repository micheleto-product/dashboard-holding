import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Lightbulb, Mic, Sparkles, Square } from "lucide-react";
import { useAppState } from "@/components/bi/app-state";
import { useGrowth } from "@/components/bi/growth-state";
import { useAuth } from "@/components/bi/auth-state";
import { canUseAssistant } from "@/lib/bi/auth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { answer, type AssistantReply } from "@/lib/bi/assistant";
import { periodLabel } from "@/lib/bi/period";
import { HOLDING_NAME } from "@/lib/bi/brands";
import {
  fullTranscriptFromEvent,
  getSpeechRecognitionCtor,
  joinTranscripts,
  speechErrorMessage,
  SPEECH_UNSUPPORTED_MESSAGE,
  type SpeechRecognitionLike,
} from "@/lib/bi/speech";
import { cn } from "@/lib/utils";
import { learnFromFeedback, readLearning, saveLearning } from "@/lib/bi/forecast";

export const Route = createFileRoute("/assistente")({
  head: () => ({
    meta: [
      { title: "Assistente IA Executivo · Micheleto Company" },
      {
        name: "description",
        content:
          "Converse com os dados da Micheleto Company: receita, ROAS, CAC, metas e leads de cada empresa.",
      },
      { property: "og:title", content: "Assistente IA Executivo" },
      {
        property: "og:description",
        content: "Chat analítico para sócios e C-levels da Micheleto Company.",
      },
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
  "Preveja os próximos 30 dias com probabilidade e cenários",
  "Qual é a melhor ação agora para crescer?",
  "Explique os dados com data storytelling para C-Level",
];

function AssistantPage() {
  const { period } = useAppState();
  const { dataset } = useGrowth();
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceSupported, setVoiceSupported] = useState<boolean | null>(null);
  const [learning, setLearning] = useState(readLearning);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const holdingRef = useRef(false);
  const releasePendingRef = useRef(false);
  const transcriptRef = useRef("");
  const baseTranscriptRef = useRef("");
  const voiceErrorRef = useRef<string | null>(null);
  const finishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVoiceSupported(getSpeechRecognitionCtor() !== null);
    return () => {
      if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
      recognitionRef.current?.abort();
    };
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
      setMessages((m) => [
        ...m,
        { id: Date.now() + 1, role: "assistant", reply: answer(q, period, dataset) },
      ]);
      setThinking(false);
    }, 650);
  };

  // Apertar e segurar para falar; soltar envia a transcrição na hora.
  const finishVoice = () => {
    if (finishTimerRef.current) {
      clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
    holdingRef.current = false;
    releasePendingRef.current = false;
    recognitionRef.current = null;
    setListening(false);
    const text = transcriptRef.current.trim();
    transcriptRef.current = "";
    baseTranscriptRef.current = "";
    if (text) {
      setVoiceError(null);
      send(text);
    } else if (voiceErrorRef.current) {
      setVoiceError(voiceErrorRef.current);
    } else {
      setVoiceError(speechErrorMessage("no-speech"));
    }
    voiceErrorRef.current = null;
  };

  const startRecognition = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceSupported(false);
      setVoiceError(SPEECH_UNSUPPORTED_MESSAGE);
      holdingRef.current = false;
      setListening(false);
      return;
    }
    const recognition = new Ctor();
    recognition.lang = "pt-BR";
    recognition.interimResults = true;
    recognition.continuous = true;
    recognition.onstart = () => {
      // Soltou enquanto o navegador pedia permissão: encerra e envia.
      if (releasePendingRef.current) {
        try {
          recognition.stop();
        } catch {
          finishVoice();
        }
      }
    };
    recognition.onresult = (event) => {
      const text = joinTranscripts(baseTranscriptRef.current, fullTranscriptFromEvent(event));
      transcriptRef.current = text;
      if (text) setInput(text);
    };
    recognition.onerror = (event) => {
      // Erro depois de já ter transcrição não bloqueia o envio ao soltar.
      if (!transcriptRef.current.trim()) {
        voiceErrorRef.current = speechErrorMessage(event.error);
      }
    };
    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return;
      if (releasePendingRef.current || !holdingRef.current) {
        finishVoice();
        return;
      }
      // O Chrome pode encerrar sozinho após silêncio mesmo com continuous.
      // Se o dedo continua apertado, reinicia preservando o já transcrito.
      baseTranscriptRef.current = transcriptRef.current;
      recognitionRef.current = null;
      setTimeout(() => {
        if (holdingRef.current && !releasePendingRef.current) startRecognition();
      }, 150);
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      if (releasePendingRef.current || !holdingRef.current) finishVoice();
      else {
        voiceErrorRef.current = speechErrorMessage("aborted");
        finishVoice();
      }
    }
  };

  const pressVoice = () => {
    if (thinking || holdingRef.current) return;
    holdingRef.current = true;
    releasePendingRef.current = false;
    transcriptRef.current = "";
    baseTranscriptRef.current = "";
    voiceErrorRef.current = null;
    setVoiceError(null);
    setListening(true);
    startRecognition();
  };

  const releaseVoice = () => {
    if (!holdingRef.current || releasePendingRef.current) return;
    releasePendingRef.current = true;
    const recognition = recognitionRef.current;
    if (!recognition) {
      finishVoice();
      return;
    }
    try {
      recognition.stop();
    } catch {
      finishVoice();
      return;
    }
    // Rede de segurança: se o navegador não disparar onend, envia mesmo
    // assim com o que já foi transcrito, sem deixar a UI travada.
    finishTimerRef.current = setTimeout(() => {
      try {
        recognition.abort();
      } catch {
        /* já encerrado */
      }
      if (releasePendingRef.current) finishVoice();
    }, 1500);
  };

  const empty = messages.length === 0;
  // Produção só vê números do canal: assistente barrado também por URL direta.
  if (!canUseAssistant(user)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 md:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">Assistente IA Executivo</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Sua conta é de produção: só vê os números do canal liberado, sem assistente, relatórios
          ou exportação. Fale com o administrador da holding se precisar de outro acesso.
        </p>
      </div>
    );
  }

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
              Pergunte sobre receita, investimento, ROAS, CAC, metas e leads de todas as empresas da{" "}
              {HOLDING_NAME} — {periodLabel(period).toLowerCase()}.
            </p>
            <div className="mt-8 flex max-w-xl flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="rounded-full border bg-card px-3.5 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {messages.map((m) => (
              <div
                key={m.id}
                className={cn("animate-fade-up flex gap-3", m.role === "user" && "justify-end")}
              >
                {m.role === "assistant" && (
                  <span className="bg-brand-gradient mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md text-primary-foreground">
                    <Sparkles className="size-3.5" />
                  </span>
                )}
                {m.role === "user" ? (
                  <p className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm break-words text-primary-foreground sm:max-w-[80%]">
                    {m.text}
                  </p>
                ) : (
                  m.reply && (
                    <ReplyView
                      reply={m.reply}
                      onFeedback={(accepted) => {
                        const next = learnFromFeedback(learning, accepted);
                        setLearning(next);
                        saveLearning(next);
                      }}
                    />
                  )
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
                    <span
                      key={i}
                      className="size-1.5 animate-pulse rounded-full bg-muted-foreground"
                      style={{ animationDelay: `${i * 150}ms` }}
                    />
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
            aria-label="Pergunta para o Assistente IA Executivo"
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
            className="touch-none select-none"
            style={{ WebkitTouchCallout: "none" }}
            disabled={thinking}
            aria-label="Aperte e segure para falar; solte para enviar"
            aria-pressed={listening}
            title="Aperte e segure para falar; solte para enviar"
            onPointerDown={(e) => {
              if (e.pointerType === "mouse" && e.button !== 0) return;
              e.preventDefault();
              e.currentTarget.setPointerCapture?.(e.pointerId);
              pressVoice();
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              releaseVoice();
            }}
            onPointerCancel={() => releaseVoice()}
            onLostPointerCapture={() => releaseVoice()}
            onContextMenu={(e) => e.preventDefault()}
            onClick={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if ((e.key === " " || e.key === "Enter") && !e.repeat) {
                e.preventDefault();
                pressVoice();
              }
            }}
            onKeyUp={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                releaseVoice();
              }
            }}
          >
            {listening ? <Square /> : <Mic />}
          </Button>
          <Button
            type="submit"
            size="icon"
            disabled={!input.trim() || thinking}
            aria-label="Enviar"
          >
            <ArrowUp />
          </Button>
        </div>
        {listening && (
          <p className="mt-2 text-center text-[11px] font-medium text-primary" role="status">
            Ouvindo… fale a pergunta sobre os dados da {HOLDING_NAME} e solte para enviar.
          </p>
        )}
        {voiceError && (
          <p className="mt-2 text-center text-[11px] text-destructive" role="alert">
            {voiceError}
          </p>
        )}
        {!voiceError && voiceSupported === false && (
          <p className="mt-2 text-center text-[11px] text-muted-foreground" role="status">
            {SPEECH_UNSUPPORTED_MESSAGE}
          </p>
        )}
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          Escreva ou aperte e segure o microfone para falar; solte para enviar. Aprende com seu
          feedback neste aparelho, sem enviar dado para fora. Respostas calculadas a partir dos
          dados exibidos no painel, com demonstração e importação identificadas.
        </p>
      </form>
    </div>
  );
}

function ReplyView({
  reply,
  onFeedback,
}: {
  reply: AssistantReply;
  onFeedback?: (accepted: boolean) => void;
}) {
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
      {onFeedback && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onFeedback(true)}
            className="rounded-full border px-3 py-1 text-xs"
          >
            Recomendação útil
          </button>
          <button
            type="button"
            onClick={() => onFeedback(false)}
            className="rounded-full border px-3 py-1 text-xs"
          >
            Não fez sentido
          </button>
        </div>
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
