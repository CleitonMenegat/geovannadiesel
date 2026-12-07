import { createFileRoute } from "@tanstack/react-router";

// Webhook público da W-API: recebe respostas (botão ou texto) e atualiza o agendamento.
// Regra: resposta "1" => confirmado | resposta "2" => cancelado.
const TOKEN_REGEX = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

type Reply = "confirmar" | "cancelar" | null;

function extractToken(payload: unknown): string | null {
  const raw = JSON.stringify(payload ?? {});
  const match = raw.match(TOKEN_REGEX);
  return match ? match[0] : null;
}

// Texto/id efetivo respondido pelo paciente
function extractReplyText(payload: unknown): string {
  const p = payload as Record<string, any> | null;
  const candidates = [
    p?.msgContent?.buttonsResponseMessage?.selectedButtonId,
    p?.msgContent?.templateButtonReplyMessage?.selectedId,
    p?.msgContent?.listResponseMessage?.singleSelectReply?.selectedRowId,
    p?.msgContent?.conversation,
    p?.msgContent?.extendedTextMessage?.text,
    p?.buttonId,
    p?.selectedButtonId,
    p?.text?.message,
    p?.message,
    p?.body,
  ];
  const found = candidates.find((c) => typeof c === "string" && c.trim());
  return typeof found === "string" ? found.trim() : "";
}

function parseReply(text: string): Reply {
  const normalized = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

  if (normalized.startsWith("cancelar")) return "cancelar";
  if (normalized.startsWith("confirmar")) return "confirmar";

  const digitsOnly = normalized.replace(/[^0-9a-z]/g, "");
  if (digitsOnly === "1" || /^1\b/.test(normalized)) return "confirmar";
  if (digitsOnly === "2" || /^2\b/.test(normalized)) return "cancelar";

  if (/(^|\s)(sim|confirmo|confirmado|ok)(\s|$)/.test(normalized)) return "confirmar";
  if (/(^|\s)(nao|cancelar|cancelado|desmarcar)(\s|$)/.test(normalized)) return "cancelar";

  return null;
}

// Telefone do remetente (últimos 8 dígitos usados para casar com o paciente)
function extractSenderPhone(payload: unknown): string | null {
  const p = payload as Record<string, any> | null;
  const raw = p?.sender?.id ?? p?.phone ?? p?.from ?? p?.chatId ?? p?.key?.remoteJid ?? null;
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 8 ? digits : null;
}

export const Route = createFileRoute("/api/public/wapi-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let payload: unknown;
        try {
          payload = await request.json();
        } catch {
          return Response.json({ success: false, message: "Payload inválido" }, { status: 400 });
        }

        const replyText = extractReplyText(payload);
        const intent = parseReply(replyText);
        if (!intent) {
          return Response.json({ success: true, data: { ignored: true } });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const token = extractToken(payload);
        let appointment: { id: string; status: string } | null = null;

        if (token) {
          const { data } = await supabaseAdmin
            .from("appointments")
            .select("id, status")
            .eq("confirmation_token", token)
            .maybeSingle();
          appointment = data ?? null;
        }

        // Sem token (resposta simples "1"/"2"): busca o próximo agendamento do telefone
        if (!appointment) {
          const phone = extractSenderPhone(payload);
          if (phone) {
            const last8 = phone.slice(-8);
            const { data: patients } = await supabaseAdmin
              .from("patients")
              .select("id, telefone, telefone_2");

            // Compara somente dígitos (telefones podem estar formatados no cadastro)
            const patientIds = (patients ?? [])
              .filter((p) =>
                [p.telefone, p.telefone_2].some(
                  (t) => typeof t === "string" && t.replace(/\D/g, "").endsWith(last8),
                ),
              )
              .map((p) => p.id);
            if (patientIds.length) {
              const { data } = await supabaseAdmin
                .from("appointments")
                .select("id, status")
                .in("patient_id", patientIds)
                .in("status", ["agendado", "confirmado"])
                .gte("scheduled_at", new Date().toISOString())
                .order("scheduled_at", { ascending: true })
                .limit(1)
                .maybeSingle();
              appointment = data ?? null;
            }
          }
        }

        if (!appointment) {
          return Response.json(
            { success: false, message: "Agendamento não encontrado" },
            { status: 404 },
          );
        }

        const newStatus = intent === "confirmar" ? "confirmado" : "cancelado";
        if (appointment.status !== newStatus) {
          await supabaseAdmin
            .from("appointments")
            .update({ status: newStatus })
            .eq("id", appointment.id);
        }

        return Response.json({ success: true, data: { id: appointment.id, status: newStatus } });
      },
    },
  },
});
