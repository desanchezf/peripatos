import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type FormEvent, type KeyboardEvent } from "react";
import { Check, CircleAlert, FileText, ImageIcon, LoaderCircle, MessageSquarePlus, Paperclip, Pencil, Search, Send, Sparkles, Trash2, X } from "lucide-react";

import { apiDelete, apiErrorMessage, apiGet, apiPatch, apiPost } from "../api/client";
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
 * (GET /api/assistant/usage/).
 *
 * Conversaciones: cada una se guarda en el servidor tras cada respuesta (/api/assistant/conversations/, del usuario)
 * y se retoma desde la pestaña «Conversaciones». La abierta se recuerda en la pestaña del navegador (sessionStorage).
 *
 * Adjuntos (clip, pegar o arrastrar): cada fichero se sube a POST /api/assistant/attachments/ (common/attachments.py),
 * que devuelve su texto (PDF, Word, texto; las imágenes las describe el modelo de visión). Ese texto va en el campo
 * `context` del mensaje; el fichero no se guarda. Las imágenes se reducen aquí antes de subirlas. */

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

interface AttachmentRef {
  name: string;
  kind: string;
}

interface Message {
  role: "user" | "assistant";
  content: string;
  /** Texto de los adjuntos del mensaje (va al modelo detrás del mensaje). */
  context?: string;
  attachments?: AttachmentRef[];
  steps?: Step[];
  notSaved?: NotSaved[];
  /** Fallo de la petición (p. ej. sin modelo): se muestra, pero no vuelve al modelo en el historial. */
  failed?: boolean;
}

/** token → "busy" | "done" | mensaje de error. */
type Confirms = Record<string, string>;

interface Chat {
  /** Conversación guardada en el servidor; null hasta la primera respuesta. */
  id: number | null;
  messages: Message[];
  confirms: Confirms;
}

interface Summary {
  id: number;
  title: string;
  updated_at: string;
  messages: number;
}

interface Saved {
  id: number;
  title: string;
  messages: Message[];
  confirms: Confirms;
}

/** Fichero adjunto al mensaje que se está escribiendo. */
interface Pending {
  id: number;
  name: string;
  kind: string;
  state: "loading" | "ready" | "error";
  text?: string;
  truncated?: boolean;
  error?: string;
}

interface Extracted {
  name: string;
  kind: string;
  text: string;
  truncated: boolean;
}

const MAX_FILES = 5;
const MAX_IMAGE_SIDE = 1600;
const ACCEPT = "image/*,.pdf,.docx,.txt,.md,.csv,.tsv,.json,.xml,.html,.log,.yaml,.yml";

/** Las fotos del móvil pesan varios MB: se reducen a JPEG de 1600 px como mucho (el modelo de visión no necesita más). */
async function shrinkImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.type === "image/gif" || typeof createImageBitmap !== "function") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1_500_000) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob ?? file;
  } catch {
    return file;
  }
}

/** Cabecera y texto de cada adjunto, en el orden en que se añadieron. */
function contextOf(files: Pending[]): string {
  return files
    .map((f) => `[Adjunto «${f.name}»${f.truncated ? " (recortado)" : ""}]\n${f.text}`)
    .join("\n\n");
}

function AttachmentChip({ name, kind, state, error, onRemove }: {
  name: string;
  kind: string;
  state?: Pending["state"];
  error?: string;
  onRemove?: () => void;
}) {
  const Icon = state === "loading" ? LoaderCircle : kind === "image" ? ImageIcon : FileText;
  return (
    <span className={`ah-assistant__chip${state === "error" ? " is-error" : ""}`} title={error ?? name}>
      <Icon size={14} aria-hidden className={state === "loading" ? "ah-assistant__spin" : undefined} />
      <span className="ah-assistant__chip-name">{name}</span>
      {state === "loading" && <span className="ah-assistant__chip-note">{kind === "image" ? "Mirando…" : "Leyendo…"}</span>}
      {state === "error" && <span className="ah-assistant__chip-note">{error}</span>}
      {onRemove && (
        <button type="button" className="ah-assistant__chip-remove" aria-label={`Quitar ${name}`} title="Quitar" onClick={onRemove}>
          <X size={12} aria-hidden />
        </button>
      )}
    </span>
  );
}

const STORE = `ah-assistant:${APP_ID}`;
const EMPTY: Chat = { id: null, messages: [], confirms: {} };

function load(): Chat {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) ?? "");
    if (Array.isArray(saved?.messages)) {
      return { id: typeof saved.id === "number" ? saved.id : null, messages: saved.messages, confirms: saved.confirms ?? {} };
    }
  } catch {
    /* nada guardado */
  }
  return EMPTY;
}

const DAY = 86_400_000;

/** Hoy, Ayer, Últimos 7 días, Últimos 30 días y Anteriores, en ese orden y sin grupos vacíos. */
function groupByDate(rows: Summary[], now = new Date()): [string, Summary[]][] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const label = (iso: string) => {
    const t = new Date(iso).getTime();
    if (t >= today) return "Hoy";
    if (t >= today - DAY) return "Ayer";
    if (t >= today - 7 * DAY) return "Últimos 7 días";
    if (t >= today - 30 * DAY) return "Últimos 30 días";
    return "Anteriores";
  };
  const groups = new Map<string, Summary[]>();
  for (const row of rows) {
    const key = label(row.updated_at);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups];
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

/** Hora si es de hoy; si no, el día (y el año si no es el actual). */
function when(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString("es-ES", { day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
}

/** Pestaña «Conversaciones»: las guardadas, para buscar, abrir (vuelve al chat), renombrar y borrar. */
function ConversationList({ rows, current, query, onQuery, onOpen, onRename, onDelete, onNew, disabled }: {
  rows: Summary[] | null;
  current: number | null;
  query: string;
  onQuery: (q: string) => void;
  onOpen: (id: number) => void;
  onRename: (id: number, title: string) => void;
  onDelete: (row: Summary) => void;
  onNew: () => void;
  disabled: boolean;
}) {
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState("");

  function finish(row: Summary, save: boolean) {
    setEditing(null);
    if (save && draft.trim() && draft.trim() !== row.title) onRename(row.id, draft.trim());
  }

  return (
    <nav className="ah-assistant__history" aria-label="Conversaciones">
      <div className="ah-assistant__history-bar">
        <label className="ah-assistant__history-search">
          <Search size={16} aria-hidden />
          <input type="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Buscar en las conversaciones" aria-label="Buscar conversaciones" />
        </label>
        <Button variant="soft" icon={<MessageSquarePlus size={16} aria-hidden />} onClick={onNew} disabled={disabled}>
          Nueva conversación
        </Button>
      </div>
      {rows === null ? (
        <p className="ah-assistant__history-empty">Cargando…</p>
      ) : rows.length === 0 ? (
        <p className="ah-assistant__history-empty">{query ? "Ninguna coincide." : "Aún no hay conversaciones guardadas."}</p>
      ) : (
        groupByDate(rows).map(([label, group]) => (
          <section key={label} className="ah-assistant__history-group">
            <h3 className="ah-assistant__history-label">{label}</h3>
            <ul>
              {group.map((row) => (
                <li key={row.id} className={`ah-assistant__history-item${row.id === current ? " is-current" : ""}`}>
                  {editing === row.id ? (
                    <input
                      className="ah-assistant__history-rename"
                      value={draft}
                      autoFocus
                      aria-label="Nuevo título"
                      onChange={(e) => setDraft(e.target.value)}
                      onBlur={() => finish(row, true)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") finish(row, true);
                        if (e.key === "Escape") finish(row, false);
                      }}
                    />
                  ) : (
                    <>
                      <button
                        type="button"
                        className="ah-assistant__history-open"
                        onClick={() => onOpen(row.id)}
                        aria-current={row.id === current ? "true" : undefined}
                        disabled={disabled}
                      >
                        <span className="ah-assistant__history-title">{row.title || "Sin título"}</span>
                        <span className="ah-assistant__history-meta">
                          {when(row.updated_at)} · {row.messages === 1 ? "1 mensaje" : `${row.messages} mensajes`}
                        </span>
                      </button>
                      <span className="ah-assistant__history-actions">
                        <button type="button" className="ah-assistant__history-icon" aria-label={`Renombrar «${row.title}»`} title="Renombrar"
                          onClick={() => { setDraft(row.title); setEditing(row.id); }}>
                          <Pencil size={14} aria-hidden />
                        </button>
                        <button type="button" className="ah-assistant__history-icon" aria-label={`Borrar «${row.title}»`} title="Borrar"
                          onClick={() => onDelete(row)} disabled={disabled}>
                          <Trash2 size={14} aria-hidden />
                        </button>
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </nav>
  );
}

/** Página «Asistente»: se monta en una ruta de la app (p. ej. `asistente`) y su sección en la barra lateral. */
export function AssistantPage({ title = "Asistente", subtitle }: { title?: string; subtitle?: string }) {
  const [chat, setChat] = useState<Chat>(load);
  const { messages, confirms } = chat;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [tab, setTab] = useState<"chat" | "history" | "usage">("chat");
  const [models, setModels] = useState<ModelOption[]>([]);
  const [model, setModel] = useState("");
  const [rows, setRows] = useState<Summary[] | null>(null);
  const [query, setQuery] = useState("");
  const [files, setFiles] = useState<Pending[]>([]);
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const nextFile = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  // La conversación al día para lo que termina después de un render (guardar tras la respuesta o la confirmación)
  const current = useRef(chat);
  current.current = chat;

  // La caja crece con el texto (hasta el máximo del CSS) y vuelve a una línea al enviar
  useEffect(() => {
    const box = input.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight}px`;
  }, [text]);

  useEffect(() => {
    sessionStorage.setItem(STORE, JSON.stringify(chat));
    end.current?.scrollIntoView?.({ block: "end" });
  }, [chat]);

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

  const refresh = useCallback((q: string) => {
    apiGet<Summary[]>(`/api/assistant/conversations/${q ? `?q=${encodeURIComponent(q)}` : ""}`)
      .then(setRows)
      .catch(() => setRows([]));
  }, []);

  // La búsqueda espera a que se deje de escribir
  useEffect(() => {
    const timer = setTimeout(() => refresh(query.trim()), query ? 250 : 0);
    return () => clearTimeout(timer);
  }, [query, refresh]);

  /** Guarda la conversación en el servidor (la crea la primera vez). Si falla, sigue en la pestaña. */
  async function persist(next: Chat) {
    try {
      const body = { messages: next.messages, confirms: next.confirms };
      if (next.id === null) {
        const saved = await apiPost<Saved>("/api/assistant/conversations/", body);
        // Solo si sigue abierta la misma (no se ha empezado otra mientras se guardaba)
        setChat((c) => (c.id === null && c.messages[0] === next.messages[0] ? { ...c, id: saved.id } : c));
      } else {
        await apiPatch(`/api/assistant/conversations/${next.id}/`, body);
      }
      refresh(query.trim());
    } catch {
      /* sin guardar: la conversación sigue abierta en la pestaña */
    }
  }

  /** Sube cada fichero y guarda su texto; los que fallan se quedan con el error hasta que se quitan. */
  function addFiles(list: FileList | File[]) {
    const room = MAX_FILES - files.length;
    const picked = Array.from(list).slice(0, Math.max(room, 0));
    for (const file of picked) {
      const id = ++nextFile.current;
      const kind = file.type.startsWith("image/") ? "image" : "file";
      const name = file.name || `imagen-${id}.png`;
      setFiles((f) => [...f, { id, name, kind, state: "loading" }]);
      const update = (patch: Partial<Pending>) => setFiles((f) => f.map((p) => (p.id === id ? { ...p, ...patch } : p)));
      void (async () => {
        try {
          const form = new FormData();
          form.append("file", await shrinkImage(file), name);
          const r = await apiPost<Extracted>("/api/assistant/attachments/", form);
          update({ state: "ready", kind: r.kind, text: r.text, truncated: r.truncated });
        } catch (err) {
          update({ state: "error", error: apiErrorMessage(err) });
        }
      })();
    }
  }

  function onPaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const pasted = Array.from(e.clipboardData.files);
    if (pasted.length) {
      e.preventDefault();
      addFiles(pasted);
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  }

  const reading = files.some((f) => f.state === "loading");
  const ready = files.filter((f) => f.state === "ready");

  async function send(content: string) {
    content = content.trim();
    if ((!content && ready.length === 0) || busy || reading) return;
    const user: Message = { role: "user", content };
    if (ready.length) {
      user.context = contextOf(ready);
      user.attachments = ready.map(({ name, kind }) => ({ name, kind }));
    }
    const history = [...messages, user];
    setChat((c) => ({ ...c, messages: history }));
    setText("");
    setFiles([]);
    setBusy(true);
    let answer: Message;
    try {
      const reply = await apiPost<Reply>("/api/assistant/", {
        messages: history
          .filter((m) => !m.failed)
          .map(({ role, content, context, attachments }) => ({ role, content, ...(context ? { context, attachments } : {}) })),
        ...(models.length > 1 && model ? { model } : {}),
      });
      answer = { role: "assistant", content: reply.answer, steps: reply.steps, notSaved: reply.not_saved };
    } catch (err) {
      answer = { role: "assistant", content: apiErrorMessage(err), failed: true };
    } finally {
      setBusy(false);
    }
    const next = { ...current.current, messages: [...history, answer] };
    setChat(next);
    void persist(next);
  }

  async function confirm(token: string) {
    const mark = (value: string) => {
      const next = { ...current.current, confirms: { ...current.current.confirms, [token]: value } };
      setChat(next);
      return next;
    };
    mark("busy");
    try {
      await apiPost("/api/assistant/confirm/", { token });
      void persist(mark("done"));
    } catch (err) {
      mark(apiErrorMessage(err));
    }
  }

  async function open(id: number) {
    setTab("chat");
    if (id === chat.id) return;
    try {
      const saved = await apiGet<Saved>(`/api/assistant/conversations/${id}/`);
      setChat({ id: saved.id, messages: saved.messages, confirms: saved.confirms ?? {} });
      setText("");
    } catch {
      refresh(query.trim());
    }
  }

  function startNew() {
    setTab("chat");
    setChat(EMPTY);
    setText("");
    setFiles([]);
    input.current?.focus();
  }

  async function rename(id: number, value: string) {
    setRows((r) => r && r.map((row) => (row.id === id ? { ...row, title: value } : row)));
    try {
      await apiPatch(`/api/assistant/conversations/${id}/`, { title: value });
    } finally {
      refresh(query.trim());
    }
  }

  async function remove(row: Summary) {
    if (!window.confirm(`¿Borrar la conversación «${row.title || "Sin título"}»?`)) return;
    try {
      await apiDelete(`/api/assistant/conversations/${row.id}/`);
      if (row.id === chat.id) setChat(EMPTY);
    } finally {
      refresh(query.trim());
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
            {tab === "chat" && messages.length > 0 && (
              <Button variant="ghost" icon={<MessageSquarePlus size={16} aria-hidden />} onClick={startNew} disabled={busy}>
                Nueva conversación
              </Button>
            )}
            {tab === "chat" && models.length > 1 && (
              <select className="ah-input ah-assistant__model" value={model} onChange={(e) => setModel(e.target.value)} aria-label="Modelo" disabled={busy}>
                {models.map((m) => (
                  <option key={m.name} value={m.name}>
                    {m.label}
                  </option>
                ))}
              </select>
            )}
            <div className="ah-assistant__tabs" role="tablist" aria-label="Vista">
              <Button role="tab" aria-selected={tab === "chat"} variant={tab === "chat" ? "soft" : "ghost"} onClick={() => setTab("chat")}>
                Chat
              </Button>
              <Button role="tab" aria-selected={tab === "history"} variant={tab === "history" ? "soft" : "ghost"} onClick={() => setTab("history")}>
                Conversaciones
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
      ) : tab === "history" ? (
          <ConversationList
            rows={rows}
            current={chat.id}
            query={query}
            onQuery={setQuery}
            onOpen={(id) => void open(id)}
            onRename={(id, value) => void rename(id, value)}
            onDelete={(row) => void remove(row)}
            onNew={startNew}
            disabled={busy}
          />
      ) : (
          <div className="ah-assistant__chat">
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
                  {m.attachments && m.attachments.length > 0 && (
                    <div className="ah-assistant__chips">
                      {m.attachments.map((a, j) => (
                        <AttachmentChip key={j} name={a.name} kind={a.kind} />
                      ))}
                    </div>
                  )}
                  {m.content && <div className="ah-assistant__text">{m.content}</div>}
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
              <div
                className={`ah-assistant__composer${dragging ? " is-dragging" : ""}`}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes("Files")) {
                    e.preventDefault();
                    setDragging(true);
                  }
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
              >
                {files.length > 0 && (
                  <div className="ah-assistant__chips ah-assistant__chips--pending">
                    {files.map((f) => (
                      <AttachmentChip
                        key={f.id}
                        name={f.name}
                        kind={f.kind}
                        state={f.state}
                        error={f.error}
                        onRemove={() => setFiles((list) => list.filter((p) => p.id !== f.id))}
                      />
                    ))}
                  </div>
                )}
                <input
                  ref={picker}
                  type="file"
                  multiple
                  accept={ACCEPT}
                  hidden
                  onChange={(e) => {
                    if (e.target.files) addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  className="ah-assistant__attach"
                  aria-label="Adjuntar ficheros"
                  title="Adjuntar imágenes o documentos (PDF, Word, texto)"
                  onClick={() => picker.current?.click()}
                  disabled={busy || files.length >= MAX_FILES}
                >
                  <Paperclip size={16} aria-hidden />
                </button>
                <textarea
                  ref={input}
                  className="ah-assistant__input"
                  rows={1}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={onKeyDown}
                  onPaste={onPaste}
                  placeholder="Escribe tu pregunta…"
                  aria-label="Mensaje para el asistente"
                  disabled={busy}
                />
                <button type="submit" className="ah-assistant__send" aria-label="Enviar" title="Enviar" disabled={busy || reading || (!text.trim() && ready.length === 0)}>
                  <Send size={16} aria-hidden />
                </button>
              </div>
              <p className="ah-assistant__hint">Intro envía · Mayús+Intro salta de línea · Adjunta imágenes, PDF o Word con el clip, pegando o arrastrando</p>
            </form>
          </div>
      )}
    </div>
  );
}
