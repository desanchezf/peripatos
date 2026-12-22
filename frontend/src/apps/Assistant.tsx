import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Check, CircleAlert, Eraser, Search, Send, Sparkles, Trash2 } from "lucide-react";

import { apiErrorMessage, apiGet, apiPost } from "../api/client";
import { APP_ID } from "../app.config";
import { Button, PageHeader } from "../components";
import "./Assistant.css";
import { UsageStats, type Usage } from "./UsageStats";

/* Fichero del design system común (design-system/frontend/apps/Assistant.tsx): lo copia design-system/sync.py.
 *
 * Chat con el asistente de la app (POST /api/assistant/, common/assistant.py): el modelo consulta y guarda datos con
 * las herramientas de la app, con la misma validación y permisos que la API. Los borrados no los hace el modelo:
 * quedan pendientes y se ejecutan aquí, con «Confirmar borrado» (POST /api/assistant/confirm/).
 *
 * Modelos, prompts y registro de uso: app `assistant` del backend (admin → Asistente). Si hay más de un modelo de
 * chat activo se puede elegir (GET /api/assistant/models/); la pestaña «Uso» enseña el uso del modelo del usuario
 * (GET /api/assistant/usage/). */

interface Step {
  tool: string;
  arguments: Record<string, unknown>;
  result: string;
  is_error: boolean;
  write: boolean;
  confirm?: { token: string; label: string };
}

interface NotSaved {
  tool: string;
  error: string;
}

interface Reply {
  answer: string;
  steps: Step[];
  not_saved: NotSaved[];
}

interface Message {
  role: "user" | "assistant";
  content: string;
  steps?: Step[];
  notSaved?: NotSaved[];
  /** Fallo de la petición (p. ej. sin modelo): se muestra, pero no vuelve al modelo en el historial. */
  failed?: boolean;
}

/** token → "busy" | "done" | mensaje de error. */
type Confirms = Record<string, string>;

const STORE = `ah-assistant:${APP_ID}`;

function load(): { messages: Message[]; confirms: Confirms } {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) ?? "");
    if (Array.isArray(saved?.messages)) return { messages: saved.messages, confirms: saved.confirms ?? {} };
  } catch {
    /* nada guardado */
  }
  return { messages: [], confirms: {} };
}

/** crear_proyecto → «Crear proyecto». */
const toolLabel = (name: string) => {
  const text = name.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

function Steps({ steps, confirms, onConfirm }: { steps: Step[]; confirms: Confirms; onConfirm: (token: string) => void }) {
  const reads = steps.filter((s) => !s.write && !s.is_error);
  const shown = steps.filter((s) => s.write || s.is_error);
  return (
    <>
      {shown.length > 0 && (
        <ul className="ah-assistant__steps">
          {shown.map((s, i) => (
            <li key={i} className={s.is_error ? "ah-assistant__step--error" : s.confirm ? "" : "ah-assistant__step--ok"}>
              {s.is_error ? <CircleAlert size={14} aria-hidden /> : s.confirm ? <Trash2 size={14} aria-hidden /> : <Check size={14} aria-hidden />}
              <span>
                {toolLabel(s.tool)}
                {s.is_error && <span className="ah-assistant__detail"> — {s.result}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {reads.length > 0 && (
        <details className="ah-assistant__reads">
          <summary>
            <Search size={12} aria-hidden /> {reads.length === 1 ? "1 consulta" : `${reads.length} consultas`}
          </summary>
          <ul>
            {reads.map((s, i) => (
              <li key={i}>{toolLabel(s.tool)}</li>
            ))}
          </ul>
        </details>
      )}
      {steps
        .filter((s) => s.confirm)
        .map((s) => {
          const { token, label } = s.confirm!;
          const state = confirms[token];
          return (
            <div key={token} className="ah-assistant__confirm">
              <span>{label}</span>
              {state === "done" ? (
                <span className="ah-assistant__step--ok">
                  <Check size={14} aria-hidden /> Borrado
                </span>
              ) : (
                <Button variant="accent" icon={<Trash2 size={14} aria-hidden />} disabled={state === "busy"} onClick={() => onConfirm(token)}>
                  Confirmar borrado
                </Button>
              )}
              {state && state !== "busy" && state !== "done" && <span className="ah-assistant__step--error">{state}</span>}
            </div>
          );
        })}
    </>
  );
}


interface ModelOption {
  name: string;
  label: string;
  is_default: boolean;
}

const loadUsage = (days: number) => apiGet<Usage>(`/api/assistant/usage/?days=${days}`);

/** Uso del modelo del usuario (componente común UsageStats). */
export function AssistantUsage() {
  return <UsageStats load={loadUsage} />;
}

/** Página «Asistente»: se monta en una ruta de la app (p. ej. `asistente`) y su sección en la barra lateral. */
export function AssistantPage({ title = "Asistente", subtitle }: { title?: string; subtitle?: string }) {
  const [{ messages, confirms }, setState] = useState(load);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [tab, setTab] = useState<"chat" | "usage">("chat");
  const [models, setModels] = useState<ModelOption[]>([]);
  const [model, setModel] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  // La caja crece con el texto (hasta el máximo del CSS) y vuelve a una línea al enviar
  useEffect(() => {
    const box = input.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight}px`;
  }, [text]);

  useEffect(() => {
    sessionStorage.setItem(STORE, JSON.stringify({ messages, confirms }));
    end.current?.scrollIntoView?.({ block: "end" });
  }, [messages, confirms]);

  useEffect(() => {
    apiGet<{ suggestions: string[] }>("/api/assistant/")
      .then((r) => setSuggestions(r.suggestions))
      .catch(() => setSuggestions([]));
    apiGet<{ models: ModelOption[]; default: string }>("/api/assistant/models/")
      .then((r) => {
        setModels(r.models);
        setModel(r.default);
      })
      .catch(() => setModels([]));
  }, []);

  const setMessages = (fn: (m: Message[]) => Message[]) => setState((s) => ({ ...s, messages: fn(s.messages) }));
  const setConfirm = (token: string, value: string) => setState((s) => ({ ...s, confirms: { ...s.confirms, [token]: value } }));

  async function send(content: string) {
    content = content.trim();
    if (!content || busy) return;
    const history = [...messages, { role: "user" as const, content }];
    setMessages(() => history);
    setText("");
    setBusy(true);
    try {
      const reply = await apiPost<Reply>("/api/assistant/", {
        messages: history.filter((m) => !m.failed).map(({ role, content }) => ({ role, content })),
        ...(models.length > 1 && model ? { model } : {}),
      });
      setMessages((m) => [...m, { role: "assistant", content: reply.answer, steps: reply.steps, notSaved: reply.not_saved }]);
    } catch (err) {
      setMessages((m) => [...m, { role: "assistant", content: apiErrorMessage(err), failed: true }]);
    } finally {
      setBusy(false);
    }
  }

  async function confirm(token: string) {
    setConfirm(token, "busy");
    try {
      await apiPost("/api/assistant/confirm/", { token });
      setConfirm(token, "done");
    } catch (err) {
      setConfirm(token, apiErrorMessage(err));
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(text);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(text);
    }
  }

  return (
    <div className="ah-assistant">
      <PageHeader
        title={title}
        actions={
          <div className="ah-assistant__actions">
            {tab === "chat" && models.length > 1 && (
              <select className="ah-input ah-assistant__model" value={model} onChange={(e) => setModel(e.target.value)} aria-label="Modelo" disabled={busy}>
                {models.map((m) => (
                  <option key={m.name} value={m.name}>
                    {m.label}
                  </option>
                ))}
              </select>
            )}
            {tab === "chat" && messages.length > 0 && (
              <Button variant="ghost" icon={<Eraser size={16} aria-hidden />} onClick={() => setState({ messages: [], confirms: {} })} disabled={busy}>
                Nueva conversación
              </Button>
            )}
            <div className="ah-assistant__tabs" role="tablist" aria-label="Vista">
              <Button role="tab" aria-selected={tab === "chat"} variant={tab === "chat" ? "soft" : "ghost"} onClick={() => setTab("chat")}>
                Chat
              </Button>
              <Button role="tab" aria-selected={tab === "usage"} variant={tab === "usage" ? "soft" : "ghost"} onClick={() => setTab("usage")}>
                Uso
              </Button>
            </div>
          </div>
        }
      />

      {tab === "usage" ? (
        <AssistantUsage />
      ) : (
        <>
      <div className="ah-assistant__log" aria-live="polite">
        {messages.length === 0 && (
          <div className="ah-assistant__empty">
            <span className="ah-assistant__empty-icon" aria-hidden>
              <Sparkles size={22} />
            </span>
            <h2 className="ah-assistant__empty-title">¿En qué te ayudo?</h2>
            <p className="ah-assistant__empty-text">
              {subtitle ?? "Pregunta por tus datos o pide que guarde o cambie algo. Los borrados los confirmas tú."}
            </p>
            {suggestions.length > 0 && (
              <div className="ah-assistant__suggestions">
                {suggestions.map((s) => (
                  <button key={s} type="button" className="ah-assistant__suggestion" onClick={() => void send(s)} disabled={busy}>
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={`ah-assistant__msg ah-assistant__msg--${m.role}${m.failed ? " ah-assistant__msg--failed" : ""}`}
          >
            <div className="ah-assistant__text">{m.content}</div>
            {m.steps && m.steps.length > 0 && <Steps steps={m.steps} confirms={confirms} onConfirm={confirm} />}
            {m.notSaved && m.notSaved.length > 0 && (
              <div className="ah-assistant__warn" role="alert">
                <CircleAlert size={14} aria-hidden /> No se ha guardado: {m.notSaved.map((n) => toolLabel(n.tool)).join(", ")}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="ah-assistant__msg ah-assistant__msg--assistant ah-assistant__thinking">Pensando…</div>}
        <div ref={end} />
      </div>

      <form className="ah-assistant__form" onSubmit={onSubmit}>
        <div className="ah-assistant__composer">
          <textarea
            ref={input}
            className="ah-assistant__input"
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Escribe tu pregunta…"
            aria-label="Mensaje para el asistente"
            disabled={busy}
          />
          <button type="submit" className="ah-assistant__send" aria-label="Enviar" title="Enviar" disabled={busy || !text.trim()}>
            <Send size={16} aria-hidden />
          </button>
        </div>
        <p className="ah-assistant__hint">Intro envía · Mayús+Intro salta de línea</p>
      </form>
        </>
      )}
    </div>
  );
}
