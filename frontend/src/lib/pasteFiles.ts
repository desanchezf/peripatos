/**
 * Pegar ficheros (Ctrl+V / ⌘+V) en cualquier `<input type="file">` de la web: capturas, fotos copiadas o ficheros
 * copiados en el Finder. Un único manejador para toda la app, así que vale para los formularios que existan y los
 * que se añadan.
 *
 * A qué campo va lo pegado, en este orden:
 *  1. el campo de fichero con el foco (tras pulsar «Elegir archivo» o tabular hasta él);
 *  2. el más cercano a donde está el puntero (el de su misma tarjeta o formulario);
 *  3. si en la página solo hay uno visible, ese.
 * Se rellena como si se hubiera elegido con el selector (`input.files` + evento `change`), así que cada formulario
 * hace lo mismo que hace hoy con su `onChange`. Se respeta `accept` y `multiple`. Si el foco está en un campo de
 * texto y lo copiado lleva texto, se pega el texto como siempre.
 */

const SCOPES = ".ah-card, form, section, dialog, [role='dialog'], [data-paste-scope]";
const HINT = "También puedes pegar con Ctrl+V / ⌘+V";
let lastPointerTarget: Element | null = null;

function usable(input: HTMLInputElement): boolean {
  return !input.disabled && input.isConnected;
}

function visible(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

/** El campo de fichero más cercano a `from`: subiendo hasta la primera tarjeta, formulario o sección que tenga uno. */
function nearest(from: Element | null): HTMLInputElement | null {
  for (let el: Element | null = from; el && el !== document.body; el = el.parentElement) {
    if (el instanceof HTMLInputElement && el.type === "file") return usable(el) ? el : null;
    if (el.matches(SCOPES)) {
      const inputs = [...el.querySelectorAll<HTMLInputElement>("input[type=file]")].filter(usable);
      if (inputs.length) return inputs[0];
    }
  }
  return null;
}

function target(): HTMLInputElement | null {
  const active = document.activeElement;
  if (active instanceof HTMLInputElement && active.type === "file" && usable(active)) return active;
  const near = nearest(lastPointerTarget);
  if (near) return near;
  const all = [...document.querySelectorAll<HTMLInputElement>("input[type=file]")]
    .filter((i) => usable(i) && visible(i));
  return all.length === 1 ? all[0] : null;
}

/** Si el fichero cumple el `accept` del campo («image/*», «.pdf», «application/zip»…). */
export function accepts(input: HTMLInputElement, file: File): boolean {
  const rules = (input.accept || "").split(",").map((r) => r.trim().toLowerCase()).filter(Boolean);
  if (!rules.length) return true;
  const type = (file.type || "").toLowerCase();
  const name = file.name.toLowerCase();
  return rules.some((r) => (r.startsWith(".") ? name.endsWith(r) : r.endsWith("/*") ? type.startsWith(r.slice(0, -1)) : type === r));
}

/** Las capturas del portapapeles llegan como «image.png»: se les da un nombre con la hora para distinguirlas. */
function named(file: File, i: number): File {
  if (file.name && file.name !== "image.png") return file;
  const ext = (file.type.split("/")[1] || "png").replace("jpeg", "jpg");
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  return new File([file], `pegado-${stamp}${i ? `-${i + 1}` : ""}.${ext}`, { type: file.type, lastModified: Date.now() });
}

function label(input: HTMLInputElement): string {
  const byFor = input.id ? document.querySelector(`label[for="${CSS.escape(input.id)}"]`) : null;
  const text = (byFor ?? input.closest("label"))?.textContent?.replace(/\s+/g, " ").trim();
  return text ? `«${text.slice(0, 60)}»` : "el campo de fichero";
}

let notice: HTMLDivElement | null = null;
let noticeTimer = 0;

function tell(message: string, ok = true) {
  if (!notice) {
    notice = document.createElement("div");
    notice.setAttribute("role", "status");
    notice.setAttribute("aria-live", "polite");
    notice.className = "ah-paste-notice";
    document.body.appendChild(notice);
  }
  notice.textContent = message;
  notice.dataset.ok = String(ok);
  notice.dataset.open = "true";
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => { if (notice) notice.dataset.open = "false"; }, 2600);
}

function flash(input: HTMLInputElement) {
  const el = visible(input) ? input : (input.parentElement ?? input);
  el.classList.add("ah-paste-flash");
  window.setTimeout(() => el.classList.remove("ah-paste-flash"), 900);
}

function editable(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) return !["file", "checkbox", "radio", "button", "submit", "range", "color"].includes(el.type);
  return (el as HTMLElement).isContentEditable;
}

function onPaste(event: ClipboardEvent) {
  const data = event.clipboardData;
  const files = data ? [...data.files] : [];
  if (!files.length) return;
  // En un editor de texto enriquecido (notas), lo pegado es suyo.
  if ((document.activeElement as HTMLElement | null)?.isContentEditable) return;
  // Pegando en un campo de texto con texto en el portapapeles (p. ej. un nombre copiado): se deja el pegado normal.
  if (editable(document.activeElement) && data?.types.includes("text/plain")) return;
  const input = target();
  if (!input) {
    if (document.querySelector("input[type=file]")) {
      tell("Pasa el puntero por el campo de la foto o del fichero y vuelve a pegar.", false);
    }
    return;
  }
  const valid = files.filter((f) => accepts(input, f));
  if (!valid.length) {
    tell(`Lo pegado no es del tipo que admite ${label(input)}.`, false);
    event.preventDefault();
    return;
  }
  const chosen = (input.multiple ? valid : valid.slice(0, 1)).map(named);
  const transfer = new DataTransfer();
  chosen.forEach((f) => transfer.items.add(f));
  input.files = transfer.files;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  event.preventDefault();
  flash(input);
  const what = chosen.length === 1 ? chosen[0].name : `${chosen.length} ficheros`;
  tell(`Pegado en ${label(input)}: ${what}${valid.length > chosen.length ? " (solo admite uno)" : ""}.`);
}

/** El `title` de cada campo de fichero recuerda que se puede pegar (también en los que aparecen después). */
function hint(root: ParentNode) {
  root.querySelectorAll<HTMLInputElement>("input[type=file]:not([title])").forEach((i) => { i.title = HINT; });
}

let installed = false;

export function installPasteToFileInputs() {
  if (installed || typeof document === "undefined") return;
  installed = true;
  document.addEventListener("paste", onPaste);
  document.addEventListener("pointerover", (e) => { lastPointerTarget = e.target as Element; }, { passive: true });
  document.addEventListener("focusin", (e) => { lastPointerTarget = e.target as Element; });
  hint(document);
  new MutationObserver(() => hint(document)).observe(document.body, { childList: true, subtree: true });
}
