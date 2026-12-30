import { afterEach, describe, expect, it, vi } from "vitest";

import { registerServiceWorker, syncThemeColor } from "./pwa";

function themeMeta(content = "#1c1d20"): HTMLMetaElement {
  const meta = document.createElement("meta");
  meta.name = "theme-color";
  meta.content = content;
  document.head.appendChild(meta);
  return meta;
}

afterEach(() => {
  document.head.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  document.body.style.background = "";
});

describe("syncThemeColor", () => {
  it("copia el fondo del body a theme-color", () => {
    const meta = themeMeta();
    document.body.style.background = "rgb(250, 250, 249)";
    syncThemeColor();
    expect(meta.content).toBe("rgb(250, 250, 249)");
  });

  it("deja el color del HTML si el body no tiene fondo", () => {
    const meta = themeMeta();
    syncThemeColor();
    expect(meta.content).toBe("#1c1d20");
  });
});

describe("registerServiceWorker", () => {
  it("no registra fuera de producción (vite dev y tests)", () => {
    const register = vi.fn(() => Promise.resolve());
    const nav = { serviceWorker: { register } } as unknown as Navigator;
    expect(registerServiceWorker(nav, true)).toBe(false);
    window.dispatchEvent(new Event("load"));
    expect(register).not.toHaveBeenCalled();
  });
});
