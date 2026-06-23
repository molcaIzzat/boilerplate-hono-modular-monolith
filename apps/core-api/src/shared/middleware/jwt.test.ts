import { describe, it, expect, beforeAll } from "vite-plus/test";
import { Hono } from "hono";
import { SignJWT, generateKeyPair } from "jose";
import type { CryptoKey } from "jose";

import { createAuthMiddleware } from "./jwt.js";

const ISSUER = "https://keycloak.test/realms/lnd";

let priv: CryptoKey;
let pub: CryptoKey;
let otherPriv: CryptoKey;

beforeAll(async () => {
  const a = await generateKeyPair("RS256");
  priv = a.privateKey;
  pub = a.publicKey;
  const b = await generateKeyPair("RS256");
  otherPriv = b.privateKey;
});

function sign(key: CryptoKey, opts: { issuer?: string; expSecondsFromNow?: number } = {}) {
  let jwt = new SignJWT({ sub: "u1" }).setProtectedHeader({ alg: "RS256" }).setIssuedAt();
  jwt = jwt.setIssuer(opts.issuer ?? ISSUER);
  const exp = Math.floor(Date.now() / 1000) + (opts.expSecondsFromNow ?? 3600);
  jwt = jwt.setExpirationTime(exp);
  return jwt.sign(key);
}

function app() {
  const a = new Hono<any>();
  a.use("*", createAuthMiddleware({ issuer: ISSUER, getKey: pub }));
  a.get("/", (c) => c.json({ sub: c.get("jwtPayload").sub }));
  return a;
}

describe("createAuthMiddleware", () => {
  it("verifies a valid token and sets jwtPayload", async () => {
    const token = await sign(priv);
    const res = await app().request("/", { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sub: "u1" });
  });

  it("401 when Authorization header is absent", async () => {
    const res = await app().request("/");
    expect(res.status).toBe(401);
  });

  it("401 when the scheme is not Bearer", async () => {
    const token = await sign(priv);
    const res = await app().request("/", { headers: { Authorization: `Basic ${token}` } });
    expect(res.status).toBe(401);
  });

  it("401 on a bad signature (signed by a different key)", async () => {
    const token = await sign(otherPriv);
    const res = await app().request("/", { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).toBe(401);
  });

  it("401 token expired", async () => {
    const token = await sign(priv, { expSecondsFromNow: -10 });
    const res = await app().request("/", { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "token expired" });
  });

  it("401 on issuer mismatch", async () => {
    const token = await sign(priv, { issuer: "https://evil.test" });
    const res = await app().request("/", { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).toBe(401);
  });
});
