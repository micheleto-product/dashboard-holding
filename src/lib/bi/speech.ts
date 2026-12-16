/**
 * Entrada por voz do assistente via Web Speech API do navegador.
 * Sem custo e sem IA paga: o reconhecimento roda no navegador quando ele
 * oferece `SpeechRecognition` (ou o prefixo `webkitSpeechRecognition`).
 * Quando não oferece, a tela mostra o fallback e a pessoa continua escrevendo.
 */
export type SpeechRecognitionAlternativeLike = { transcript: string };
export type SpeechRecognitionResultLike = {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
  length: number;
};
export type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
};
export type SpeechRecognitionErrorEventLike = { error: string };

export type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

export type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

type SpeechWindowLike = {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
};

export function getSpeechRecognitionCtor(
  win: SpeechWindowLike | undefined = typeof window === "undefined"
    ? undefined
    : (window as SpeechWindowLike),
): SpeechRecognitionCtor | null {
  if (!win) return null;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export const SPEECH_UNSUPPORTED_MESSAGE =
  "Áudio não suportado neste navegador. Continue escrevendo a pergunta, ou abra o Sinal no Chrome para falar com o assistente.";

export function speechErrorMessage(error: string): string {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "O navegador não liberou o microfone. Autorize o acesso ao microfone para falar com o assistente, ou continue escrevendo.";
    case "no-speech":
      return "Não ouvi nada. Aperte e segure o microfone, fale a pergunta e solte para enviar, ou continue escrevendo.";
    case "audio-capture":
      return "Nenhum microfone foi encontrado. Confira o microfone do aparelho, ou continue escrevendo.";
    case "network":
      return "O reconhecimento de voz falhou por rede. Tente de novo, ou continue escrevendo.";
    case "aborted":
      return "Gravação interrompida. Aperte e segure o microfone para falar de novo, ou continue escrevendo.";
    default:
      return "Não consegui ouvir agora. Tente de novo pelo microfone, ou continue escrevendo.";
  }
}

/** Junta transcrição final e parcial de um evento, sem duplicar trechos. */
export function transcriptFromEvent(event: SpeechRecognitionEventLike): {
  finalText: string;
  interimText: string;
} {
  let finalText = "";
  let interimText = "";
  for (let i = event.resultIndex; i < event.results.length; i++) {
    const result = event.results[i];
    const transcript = result?.[0]?.transcript ?? "";
    if (result?.isFinal) finalText += transcript;
    else interimText += transcript;
  }
  return { finalText: finalText.trim(), interimText: interimText.trim() };
}

/**
 * Transcrição completa de um evento, na ordem falada, juntando trechos
 * finais e parciais. No apertar-e-segurar, ao soltar o dedo o navegador
 * pode encerrar sem marcar o último trecho como final; usar só o final
 * perdia a pergunta e parecia que o áudio travava sem enviar.
 */
export function fullTranscriptFromEvent(event: SpeechRecognitionEventLike): string {
  const parts: string[] = [];
  for (let i = 0; i < event.results.length; i++) {
    const transcript = event.results[i]?.[0]?.transcript?.trim() ?? "";
    if (transcript) parts.push(transcript);
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

/** Junta a transcrição de sessões reiniciadas sem duplicar espaço. */
export function joinTranscripts(base: string, next: string): string {
  return [base.trim(), next.trim()].filter(Boolean).join(" ").trim();
}
