import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

const SAVED = [
  { id: 3, title: "Gastos de luz", updated_at: new Date().toISOString(), messages: 2 },
  { id: 4, title: "Viaje a Roma", updated_at: "2026-01-02T10:00:00Z", messages: 2 },
];

let calls: { url: string; method: string; body: unknown }[] = [];
let saved: typeof SAVED = [];

function respond(url: string, init?: RequestInit) {
  const body = init?.body && !(init.body instanceof FormData) ? JSON.parse(String(init.body)) : undefined;
  const method = init?.method ?? "GET";
  calls.push({ url, method, body });
  let data: unknown = { suggestions: ["¿Qué tengo?"] };
  if (url.startsWith("/api/assistant/conversations/")) {
    if (method === "POST") data = { id: 7, title: "¿Qué tengo?", messages: body.messages, confirms: body.confirms };
    else if (method === "DELETE") return Promise.resolve(new Response(null, { status: 204 }));
    else if (url === "/api/assistant/conversations/3/")
      data = { id: 3, title: "Gastos de luz", confirms: {}, messages: [{ role: "user", content: "¿Cuánto pagué de luz?" }, { role: "assistant", content: "84 € en noviembre" }] };
    else if (method === "GET") data = saved;
    else data = { id: 7, ...body };
  }
  if (url === "/api/assistant/models/") data = MODELS;
  if (url.startsWith("/api/assistant/usage/")) data = USAGE;
  if (init?.method === "POST" && url === "/api/assistant/") data = REPLY;
  if (url === "/api/assistant/confirm/") data = { deleted: 1 };
  if (url === "/api/assistant/attachments/") {
    const file = (init!.body as FormData).get("file") as File;
    data = { name: file.name, kind: "pdf", text: "Total 42,50 €", truncated: false };
  }
  return Promise.resolve(new Response(JSON.stringify(data)));
}

beforeEach(() => {
  calls = [];
  saved = [];
  sessionStorage.clear();
  vi.stubGlobal("fetch", vi.fn(respond));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AssistantPage", () => {
  it("envía la conversación, enseña los pasos y confirma el borrado aparte", async () => {
    render(<AssistantPage />);
    fireEvent.change(await screen.findByLabelText("Modelo"), { target: { value: "rapido:1b" } });
    fireEvent.click(await screen.findByRole("button", { name: "¿Qué tengo?" }));

    expect(await screen.findByText(REPLY.answer)).toBeInTheDocument();
    expect(calls.find((c) => c.url === "/api/assistant/" && c.method === "POST")?.body).toEqual({
      messages: [{ role: "user", content: "¿Qué tengo?" }],
      model: "rapido:1b",
    });
    expect(screen.getByText("Crear nota")).toBeInTheDocument();
    expect(screen.getByText("1 consulta")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("No se ha guardado: Editar nota");

    // La conversación se guarda tras la respuesta (pasos incluidos)
    await waitFor(() => expect(calls.some((c) => c.url === "/api/assistant/conversations/" && c.method === "POST")).toBe(true));
    const created = calls.find((c) => c.url === "/api/assistant/conversations/" && c.method === "POST")!.body as { messages: { content: string }[] };
    expect(created.messages.map((m) => m.content)).toEqual(["¿Qué tengo?", REPLY.answer]);

    fireEvent.click(screen.getByRole("button", { name: "Confirmar borrado" }));
    expect(await screen.findByText("Borrado")).toBeInTheDocument();
    expect(calls).toContainEqual({ url: "/api/assistant/confirm/", method: "POST", body: { token: "tok" } });
    // y el borrado confirmado queda guardado en la conversación
    await waitFor(() =>
      expect(calls.find((c) => c.method === "PATCH")).toMatchObject({ url: "/api/assistant/conversations/7/", method: "PATCH", body: { confirms: { tok: "done" } } }),
    );
  });

  it("la pestaña «Conversaciones» las lista por fecha, abre una en el chat y la borra", async () => {
    saved = SAVED;
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<AssistantPage />);
    fireEvent.click(screen.getByRole("tab", { name: "Conversaciones" }));
    expect(await screen.findByText("Hoy")).toBeInTheDocument();
    expect(screen.getByText("Anteriores")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Gastos de luz/ }));
    expect(await screen.findByText("84 € en noviembre")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Chat" })).toHaveAttribute("aria-selected", "true");

    fireEvent.click(screen.getByRole("tab", { name: "Conversaciones" }));
    expect(await screen.findByRole("button", { name: /^Gastos de luz/ })).toHaveAttribute("aria-current", "true");
    fireEvent.click(screen.getByRole("button", { name: "Borrar «Gastos de luz»" }));
    await waitFor(() => expect(calls).toContainEqual({ url: "/api/assistant/conversations/3/", method: "DELETE", body: undefined }));
    fireEvent.click(screen.getByRole("tab", { name: "Chat" }));
    expect(await screen.findByText("¿En qué te ayudo?")).toBeInTheDocument();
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

  it("adjunta un fichero: su texto va en el contexto del mensaje y se ve el nombre", async () => {
    const { container } = render(<AssistantPage />);
    const picker = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(picker, { target: { files: [new File(["%PDF"], "factura.pdf", { type: "application/pdf" })] } });
    const send = screen.getByRole("button", { name: "Enviar" });
    await waitFor(() => expect(send).not.toBeDisabled());
    fireEvent.click(send);
    await screen.findByText(REPLY.answer);
    const chat = calls.find((c) => c.method === "POST" && c.url === "/api/assistant/")!;
    const sent = (chat.body as { messages: { content: string; context?: string; attachments?: { name: string }[] }[] }).messages;
    expect(sent[0]).toEqual({ role: "user", content: "", context: "[Adjunto «factura.pdf»]\nTotal 42,50 €", attachments: [{ name: "factura.pdf", kind: "pdf" }] });
    expect(screen.getByText("factura.pdf")).toBeInTheDocument();
  });
});
