import type { JWTPayload } from "jose";

type AppJwtPayload = JWTPayload & {
  resource_access?: Record<string, { roles: string[] }>;
  realm_access?: { roles: string[] };
  organization?: Record<string, { name: string; id: string }>;
  name?: string;
  preferred_username?: string;
  email?: string;
};

type AuthEnv = {
  Variables: {
    jwtPayload: AppJwtPayload;
  };
};

export type { AppJwtPayload, AuthEnv };
