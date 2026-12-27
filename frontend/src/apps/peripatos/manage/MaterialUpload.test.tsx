import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import MaterialUpload from "./MaterialUpload";

const api = vi.hoisted(() => vi.fn());
vi.mock("../api", async (importOriginal) => ({ ...(await importOriginal<object>()), api }));

function setup() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/peripatos/readings/new"]}>
        <Routes>
          <Route path="/peripatos/readings/new" element={<MaterialUpload />} />
          <Route path="/peripatos/readings" element={<p>Listado de lecturas</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const input = screen.getByLabelText("Ficheros") as HTMLInputElement;
  return (...files: File[]) => fireEvent.change(input, { target: { files } });
}

const sent = (call: number) => Object.fromEntries((api.mock.calls[call][1].body as FormData).entries());

describe("MaterialUpload", () => {
  beforeEach(() => {
    api.mockReset();
    let id = 0;
    api.mockImplementation(async (_url: string, init: { body: FormData }) => ({ id: ++id, title: init.body.get("title") }));
  });

  it("crea una tarjeta por fichero, deja quitarlas y guarda todo", async () => {
    const load = setup();
    load(
      new File(["%PDF"], "Tema 1.pdf", { type: "application/pdf" }),
      new File(["# Hola"], "apuntes.md", { type: "text/markdown" }),
      new File(["x"], "foto.png", { type: "image/png" }),
      new File(["x"], "sobra.epub"),
    );

    expect(screen.getByRole("alert")).toHaveTextContent("foto.png");
    expect(screen.getByDisplayValue("Tema 1")).toBeInTheDocument();
    expect(screen.getByDisplayValue("apuntes")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Quitar sobra.epub de la carga" }));
    expect(screen.queryByDisplayValue("sobra")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Guardar todo" }));
    expect(await screen.findByText("Listado de lecturas")).toBeInTheDocument();

    expect(api).toHaveBeenCalledTimes(2);
    expect(sent(0)).toMatchObject({ title: "Tema 1", kind: "reading" });
    expect(sent(0).file).toBeInstanceOf(File);
    // El Markdown se guarda como contenido, no como fichero
    expect(sent(1)).toMatchObject({ title: "apuntes", content: "# Hola" });
    expect(sent(1).file).toBeUndefined();
  });

  it("guarda una tarjeta sola y la quita de la carga", async () => {
    const load = setup();
    load(new File(["%PDF"], "uno.pdf"), new File(["%PDF"], "dos.pdf"));

    fireEvent.change(screen.getByDisplayValue("uno"), { target: { value: "Primer tema" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Guardar" })[0]);

    await waitFor(() => expect(screen.queryByDisplayValue("Primer tema")).not.toBeInTheDocument());
    expect(screen.getByRole("status")).toHaveTextContent("Primer tema");
    expect(screen.getByDisplayValue("dos")).toBeInTheDocument();
    expect(sent(0)).toMatchObject({ title: "Primer tema" });
  });
});
