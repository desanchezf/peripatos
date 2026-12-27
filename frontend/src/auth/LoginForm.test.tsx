import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "./AuthContext";
import { RequireAuth } from "./RequireAuth";

vi.mock("../config", () => ({
  config: { authMode: "local", oidcIssuer: "", oidcClientId: "", oidcScope: "openid" },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const payload = btoa(JSON.stringify({ sub: "sub-david", preferred_username: "david", name: "David" }));
const token = `x.${payload}.y`;

function renderApp() {
  render(
    <MemoryRouter>
      <AuthProvider>
        <RequireAuth>
          <p>Dentro</p>
        </RequireAuth>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("login local", () => {
  it("pide usuario y contraseña y entra con el token del backend", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ access_token: token, expires_at: Date.now() / 1000 + 3600 })),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderApp();
    fireEvent.change(screen.getByLabelText("Usuario"), { target: { value: "david" } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "secreta" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByText("Dentro")).toBeInTheDocument();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/auth/login/");
    expect(JSON.parse(localStorage.getItem("hub:local-session") ?? "{}").user.name).toBe("David");
  });

  it("muestra el error si la contraseña no es válida", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: "Usuario o contraseña incorrectos." }), { status: 400 })),
    );
    renderApp();
    fireEvent.change(screen.getByLabelText("Usuario"), { target: { value: "david" } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "mala" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByText("Usuario o contraseña incorrectos.")).toBeInTheDocument();
  });

  it("deja cambiar el tema antes de entrar", () => {
    renderApp();
    const before = document.documentElement.dataset.mode;
    fireEvent.click(screen.getByRole("button", { name: /Cambiar a modo (oscuro|claro)/ }));
    expect(document.documentElement.dataset.mode).not.toBe(before);
  });
});
