/** Fotos del móvil antes de subirlas: un iPhone hace fotos de 3–8 MB (12–48 MP) y por Tailscale o datos móviles
 * eso tarda; para leer un ticket, una báscula o una tabla nutricional sobra con ~3000 px en el lado largo. */

const MAX_SIDE = 3000; // los tickets largos siguen siendo legibles
const QUALITY = 0.85;
const SMALL_ENOUGH = 1.5 * 1024 * 1024;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("No se pudo leer la imagen")); };
    img.src = url;
  });
}

/** Reduce y pasa a JPEG si la foto es grande; si es pequeña, o no se puede (formato raro), la devuelve tal cual.
 * El navegador ya aplica la orientación EXIF al dibujar, así que la foto no sale girada. */
export async function prepareImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  if (file.size <= SMALL_ENOUGH) return file;
  try {
    const img = await loadImage(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg", lastModified: file.lastModified });
  } catch {
    return file;
  }
}

export const prepareImages = (files: FileList | File[] | null | undefined) => Promise.all(Array.from(files ?? []).map(prepareImage));
