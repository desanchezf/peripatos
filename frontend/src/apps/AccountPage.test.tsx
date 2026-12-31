import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AccountPage } from "./AccountPage";

/* Fichero del design system común (design-system/frontend/apps/AccountPage.test.tsx): lo copia design-system/sync.py. */

const RESPONSES: Record<string, unknown> = {
  "/api/push/": {
    enabled: false,
    public_key: "",
    settings: { mode: "default", preview: false, quiet_start: null, quiet_end: null },
    modes: [{ value: "default", label: "Errores y avisos" }],
    devices: [],
  },
  "/api/me/data/": { counts: { "common.Notice": 3 }, retention_days: { AUDIT_RETENTION_DAYS: 365, PUSH_STALE_DAYS: 0 } },
  "/api/me/activity/": {
    items: [
      { id: 1, created_at: "2026-12-30T10:00:00Z", action: "create", action_label: "Alta", channel: "api", method: "POST",
        path: "/api/notes/", resource: "notes", object_id: "", status: 201, ip: "100.64.0.2" },
    ],
    next_before: null,
    actions: [{ value: "create", label: "Alta" }],
    is_admin: false,
  },
};

afterEach(() => vi.unstubAllGlobals());

describe("AccountPage", () => {
  it("muestra el push, los datos guardados y la actividad", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const path = url.split("?")[0];
      return new Response(JSON.stringify(RESPONSES[path] ?? {}));
    }));
    render(<MemoryRouter><AccountPage /></MemoryRouter>);

    expect(await screen.findByText(/no tiene push configurado/)).toBeInTheDocument();
    expect(await screen.findByText("common.Notice")).toBeInTheDocument();
    expect(screen.getByText("365 días")).toBeInTheDocument();
    expect(screen.getByText("Sin límite")).toBeInTheDocument();
    expect(await screen.findByText("100.64.0.2")).toBeInTheDocument();
    // Sin ser administrador no se ofrece ver la actividad de todos
    expect(screen.queryByText(/De todos los usuarios/)).not.toBeInTheDocument();
  });
});
