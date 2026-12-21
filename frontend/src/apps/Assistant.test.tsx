import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AssistantPage } from "./Assistant";

/* Fichero del design system común (design-system/frontend/apps/Assistant.test.tsx): lo copia design-system/sync.py. */

const REPLY = {
  answer: "Lo he guardado. El borrado tienes que confirmarlo.",
  steps: [
    { tool: "listar_nota", arguments: {}, result: "[]", is_error: false, write: false },
    { tool: "crear_nota", arguments: { title: "x" }, result: "{}", is_error: false, write: true },
    { tool: "editar_nota", arguments: { id: 9 }, result: "Error: no existe", is_error: true, write: true },
    {
      tool: "borrar_nota",
      arguments: { id: 1 },
      result: "Pendiente",
      is_error: false,
      write: true,
      confirm: { token: "tok", label: "Borrar «Vieja» (las notas)" },
    },
  ],
  not_saved: [{ tool: "editar_nota", error: "Error: no existe" }],
};

const MODELS = {
  models: [
    { name: "qwen2.5:7b", label: "Qwen 7B", is_default: true },
    { name: "rapido:1b", label: "Rápido", is_default: false },
  ],
  default: "qwen2.5:7b",
};

const USAGE = {
  days: 30,
  totals: { requests: 3, failed: 1, prompt_tokens: 1200, completion_tokens: 80, avg_latency_ms: 2500, avg_tokens_per_second: 21.5 },
  by_day: [{ day: "2026-12-18", requests: 3, failed: 1, tokens: 80 }],
  by_model: [{ model: "qwen2.5:7b", requests: 3, failed: 1, prompt_tokens: 1200, completion_tokens: 80, avg_latency_ms: 2500 }],
  by_source: [{ source: "asistente", requests: 3 }],
  recent: [
    { id: 1, created_at: "2026-12-18T10:00:00Z", source: "asistente", model: "qwen2.5:7b", status: "failed", error: "x", latency_ms: 900, prompt_tokens: null, completion_tokens: null },
  ],
};

let calls: { url: string; body: unknown }[] = [];

function respond(url: string, init?: RequestInit) {
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  calls.push({ url, body });
  let data: unknown = { suggestions: ["¿Qué tengo?"] };
  if (url === "/api/assistant/models/") data = MODELS;
  if (url.startsWith("/api/assistant/usage/")) data = USAGE;
  if (init?.method === "POST" && url === "/api/assistant/") data = REPLY;
  if (url === "/api/assistant/confirm/") data = { deleted: 1 };
  return Promise.resolve(new Response(JSON.stringify(data)));
}

beforeEach(() => {
  calls = [];
  sessionStorage.clear();
  vi.stubGlobal("fetch", vi.fn(respond));
});
afterEach(() => vi.unstubAllGlobals());

describe("AssistantPage", () => {
  it("envía la conversación, enseña los pasos y confirma el borrado aparte", async () => {
    render(<AssistantPage />);
    fireEvent.change(await screen.findByLabelText("Modelo"), { target: { value: "rapido:1b" } });
    fireEvent.click(await screen.findByRole("button", { name: "¿Qué tengo?" }));

    expect(await screen.findByText(REPLY.answer)).toBeInTheDocument();
    expect(calls.find((c) => c.url === "/api/assistant/" && c.body)?.body).toEqual({
      messages: [{ role: "user", content: "¿Qué tengo?" }],
      model: "rapido:1b",
    });
    expect(screen.getByText("Crear nota")).toBeInTheDocument();
    expect(screen.getByText("1 consulta")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("No se ha guardado: Editar nota");

    fireEvent.click(screen.getByRole("button", { name: "Confirmar borrado" }));
    expect(await screen.findByText("Borrado")).toBeInTheDocument();
    expect(calls.at(-1)).toEqual({ url: "/api/assistant/confirm/", body: { token: "tok" } });
  });

  it("si el modelo no está, lo dice y no lo devuelve al historial", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) =>
        init?.method === "POST"
          ? Promise.resolve(new Response(JSON.stringify({ detail: "El modelo de IA no está disponible" }), { status: 503 }))
          : respond(url, init),
      ),
    );
    render(<AssistantPage />);
    const box = screen.getByLabelText("Mensaje para el asistente");
    fireEvent.change(box, { target: { value: "Hola" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(await screen.findByText("El modelo de IA no está disponible")).toBeInTheDocument();
  });

  it("la pestaña «Uso» enseña los totales, por modelo y las últimas peticiones", async () => {
    render(<AssistantPage />);
    fireEvent.click(screen.getByRole("tab", { name: "Uso" }));
    expect(await screen.findByLabelText("Peticiones")).toHaveTextContent("3");
    expect(screen.getByLabelText("Latencia media")).toHaveTextContent("2,5 s");
    expect(screen.getByText("Origen: asistente (3)")).toBeInTheDocument();
    expect(screen.getByText("Fallida")).toBeInTheDocument();
    expect(calls.some((c) => c.url === "/api/assistant/usage/?days=30")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "7 días" }));
    await screen.findByLabelText("Peticiones");
    expect(calls.some((c) => c.url === "/api/assistant/usage/?days=7")).toBe(true);
  });
});
