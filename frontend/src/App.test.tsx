import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "./App";
import { APP_BASE } from "./app.config";
import { AuthProvider } from "./auth/AuthContext";

vi.mock("./config", () => ({
  config: { authMode: "dev", oidcIssuer: "", oidcClientId: "", oidcScope: "openid" },
}));

afterEach(() => vi.unstubAllGlobals());

describe("App", () => {
  it("en modo dev entra sin login y muestra las secciones de Peripatos", async () => {
    // /api/me/ responde; el resto de la API se queda cargando (el panel enseña «Cargando…»)
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        url.includes("/api/me/")
          ? Promise.resolve(new Response(JSON.stringify({ sub: "dev", is_admin: false, profile: { name: "Ana" } })))
          : new Promise(() => {}),
      ),
    );
    render(
      <MemoryRouter initialEntries={[APP_BASE]}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("link", { name: /Laboratorios/ })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /Trayectorias/ })).toBeInTheDocument();
  });
});
