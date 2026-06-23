import { asFunction, type AwilixContainer } from "awilix";
import type { AppConfig } from "./config/config.js";
import { createAuthMiddleware, createKeycloakJwks } from "./middleware/jwt.js";

function registerInfra(container: AwilixContainer, config: AppConfig) {
  container.register({
    authMw: asFunction(() =>
      createAuthMiddleware({
        cookieName: config.cookie.name,
        issuer: config.oidc.baseUri,
        getKey: createKeycloakJwks(config.oidc.baseUri),
      }),
    ).singleton(),
  });
}

export { registerInfra };
