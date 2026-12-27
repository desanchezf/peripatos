import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import ReadingsPage from "./ReadingsPage";

const api = vi.hoisted(() => vi.fn());
vi.mock("../api", async (importOriginal) => ({ ...(await importOriginal<object>()), api }));

const book = (id: number, title: string, percent = 0) => ({
  id, title, kind: "reading", kind_label: "Lectura", format: "pdf", file_url: `/f/${id}`,
  cover_url: `/api/theory/materials/${id}/cover/`, source_url: "", content: "",
  progress: { location: "", percent, finished: false, updated_at: null },
});

afterEach(() => vi.unstubAllGlobals());

describe("ReadingsPage", () => {
  it("muestra una tarjeta por lectura y filtra por nombre mientras se escribe, sin acentos", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
    api.mockResolvedValue([book(1, "Arquitectura Limpia Español", 40), book(2, "Docker - Up and Running"), book(3, "Clean Code")]);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter><ReadingsPage /></MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole("link", { name: /Docker/ })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByRole("region", { name: "Seguir leyendo" })).toHaveTextContent("40 %");

    const search = screen.getByRole("searchbox", { name: "Buscar por nombre" });
    fireEvent.change(search, { target: { value: "espan" } });
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByRole("link", { name: /Arquitectura Limpia Español/ })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("1 de 3");

    fireEvent.change(search, { target: { value: "c" } });
    expect(screen.getAllByRole("listitem")).toHaveLength(3);

    fireEvent.change(search, { target: { value: "kubernetes" } });
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByText(/No hay ninguna lectura que contenga «kubernetes»/)).toBeInTheDocument();
  });
});
