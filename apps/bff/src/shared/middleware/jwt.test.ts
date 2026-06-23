import { describe, it, expect, beforeAll } from "vite-plus/test";
import { Hono } from "hono";
import { SignJWT, generateKeyPair } from "jose";
import { createAuthMiddleware } from "./jwt.js";

const COOKIE_NAME = "test_session";
const ISSUER = "http://test-issuer";

let privateKey: CryptoKey;
let publicKey: CryptoKey;

beforeAll(async () => {
  const keyPair = await generateKeyPair("RS256");
  privateKey = keyPair.privateKey;
  publicKey = keyPair.publicKey;
});

async function createToken(
  claims: Record<string, unknown>,
  options: { expiresIn?: string | number; issuer?: string } = {},
): Promise<string> {
  const builder = new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256" })
    .setSubject((claims.sub as string) ?? "test-user")
    .setIssuer(options.issuer ?? ISSUER);

  if (typeof options.expiresIn === "number") {
    builder.setExpirationTime(options.expiresIn);
  } else {
    builder.setExpirationTime(options.expiresIn ?? "1h");
  }

  return builder.sign(privateKey);
}

function createTestApp() {
  const app = new Hono();
  const middleware = createAuthMiddleware({
    cookieName: COOKIE_NAME,
    issuer: ISSUER,
    getKey: publicKey,
  });

  app.use("/protected", middleware);
  app.get("/protected", (c) => {
    const jwt = c.get("jwtPayload" as never);
    return c.json({ payload: jwt });
  });

  return app;
}

describe("authMiddleware", () => {
  it("should return 401 when no token cookie is present", async () => {
    const app = createTestApp();
    const res = await app.request("/protected");

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("token not found");
  });

  it("should return 401 with 'invalid token' for a malformed JWT", async () => {
    const app = createTestApp();
    const res = await app.request("/protected", {
      headers: {
        Cookie: `${COOKIE_NAME}_access_token=not-a-valid-jwt`,
      },
    });

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("invalid token");
  });

  it("should return 401 with 'invalid token' for a JWT signed with wrong key", async () => {
    const wrongKeyPair = await generateKeyPair("RS256");
    const token = await new SignJWT({ sub: "user1" })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuer(ISSUER)
      .setExpirationTime("1h")
      .sign(wrongKeyPair.privateKey);

    const app = createTestApp();
    const res = await app.request("/protected", {
      headers: {
        Cookie: `${COOKIE_NAME}_access_token=${token}`,
      },
    });

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("invalid token");
  });

  it("should return 401 with 'invalid token' for wrong issuer", async () => {
    const app = createTestApp();
    const token = await createToken({ sub: "user1" }, { issuer: "http://wrong-issuer" });

    const res = await app.request("/protected", {
      headers: {
        Cookie: `${COOKIE_NAME}_access_token=${token}`,
      },
    });

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("invalid token");
  });

  it("should return 401 with 'token expired' for an expired JWT", async () => {
    const app = createTestApp();
    const pastExp = Math.floor(Date.now() / 1000) - 60;
    const token = await createToken({ sub: "user1" }, { expiresIn: pastExp });

    const res = await app.request("/protected", {
      headers: {
        Cookie: `${COOKIE_NAME}_access_token=${token}`,
      },
    });

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("token expired");
  });

  it("should pass through and set jwtPayload for a valid token", async () => {
    const app = createTestApp();
    const token = await createToken({
      sub: "user-123",
      preferred_username: "john",
    });

    const res = await app.request("/protected", {
      headers: {
        Cookie: `${COOKIE_NAME}_access_token=${token}`,
      },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.payload.sub).toBe("user-123");
    expect(body.payload.preferred_username).toBe("john");
  });

  it("should use the correct cookie name derived from config", async () => {
    const app = new Hono();
    const middleware = createAuthMiddleware({
      cookieName: "custom_prefix",
      issuer: ISSUER,
      getKey: publicKey,
    });

    app.use("/test", middleware);
    app.get("/test", (c) => c.json({ ok: true }));

    const token = await createToken({ sub: "u1" });

    const resWrong = await app.request("/test", {
      headers: { Cookie: `wrong_prefix_access_token=${token}` },
    });
    expect(resWrong.status).toBe(401);

    const resCorrect = await app.request("/test", {
      headers: { Cookie: `custom_prefix_access_token=${token}` },
    });
    expect(resCorrect.status).toBe(200);
  });
});
