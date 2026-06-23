import { AsyncLocalStorage } from "node:async_hooks";

import type { ILogLayer } from "loglayer";

// Per-request context carried via AsyncLocalStorage so handlers can resolve the
// request-scoped logger (and trace id) without threading it through Hono's
// typed context across every sub-app.
type RequestContext = {
  logger: ILogLayer;
  traceId: string;
};

const als = new AsyncLocalStorage<RequestContext>();

function runWithRequestContext<T>(ctx: RequestContext, fn: () => T): T {
  return als.run(ctx, fn);
}

function getRequestContext(): RequestContext | undefined {
  return als.getStore();
}

export { runWithRequestContext, getRequestContext };
export type { RequestContext };
