import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import {
  MONTH_LONG,
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
  isoToDisplayDate,
  parseDisplayDate,
  parseTime,
  toISODate,
  todayISO,
  weekdayIndex,
} from "../../lib/datetime";
import { cx } from "./cx";

/*
 * Sustituyen a <input type="date|datetime-local">: el navegador pinta esos
 * según su idioma (MM/DD, semana en domingo...). Aquí siempre DD/MM/AAAA,
 * HH:MM y calendario de lunes a domingo. El valor sigue siendo ISO.
 */

const FIELD_CLASS = "ah-datefield__input rounded-control border px-3 py-2 text-sm";

/** "0510202" → "05/10/202": solo dígitos y las barras en su sitio. */
function maskDate(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function maskTime(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  return digits.length <= 2 ? digits : `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

/** Texto editable que solo publica el valor cuando es válido; si el padre cambia el valor, se resincroniza. */
function useMaskedValue(value: string, toText: (v: string) => string, parse: (t: string) => string | null) {
  const [text, setText] = useState(() => toText(value));
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if ((value || null) !== parse(text)) setText(toText(value));
  }
  return [text, setText] as const;
}

function useValidity(ref: RefObject<HTMLInputElement | null>, invalid: boolean, message: string) {
  useEffect(() => {
    ref.current?.setCustomValidity(invalid ? message : "");
  }, [ref, invalid, message]);
}

export interface DateInputProps {
  id: string;
  /** "AAAA-MM-DD" o "" */
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
  "aria-label"?: string;
}

export function DateInput({ id, value, onChange, required, disabled, className, style, ...aria }: DateInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useMaskedValue(value, isoToDisplayDate, parseDisplayDate);
  const [open, setOpen] = useState(false);
  const invalid = text !== "" && parseDisplayDate(text) === null;
  useValidity(inputRef, invalid, "Fecha no válida: usa DD/MM/AAAA");

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        inputRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function handleText(raw: string) {
    const next = maskDate(raw);
    setText(next);
    onChange(parseDisplayDate(next) ?? "");
  }

  function pick(iso: string) {
    setText(isoToDisplayDate(iso));
    onChange(iso);
    setOpen(false);
    inputRef.current?.focus();
  }

  return (
    <div ref={rootRef} className={cx("ah-datefield", className)} style={style}>
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="DD/MM/AAAA"
        value={text}
        onChange={(e) => handleText(e.target.value)}
        required={required}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        className={cx(FIELD_CLASS, "ah-datefield__input--date")}
        {...aria}
      />
      <button
        type="button"
        className="ah-datefield__toggle"
        onClick={() => setOpen((o) => !o)}
        disabled={disabled}
        aria-label="Abrir calendario"
        aria-expanded={open}
        aria-controls={`${id}-calendar`}
      >
        <CalendarDays size={16} aria-hidden />
      </button>
      {open && <Calendar id={`${id}-calendar`} selected={value} onPick={pick} />}
    </div>
  );
}

function Calendar({ id, selected, onPick }: { id: string; selected: string; onPick: (iso: string) => void }) {
  const [view, setView] = useState(() => {
    const base = selected ? new Date(`${selected}T00:00:00`) : new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const today = todayISO();
  const leading = weekdayIndex(view);
  const daysInMonth = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(view.getFullYear(), view.getMonth(), i + 1)),
  ];
  const shift = (months: number) => setView((v) => new Date(v.getFullYear(), v.getMonth() + months, 1));

  return (
    <div id={id} className="ah-calendar" role="dialog" aria-label="Elegir fecha">
      <div className="ah-calendar__head">
        <button type="button" className="ah-calendar__nav" onClick={() => shift(-1)} aria-label="Mes anterior">
          <ChevronLeft size={16} aria-hidden />
        </button>
        <span className="ah-calendar__title" aria-live="polite">
          {MONTH_LONG[view.getMonth()]} {view.getFullYear()}
        </span>
        <button type="button" className="ah-calendar__nav" onClick={() => shift(1)} aria-label="Mes siguiente">
          <ChevronRight size={16} aria-hidden />
        </button>
      </div>
      <div className="ah-calendar__grid" role="grid">
        {WEEKDAY_SHORT.map((d, i) => (
          <abbr key={d} title={WEEKDAY_LONG[i]} className="ah-calendar__weekday">
            {d}
          </abbr>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={`blank-${i}`} />;
          const iso = toISODate(d);
          return (
            <button
              key={iso}
              type="button"
              className={cx(
                "ah-calendar__day",
                iso === selected && "ah-calendar__day--selected",
                iso === today && "ah-calendar__day--today",
              )}
              aria-pressed={iso === selected}
              aria-label={`${WEEKDAY_LONG[weekdayIndex(d)]} ${isoToDisplayDate(iso)}`}
              onClick={() => onPick(iso)}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface TimeInputProps {
  id: string;
  /** "HH:MM" o "" */
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
  "aria-label"?: string;
}

export function TimeInput({ id, value, onChange, required, disabled, className, style, ...aria }: TimeInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useMaskedValue(value, (v) => v, parseTime);
  const invalid = text !== "" && parseTime(text) === null;
  useValidity(inputRef, invalid, "Hora no válida: usa HH:MM");

  return (
    <input
      ref={inputRef}
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="HH:MM"
      value={text}
      onChange={(e) => {
        const next = maskTime(e.target.value);
        setText(next);
        onChange(parseTime(next) ?? "");
      }}
      required={required}
      disabled={disabled}
      aria-invalid={invalid || undefined}
      className={cx(FIELD_CLASS, "ah-datefield__input--time", className)}
      style={style}
      {...aria}
    />
  );
}

export interface DateTimeInputProps {
  id: string;
  /** "AAAA-MM-DDTHH:MM" (hora local, como datetime-local) o "" */
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

export function DateTimeInput({ id, value, onChange, required, disabled, className }: DateTimeInputProps) {
  const [datePart, timePart] = value ? value.split("T") : ["", ""];
  const [date, setDate] = useState(datePart);
  const [time, setTime] = useState(timePart?.slice(0, 5) ?? "");
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    const combined = date && time ? `${date}T${time}` : "";
    if (value !== combined) {
      setDate(datePart);
      setTime(timePart?.slice(0, 5) ?? "");
    }
  }

  function emit(nextDate: string, nextTime: string) {
    setDate(nextDate);
    setTime(nextTime);
    onChange(nextDate && nextTime ? `${nextDate}T${nextTime}` : "");
  }

  return (
    <div className={cx("ah-datetimefield", className)}>
      <DateInput id={id} value={date} onChange={(d) => emit(d, time)} required={required || time !== ""} disabled={disabled} />
      <TimeInput
        id={`${id}-time`}
        value={time}
        onChange={(t) => emit(date, t)}
        required={required || date !== ""}
        disabled={disabled}
        aria-label="Hora"
      />
    </div>
  );
}
