import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { APP_ID } from "../app.config";
import { PROJECTS, ProjectSwitcher } from "./ProjectSwitcher";

/* Fichero del design system común (design-system/frontend/apps/ProjectSwitcher.test.tsx): lo copia sync.py. */

afterEach(() => vi.unstubAllGlobals());

describe("ProjectSwitcher", () => {
  it("lista los proyectos con su enlace y un LED según responda su /healthz", async () => {
    const down = PROJECTS.find((p) => p.id !== APP_ID)!;
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => (url.includes(`:${down.port}/`) ? Promise.reject(new TypeError("refused")) : Promise.resolve(new Response(null)))),
    );
    render(<ProjectSwitcher />);
    fireEvent.click(screen.getByRole("button", { name: "Proyectos" }));
    const items = screen.getAllByRole("menuitem");
    expect(items).toHaveLength(PROJECTS.length);
    const item = items.find((a) => a.textContent?.includes(down.name))!;
    expect(item.getAttribute("href")).toBe(`http://localhost:${down.port}${down.base}`);
    await waitFor(() => expect(within(item).getByRole("img", { name: "parado" })).toBeInTheDocument());
    const other = items.find((a) => !a.textContent?.includes(down.name) && a.getAttribute("aria-current") !== "page")!;
    await waitFor(() => expect(within(other).getByRole("img", { name: "levantado" })).toBeInTheDocument());
  });
});
