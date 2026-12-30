import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InstallAppButton } from "@/components/bi/install-app";

const originalMatchMedia = window.matchMedia;

afterEach(() => {
  cleanup();
  window.matchMedia = originalMatchMedia;
});

describe("Botão Baixar app do Sinal", () => {
  it("sem convite do navegador, abre instrução curta de Android e iPhone", async () => {
    render(<InstallAppButton />);
    const button = screen.getByRole("button", { name: "Baixar app do Sinal" });
    expect(button).toHaveTextContent("Baixar app");
    expect(button).toHaveAttribute("data-install-state", "instructions");

    fireEvent.click(button);

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Baixar o Sinal")).toBeInTheDocument();
    expect(screen.getByText(/Adicionar à Tela de Início/)).toBeInTheDocument();
    expect(screen.getByText(/Instalar app/)).toBeInTheDocument();
  });

  it("com convite do navegador, um toque instala e vira Instalado", async () => {
    render(<InstallAppButton />);
    const prompt = vi.fn(async () => {});
    const event = new Event("beforeinstallprompt") as Event & {
      prompt: typeof prompt;
      userChoice: Promise<{ outcome: string; platform: string }>;
    };
    event.prompt = prompt;
    event.userChoice = Promise.resolve({ outcome: "accepted", platform: "web" });

    act(() => {
      window.dispatchEvent(event);
    });

    const button = screen.getByRole("button", { name: "Baixar app do Sinal" });
    expect(button).toHaveAttribute("data-install-state", "prompt");
    fireEvent.click(button);

    await waitFor(() => expect(prompt).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByRole("button", { name: "Sinal já instalado neste aparelho" }),
    ).toHaveTextContent("App instalado");
  });

  it("já aberto como app instalado, não pede para baixar de novo", async () => {
    window.matchMedia = ((query: string) => ({
      matches: query.includes("standalone"),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;

    render(<InstallAppButton />);

    const button = await screen.findByRole("button", {
      name: "Sinal já instalado neste aparelho",
    });
    expect(button).toHaveTextContent("App instalado");
    expect(button).toHaveAttribute("data-install-state", "installed");
  });
});
