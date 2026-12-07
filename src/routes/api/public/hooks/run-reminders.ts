import { createFileRoute } from "@tanstack/react-router";

// Endpoint público chamado pelo pg_cron para executar os perfis de envio automático.
// Segurança: exige a apikey pública do projeto no header.
async function handle(request: Request) {
  const apikey =
    request.headers.get("apikey") ?? request.headers.get("authorization")?.replace("Bearer ", "");
  const expected = process.env['SUPABASE_PUBLISHABLE_KEY'] ?? process.env['SUPABASE_ANON_KEY'];

  if (!expected || apikey !== expected) {
    return new Response(JSON.stringify({ success: false, message: "Não autorizado" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  let force = false;
  try {
    const body = (await request.json()) as { force?: boolean };
    force = !!body?.force;
  } catch {
    force = false;
  }

  try {
    const { runAutomaticRemindersQueue } = await import("@/lib/whatsapp.server");
    const result = await runAutomaticRemindersQueue({ force });
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[CRON] Falha ao executar disparos automáticos:", err);
    return new Response(
      JSON.stringify({ success: false, message: err instanceof Error ? err.message : String(err) }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
}

export const Route = createFileRoute("/api/public/hooks/run-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => handle(request),
      GET: async ({ request }) => handle(request),
    },
  },
});
