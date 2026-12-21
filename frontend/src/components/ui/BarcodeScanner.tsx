import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

/** Lee un código de barras con la cámara trasera. En iPhone (Safari y Chrome usan WebKit) no hay
 * `BarcodeDetector`, así que se usa zxing, cargado solo al abrir el lector. La cámara necesita HTTPS
 * (Tailscale) o localhost. */
export function BarcodeScanner({ onDetected, onClose }: { onDetected: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("Este navegador no da acceso a la cámara aquí (hace falta HTTPS). Escribe el código a mano.");
        return;
      }
      try {
        // Solo códigos 1D (EAN, UPC, Code 128): es lo que llevan los envases y así lee más rápido.
        const { BrowserMultiFormatOneDReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatOneDReader();
        if (cancelled || !video.current) return;
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" } } }, video.current,
          (result) => {
            if (!result) return;
            controls.stop();
            navigator.vibrate?.(60);
            onDetected(result.getText());
          },
        );
        stop = () => controls.stop();
        if (cancelled) stop();
      } catch (err) {
        const name = (err as { name?: string })?.name;
        setError(name === "NotAllowedError"
          ? "Sin permiso para usar la cámara: actívalo en los ajustes del navegador."
          : "No se pudo abrir la cámara. Escribe el código a mano.");
      }
    })();
    return () => { cancelled = true; stop?.(); };
  }, [onDetected]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Escanear código de barras" className="fixed inset-0 z-50 flex flex-col"
      style={{ background: "var(--overlay)" }}>
      <div className="flex items-center justify-between p-4" style={{ paddingTop: "max(1rem, env(safe-area-inset-top))", color: "var(--on-overlay)" }}>
        <p className="font-semibold">Apunta al código de barras</p>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="p-2"
          style={{ background: "none", border: "none", color: "var(--on-overlay)", cursor: "pointer" }}>
          <X size={24} aria-hidden />
        </button>
      </div>
      <div className="relative flex-1 flex items-center justify-center overflow-hidden">
        {/* playsInline: sin esto, iOS abre el vídeo a pantalla completa. */}
        <video ref={video} muted playsInline className="w-full h-full object-cover" />
        <div aria-hidden className="absolute rounded-card" style={{ width: "80%", height: "28%", border: "3px solid var(--overlay-frame)",
          boxShadow: "0 0 0 9999px var(--overlay-dim)" }} />
        {error && <p className="absolute bottom-8 left-4 right-4 text-center p-3 rounded-card" style={{ background: "var(--overlay)", color: "var(--on-overlay)" }}>{error}</p>}
      </div>
    </div>
  );
}
