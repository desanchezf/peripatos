import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { ImagePicker } from "./ImagePicker";

beforeAll(() => {
  // jsdom no implementa las URL de objeto.
  URL.createObjectURL = vi.fn((f: Blob) => `blob:${(f as File).name}`);
  URL.revokeObjectURL = vi.fn();
});

const photo = (name: string) => new File(["x"], name, { type: "image/png", lastModified: 1 });

function Harness({ max = 3, prepare }: { max?: number; prepare?: (f: File) => Promise<File> }) {
  const [files, setFiles] = useState<File[]>([]);
  return <ImagePicker id="fotos" files={files} onChange={setFiles} max={max} prepare={prepare} />;
}

const pick = (...files: File[]) =>
  fireEvent.change(document.getElementById("fotos")!, { target: { files } });

describe("ImagePicker", () => {
  it("acumula selecciones, sin repetir, y descarta con la cruz", async () => {
    render(<Harness />);
    pick(photo("a.png"), photo("b.png"));
    await screen.findByAltText("b.png");
    pick(photo("b.png"), photo("c.png")); // b ya estaba
    await screen.findByAltText("c.png");
    expect(screen.getAllByRole("img")).toHaveLength(3);
    expect(screen.getByText("3/3")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Añadir/ })).toBeNull(); // lleno

    fireEvent.click(screen.getByRole("button", { name: "Descartar a.png" }));
    expect(screen.queryByAltText("a.png")).toBeNull();
    expect(screen.getByText("2/3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Añadir/ })).toBeInTheDocument();
  });

  it("no pasa del máximo y prepara cada foto nueva", async () => {
    const prepare = vi.fn(async (f: File) => new File(["y"], `p-${f.name}`, { type: "image/jpeg" }));
    render(<Harness max={2} prepare={prepare} />);
    pick(photo("a.png"), photo("b.png"), photo("c.png"));
    await waitFor(() => expect(screen.getAllByRole("img")).toHaveLength(2));
    expect(prepare).toHaveBeenCalledTimes(3);
    expect(screen.getByAltText("p-a.png")).toBeInTheDocument();
  });
});
