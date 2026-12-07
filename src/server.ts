import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m as { default?: ServerEntry }).default ?? (m as unknown as ServerEntry),
    );
  }
  return serverEntryPromise;
}

function brandedErrorResponse(): Response {
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isCatastrophicSsrErrorBody(body: string, responseStatus: number): boolean {
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return false;
  }

  if (!payload || Array.isArray(payload) || typeof payload !== "object") {
    return false;
  }

  const fields = payload as Record<string, unknown>;
  const expectedKeys = new Set(["message", "status", "unhandled"]);
  if (!Object.keys(fields).every((key) => expectedKeys.has(key))) {
    return false;
  }

  return (
    fields.unhandled === true &&
    fields.message === "HTTPError" &&
    (fields.status === undefined || fields.status === responseStatus)
  );
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isCatastrophicSsrErrorBody(body, response.status)) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return brandedErrorResponse();
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      // Webhook da API Oficial da Meta removido — integração agora utiliza API não oficial.
      const url = new URL(request.url);




      if (url.pathname === "/api/cron-trigger") {
        try {
          const tokenParam = url.searchParams.get("token");
          const forceParam = url.searchParams.get("force") === "true";
          const authHeader = request.headers.get("authorization");

          const cronSecret = process.env.CRON_SECRET || process.env.WHATSAPP_ACCESS_TOKEN;

          if (!cronSecret) {
            return new Response(
              JSON.stringify({
                error:
                  "CRON_SECRET or WHATSAPP_ACCESS_TOKEN not configured in server environment variables",
              }),
              { status: 500, headers: { "content-type": "application/json; charset=utf-8" } },
            );
          }

          const isAuthorized =
            tokenParam === cronSecret ||
            authHeader === `Bearer ${cronSecret}` ||
            (authHeader && authHeader.replace("Bearer ", "") === cronSecret);

          if (!isAuthorized) {
            return new Response(
              JSON.stringify({ error: "Unauthorized: Invalid or missing token" }),
              { status: 401, headers: { "content-type": "application/json; charset=utf-8" } },
            );
          }

          const { runAutomaticRemindersQueue } = await import("./lib/whatsapp.server");
          const result = await runAutomaticRemindersQueue({ force: forceParam });

          return new Response(JSON.stringify(result), {
            status: result.success ? 200 : 500,
            headers: { "content-type": "application/json; charset=utf-8" },
          });
        } catch (err) {
          return new Response(
            JSON.stringify({
              success: false,
              error: err instanceof Error ? err.message : String(err),
            }),
            { status: 500, headers: { "content-type": "application/json; charset=utf-8" } },
          );
        }
      }

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return brandedErrorResponse();
    }
  },
};
