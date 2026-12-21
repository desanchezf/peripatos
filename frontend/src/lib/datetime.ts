/**
 * Fechas y horas de todo el sistema: DD/MM/AAAA, HH:MM (24h) y semana de
 * lunes a domingo (nunca el formato/semana del navegador). Todo en hora
 * LOCAL: nunca toISOString()/getUTC*, que desplazan el día en Madrid entre
 * las 00:00 y las 02:00 (ver CHANGELOG, "fecha por defecto... día UTC").
 */

export const WEEKDAY_LONG = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
export const WEEKDAY_SHORT = ["L", "M", "X", "J", "V", "S", "D"];
export const MONTH_LONG = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Date (hora local) -> "AAAA-MM-DD". */
export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** "AAAA-MM-DD" de hoy, en hora local. */
export function todayISO(): string {
  return toISODate(new Date());
}

/** 0 = lunes … 6 = domingo (Date.getDay() nativo es 0 = domingo). */
export function weekdayIndex(d: Date): number {
  return (d.getDay() + 6) % 7;
}

/** "AAAA-MM-DD" -> Date a medianoche local, o null si no es una fecha real (p. ej. 31/02). */
export function parseISODate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

/** "AAAA-MM-DD" -> "DD/MM/AAAA"; "" o fecha inválida -> "". */
export function isoToDisplayDate(iso: string): string {
  const date = parseISODate(iso);
  return date ? `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}` : "";
}

/** "DD/MM/AAAA" (puede venir incompleto mientras se escribe) -> "AAAA-MM-DD", o null si está
 * incompleto, mal formado o es una fecha imposible (31/02/2026). */
export function parseDisplayDate(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return toISODate(date);
}

/** "HH:MM" (puede venir incompleto) -> "HH:MM" normalizado, o null si está incompleto o fuera
 * de rango (24:00, 12:60...). */
export function parseTime(text: string): string | null {
  const match = /^(\d{2}):(\d{2})$/.exec(text);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${pad2(hours)}:${pad2(minutes)}`;
}

/** "AAAA-MM-DD" -> "DD/MM/AAAA"; vacío/inválido -> "—". */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const display = isoToDisplayDate(iso.slice(0, 10));
  return display || "—";
}

/** "AAAA-MM-DD" -> "DD/MM" (sin año); vacío/inválido -> "—". */
export function formatDayMonth(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = parseISODate(iso.slice(0, 10));
  return date ? `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}` : "—";
}

/** Fecha+hora ISO (con zona o sin ella) -> "DD/MM/AAAA HH:MM" en hora local; vacío/inválido -> "—". */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** "HH:MM" o "HH:MM:SS" -> "HH:MM"; vacío/inválido -> `fallback` ("—" por defecto). */
export function formatTime(value: string | null | undefined, _options?: Record<string, unknown>, fallback = "—"): string {
  if (!value) return fallback;
  const match = /^(\d{2}):(\d{2})/.exec(value);
  return match ? `${match[1]}:${match[2]}` : fallback;
}
