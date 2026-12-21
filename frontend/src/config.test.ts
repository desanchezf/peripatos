import { describe, expect, it } from "vitest";

import { loadConfig } from "./config";

describe("loadConfig", () => {
  it("usa OIDC por defecto", () => {
    expect(loadConfig({}).authMode).toBe("oidc");
  });

  it("lee la configuración de runtime", () => {
    const cfg = loadConfig({ authMode: "oidc", oidcIssuer: "https://auth/app/", oidcClientId: "app" });
    expect(cfg).toMatchObject({ oidcIssuer: "https://auth/app/", oidcClientId: "app" });
    expect(cfg.oidcScope).toContain("openid");
  });

  it("acepta el modo dev", () => {
    expect(loadConfig({ authMode: "dev" }).authMode).toBe("dev");
    expect(loadConfig({ authMode: "local" }).authMode).toBe("local");
  });
});
