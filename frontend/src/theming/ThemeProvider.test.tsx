import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { APP_ID, APP_THEME } from "../app.config";
import { useAppTheme } from "./ThemeProvider";
import { PALETTES } from "../theme/palettes";

describe("useAppTheme", () => {
  it("aplica la paleta por defecto de la app en <html>", () => {
    renderHook(() => useAppTheme());
    const html = document.documentElement;
    expect(html.dataset.app).toBe(APP_ID);
    expect(html.dataset.palette).toBe(APP_THEME.palette);
  });

  it("cambia de paleta y de modo, y lo recuerda", () => {
    const { result } = renderHook(() => useAppTheme());
    act(() => result.current.setPalette("lava"));
    act(() => result.current.setMode("dark"));
    expect(document.documentElement.dataset.palette).toBe("lava");
    expect(document.documentElement.dataset.mode).toBe("dark");
    const { result: again } = renderHook(() => useAppTheme());
    expect(again.current.theme).toEqual({ palette: "lava", mode: "dark" });
  });

  it("la paleta por defecto existe en el design system", () => {
    expect(PALETTES.map((p) => p.id)).toContain(APP_THEME.palette);
  });
});
