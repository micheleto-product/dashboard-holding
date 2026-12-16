import { describe, expect, it } from "vitest";
import { BRANDS, HOLDING_NAME } from "@/lib/bi/brands";
import { CHANNELS } from "@/lib/bi/growth-taxonomy";
import { parseUniversalCsv } from "@/lib/bi/growth-data";
import {
  fullTranscriptFromEvent,
  getSpeechRecognitionCtor,
  joinTranscripts,
  speechErrorMessage,
  SPEECH_UNSUPPORTED_MESSAGE,
  transcriptFromEvent,
  type SpeechRecognitionCtor,
} from "@/lib/bi/speech";

describe("empresas da Micheleto Company", () => {
  it("usa os nomes selecionados, sem Empresa A/B/C", () => {
    expect(HOLDING_NAME).toBe("Micheleto Company");
    expect(BRANDS.map((b) => b.name)).toEqual([
      "Sinal",
      "Micheleto Growth",
      "Consullex",
      "Abrigo",
      "Binah",
      "Nexo",
    ]);
    expect(BRANDS.map((b) => b.id)).toEqual([
      "sinal",
      "micheleto-growth",
      "consullex",
      "abrigo",
      "binah",
      "nexo",
    ]);
  });

  it("aceita CSV antigo com Empresa A como Sinal, sem exibir o nome antigo", () => {
    const csv = [
      "data,empresa,canal,subcanal,natureza,campanha,métrica,valor",
      "2026-12-15,Empresa A,paga,s6,pago,Meta Ads,leads,10",
    ].join("\n");
    const { dataset, errors } = parseUniversalCsv(csv, CHANNELS);
    expect(errors).toEqual([]);
    expect(dataset?.facts[0]?.brandId).toBe("sinal");
  });
});

describe("entrada por voz do assistente", () => {
  it("detecta SpeechRecognition e o prefixo webkit, com fallback claro", () => {
    const ctor = class {} as unknown as SpeechRecognitionCtor;
    expect(getSpeechRecognitionCtor({ SpeechRecognition: ctor })).toBe(ctor);
    expect(getSpeechRecognitionCtor({ webkitSpeechRecognition: ctor })).toBe(ctor);
    expect(getSpeechRecognitionCtor({})).toBeNull();
    expect(getSpeechRecognitionCtor(undefined)).toBeNull();
    expect(SPEECH_UNSUPPORTED_MESSAGE).toContain("não suportado");
    expect(speechErrorMessage("not-allowed")).toContain("microfone");
    expect(speechErrorMessage("no-speech")).toContain("Não ouvi");
  });

  it("separa transcrição final da parcial", () => {
    const event = {
      resultIndex: 0,
      results: [
        { isFinal: false, length: 1, 0: { transcript: "qual o ROAS" } },
        { isFinal: true, length: 1, 0: { transcript: " do Sinal?" } },
      ],
    };
    expect(transcriptFromEvent(event)).toEqual({
      finalText: "do Sinal?",
      interimText: "qual o ROAS",
    });
  });

  it("ao soltar, envia também o trecho parcial ainda não final", () => {
    const event = {
      resultIndex: 1,
      results: [
        { isFinal: true, length: 1, 0: { transcript: "qual o ROAS" } },
        { isFinal: false, length: 1, 0: { transcript: " do Sinal" } },
      ],
    };
    expect(fullTranscriptFromEvent(event)).toBe("qual o ROAS do Sinal");
    expect(joinTranscripts("qual o ROAS", "do Sinal")).toBe("qual o ROAS do Sinal");
    expect(joinTranscripts("", "  do Sinal  ")).toBe("do Sinal");
  });
});
