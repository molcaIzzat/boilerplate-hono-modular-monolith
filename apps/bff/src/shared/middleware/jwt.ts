import { createMiddleware } from "hono/factory";
import { getCookie } from "hono/cookie";
import { jwtVerify, errors, createRemoteJWKSet } from "jose";

import type { CryptoKey as JWKCryptoKey, JWK, KeyObject } from "jose";
import type { JWTVerifyGetKey } from "jose/jwt/verify";

import type { AuthEnv, AppJwtPayload } from "./claims.js";

type JWTKey = JWKCryptoKey | KeyObject | JWK | Uint8Array | JWTVerifyGetKey;

type AuthMiddlewareOptions = {
  cookieName: string;
  issuer: string;
  getKey: JWTKey;
};

function createKeycloakJwks(oidcBaseUri: string): JWTVerifyGetKey {
  return createRemoteJWKSet(new URL(`${oidcBaseUri}/protocol/openid-connect/certs`));
}

function createAuthMiddleware({ cookieName, issuer, getKey }: AuthMiddlewareOptions) {
  return createMiddleware<AuthEnv>(async (c, next) => {
    const accessTokenCookieName = `${cookieName}_access_token`;
    const token = getCookie(c, accessTokenCookieName);

    if (!token) {
      return c.json({ error: "token not found" }, 401);
    }

    try {
      const { payload } = await jwtVerify(token, getKey as JWTVerifyGetKey, {
        issuer,
      });
      c.set("jwtPayload", payload as AppJwtPayload);
    } catch (err) {
      if (err instanceof errors.JWTExpired) {
        return c.json({ error: "token expired" }, 401);
      }
      return c.json({ error: "invalid token" }, 401);
    }

    await next();
  });
}

type AuthMiddleware = ReturnType<typeof createAuthMiddleware>;

export { createAuthMiddleware, createKeycloakJwks };
export type { AuthMiddlewareOptions, AuthMiddleware, JWTKey };
