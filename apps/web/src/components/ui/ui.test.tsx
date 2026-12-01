import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AudioPlayer,
  Avatar,
  Button,
  LevelBadge,
  Modal,
  ProgressBar,
  QuotaBadge,
  TextReveal,
} from "./index";

afterEach(cleanup);

describe("UI primitives", () => {
  it("Button handles click, loading and disabled states", () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Estudar</Button>);

    const btn = screen.getByRole("button", { name: "Estudar" });
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button onClick={onClick} loading>
        Estudar
      </Button>,
    );
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");

    rerender(
      <Button onClick={onClick} disabled>
        Estudar
      </Button>,
    );
    expect(btn).toBeDisabled();
  });

  it("Avatar renders initials fallback and loading state", () => {
    const { rerender } = render(<Avatar name="Ana Silva" storyState="unseen" />);
    expect(screen.getByRole("img", { name: "Ana Silva" })).toHaveTextContent("AS");

    rerender(<Avatar name="Ana Silva" loading />);
    expect(screen.getByRole("img")).toHaveAttribute("aria-busy", "true");
  });

  it("Modal opens, shows error, and closes on Escape", () => {
    const onClose = vi.fn();
    render(
      <Modal
        open
        onClose={onClose}
        title="Confirmar pausa"
        error="Aguarde 15 dias"
      >
        <p>Detalhes</p>
      </Modal>,
    );

    expect(screen.getByRole("dialog", { name: "Confirmar pausa" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Aguarde 15 dias");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ProgressBar renders aria values, loading and error", () => {
    const { rerender } = render(
      <ProgressBar label="Novos cards" value={3} max={5} valueText="3/5" />,
    );
    const bar = screen.getByRole("progressbar", { name: "Novos cards" });
    expect(bar).toHaveAttribute("aria-valuenow", "3");
    expect(bar).toHaveAttribute("aria-valuemax", "5");

    rerender(<ProgressBar label="Novos cards" value={0} max={5} error="Falha" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Falha");
  });

  it("LevelBadge renders CEFR level and language", () => {
    render(<LevelBadge level="A2" language="en-US" />);
    expect(screen.getByLabelText("Nível A2 (en-US)")).toBeInTheDocument();
  });

  it("QuotaBadge renders counts, promo credits, paused and error", () => {
    const { rerender } = render(
      <QuotaBadge remaining={7} limit={10} promoCredits={3} resetLabel="00:00" />,
    );
    expect(screen.getByText("7/10")).toBeInTheDocument();
    expect(screen.getByText("+3 créditos")).toBeInTheDocument();

    rerender(<QuotaBadge remaining={0} limit={10} error="Indisponível" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Indisponível");
  });

  it("TextReveal toggles plain-text content without HTML injection", () => {
    render(
      <TextReveal
        text="<b>Olá</b>"
        exampleText="Exemplo simples"
        showLabel="Ver tradução"
        hideLabel="Esconder"
      />,
    );

    const trigger = screen.getByRole("button", { name: "Ver tradução" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("<b>Olá</b>")).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("<b>Olá</b>")).toBeInTheDocument();
    expect(screen.getByText("Exemplo simples")).toBeInTheDocument();
  });

  it("AudioPlayer disables when src is null and shows error", () => {
    const { rerender } = render(
      <AudioPlayer src={null} label="Card 1" caption="Sem áudio" />,
    );
    expect(screen.getByRole("button")).toBeDisabled();

    rerender(
      <AudioPlayer
        src="https://example.com/audio.mp3"
        label="Card 1"
        error="Erro ao reproduzir"
      />,
    );
    expect(screen.getByRole("button")).not.toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("Erro ao reproduzir");
  });
});
