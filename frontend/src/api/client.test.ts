import { afterEach, describe, expect, it, vi } from "vitest";

import { setAccessToken } from "../auth/oidc";
import { ApiError, apiFetch, UNAUTHORIZED_EVENT } from "./client";

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn().mockResolvedValue(new Response(body === undefined ? null : JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
  setAccessToken(null);
});

describe("apiFetch", () => {
  it("manda el token OIDC como Bearer", async () => {
    const fetchMock = mockFetch(200, { ok: true });
    setAccessToken("abc");
    await expect(apiFetch("/api/me/")).resolves.toEqual({ ok: true });
    const headers = fetchMock.mock.calls[0][1].headers as Headers;
    expect(headers.get("Authorization")).toBe("Bearer abc");
  });

  it("avisa de un 401 para volver a pedir login", async () => {
    mockFetch(401, { detail: "Token no válido" });
    const listener = vi.fn();
    window.addEventListener(UNAUTHORIZED_EVENT, listener);
    await expect(apiFetch("/api/me/")).rejects.toBeInstanceOf(ApiError);
    expect(listener).toHaveBeenCalledOnce();
    window.removeEventListener(UNAUTHORIZED_EVENT, listener);
  });
});
