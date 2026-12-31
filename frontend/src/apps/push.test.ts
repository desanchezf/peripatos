import { describe, expect, it } from "vitest";

import { keyBytes, pushSupport } from "./push";

/* Fichero del design system común (design-system/frontend/apps/push.test.ts): lo copia design-system/sync.py. */

function fakeWindow({ ua, standalone = false, push = true }: { ua: string; standalone?: boolean; push?: boolean }): Window {
  const nav = { userAgent: ua, platform: ua.includes("Mac") ? "MacIntel" : "Linux", maxTouchPoints: 0, serviceWorker: {} };
  return {
    navigator: nav,
    matchMedia: () => ({ matches: standalone }),
    ...(push ? { PushManager: class {}, Notification: class {} } : {}),
  } as unknown as Window;
}

describe("keyBytes", () => {
  it("decodifica base64url sin relleno", () => {
    // «hola» en base64url es aG9sYQ (sin «==»)
    expect(Array.from(keyBytes("aG9sYQ"))).toEqual([104, 111, 108, 97]);
    expect(Array.from(keyBytes("-_8"))).toEqual([251, 255]);
  });
});

describe("pushSupport", () => {
  it("en iPhone pide añadir la app a la pantalla de inicio", () => {
    expect(pushSupport(fakeWindow({ ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" }))).toBe("needs-install");
  });

  it("en iPhone con la app instalada funciona", () => {
    expect(pushSupport(fakeWindow({ ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", standalone: true }))).toBe("ok");
  });

  it("sin PushManager no hay push", () => {
    expect(pushSupport(fakeWindow({ ua: "Mozilla/5.0 (X11; Linux x86_64) Firefox/140", push: false }))).toBe("unsupported");
  });

  it("en un navegador de escritorio funciona", () => {
    expect(pushSupport(fakeWindow({ ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140" }))).toBe("ok");
  });
});
