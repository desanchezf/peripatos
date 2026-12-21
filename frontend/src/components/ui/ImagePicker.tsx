import { useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { cx } from "./cx";

export interface ImagePickerProps {
  /** Fotos elegidas (controlado): cada nueva selección se añade a estas, no las sustituye. */
  files: File[];
  onChange: (files: File[]) => void;
  /** Máximo de fotos; al llegar, el botón de añadir desaparece. */
  max?: number;
  /** Se aplica a cada foto nueva antes de añadirla (p. ej. reducirla antes de subirla). */
  prepare?: (file: File) => Promise<File>;
  id?: string;
  accept?: string;
  disabled?: boolean;
  addLabel?: string;
  className?: string;
}

const key = (f: File) => `${f.name}:${f.size}:${f.lastModified}`;

/** Selector de varias imágenes: miniaturas con una cruz para descartar cada una y un botón para añadir más. */
export function ImagePicker({
  files,
  onChange,
  max = 4,
  prepare,
  id,
  accept = "image/*",
  disabled = false,
  addLabel = "Añadir fotos",
  className,
}: ImagePickerProps) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);

  async function add(list: FileList | null) {
    const picked = Array.from(list ?? []);
    if (input.current) input.current.value = ""; // permite volver a elegir la misma foto tras descartarla
    if (picked.length === 0) return;
    setBusy(true);
    try {
      const ready = prepare ? await Promise.all(picked.map(prepare)) : picked;
      const seen = new Set(files.map(key));
      const fresh: File[] = [];
      for (const f of ready) {
        if (seen.has(key(f))) continue; // la misma foto elegida dos veces
        seen.add(key(f));
        fresh.push(f);
      }
      onChange([...files, ...fresh].slice(0, max));
    } finally {
      setBusy(false);
    }
  }

  const full = files.length >= max;
  return (
    <div className={cx("ah-image-picker", className)}>
      {files.map((f, i) => (
        <figure key={key(f)} className="ah-image-picker__item">
          <img src={urls[i]} alt={f.name} />
          <button
            type="button"
            className="ah-image-picker__remove"
            aria-label={`Descartar ${f.name}`}
            title="Descartar"
            disabled={disabled}
            onClick={() => onChange(files.filter((_, j) => j !== i))}
          >
            <X size={14} aria-hidden />
          </button>
        </figure>
      ))}
      {!full && (
        <button
          type="button"
          className="ah-image-picker__add"
          disabled={disabled || busy}
          onClick={() => input.current?.click()}
        >
          <ImagePlus size={18} aria-hidden />
          <span>{busy ? "Preparando…" : addLabel}</span>
        </button>
      )}
      <span className="ah-image-picker__count" aria-live="polite">
        {files.length}/{max}
      </span>
      <input
        ref={input}
        id={id}
        type="file"
        accept={accept}
        multiple={max > 1}
        hidden
        onChange={(e) => add(e.target.files)}
      />
    </div>
  );
}
