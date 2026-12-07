import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  formatAppointmentVars,
  renderTemplate,
  normalizePhone,
  normalizeWApiHost,
  stripConfirmButtonVar,
  hasConfirmButtonVar,
  getAutomaticReminderSendAt,
} from "./whatsapp";

const RETRY_DELAYS_MS = [5, 15, 60, 360].map((minutes) => minutes * 60 * 1000);
const MAX_AUTOMATIC_ATTEMPTS = RETRY_DELAYS_MS.length + 1;

function canRetryAutomaticReminder(
  failures: Array<{ sent_at: string }>,
  now: Date,
): boolean {
  if (failures.length === 0) return true;
  if (failures.length >= MAX_AUTOMATIC_ATTEMPTS) return false;

  const latestFailure = failures[0];
  if (!latestFailure) return true;

  const delayIndex = Math.min(failures.length - 1, RETRY_DELAYS_MS.length - 1);
  const retryDelay = RETRY_DELAYS_MS[delayIndex] ?? RETRY_DELAYS_MS[0] ?? 0;
  return now.getTime() >= new Date(latestFailure.sent_at).getTime() + retryDelay;
}

/**
 * Core execution queue for automatic reminders.
 * Processes active sending profiles, queries matching appointments using Brazil timezone,
 * and calls the configured W-API sending endpoint.
 */
export async function runAutomaticRemindersQueue({ force }: { force: boolean }) {
  // 1. Fetch all active sending profiles
  const { data: profiles, error: pError } = await supabaseAdmin
    .from("whatsapp_sending_profiles")
    .select(
      `
      *,
      whatsapp_templates (id, nome, corpo)
    `,
    )
    .eq("ativo", true);

  if (pError) throw new Error(pError.message);
  if (!profiles || profiles.length === 0) {
    return {
      success: true,
      message: "Nenhum perfil de envio ativo encontrado.",
      sentCount: 0,
      errorCount: 0,
    };
  }

  // 2. Fetch clinic settings
  const { data: settings } = await supabaseAdmin
    .from("clinic_settings")
    .select("*")
    .limit(1)
    .maybeSingle();

  const clinicName = settings?.nome_clinica ?? "Clínica";
  const baseUrl = settings?.confirmation_base_url ?? "";

  // Configuração da integração W-API
  const apiHost = normalizeWApiHost(settings?.whatsapp_api_url || process.env.WAPI_HOST);

  const apiKey =
    process.env.WAPI_TOKEN || settings?.whatsapp_api_key || process.env.WAPI_API_KEY || "";
  const instanceId = settings?.whatsapp_session || process.env.WAPI_INSTANCE_ID || "";


  let totalSent = 0;
  let totalErrors = 0;

  const now = new Date();

  // 3. Process each sending profile
  for (const profile of profiles) {
    const leadHours = profile.dias_antes;
    const latestDueAppointment = new Date(now.getTime() + leadHours * 60 * 60 * 1000);

    // Busca somente atendimentos futuros cuja antecedência exata já venceu.
    // Assim, uma consulta às 14h com 24 horas de antecedência fica disponível às 14h do dia anterior.
    let query = supabaseAdmin
      .from("appointments")
      .select(
        `
        id,
        scheduled_at,
        confirmation_token,
        patients (id, nome, telefone, telefone_2),
        service_types (id, nome),
        convenios (id, nome)
      `,
      )
      .gt("scheduled_at", now.toISOString())
      .lte("scheduled_at", latestDueAppointment.toISOString())
      .neq("status", "cancelado"); // Don't send reminders for cancelled appointments

    if (profile.service_type_id) {
      query = query.eq("service_type_id", profile.service_type_id);
    }
    if (profile.convenio_id) {
      query = query.eq("convenio_id", profile.convenio_id);
    }

    const { data: appointments, error: aError } = await query;
    if (aError) {
      console.error(`Error loading appointments for profile ${profile.nome}:`, aError.message);
      continue;
    }

    if (!appointments || appointments.length === 0) continue;

    for (const appt of appointments) {
      const sendAt = getAutomaticReminderSendAt(appt.scheduled_at, leadHours);
      if (!force && sendAt.getTime() > now.getTime()) continue;
      const patient = appt.patients as {
        id: string;
        nome: string;
        telefone: string | null;
        telefone_2: string | null;
      } | null;
      const targetPhone = patient?.telefone || patient?.telefone_2;
      if (!patient || !targetPhone) continue;

      // Check if we already successfully sent a message for this appointment with this profile
      const { data: existingLog } = await supabaseAdmin
        .from("whatsapp_sending_logs")
        .select("id")
        .eq("profile_id", profile.id)
        .eq("appointment_id", appt.id)
        .eq("status", "sucesso")
        .limit(1)
        .maybeSingle();

      if (existingLog) {
        continue; // Already sent successfully
      }

      // Evita que uma indisponibilidade da W-API gere uma nova falha a cada minuto.
      // Após cada erro, as tentativas usam intervalos progressivos e são limitadas.
      const { data: recentFailures, error: failureLookupError } = await supabaseAdmin
        .from("whatsapp_sending_logs")
        .select("sent_at")
        .eq("profile_id", profile.id)
        .eq("appointment_id", appt.id)
        .neq("status", "sucesso")
        .order("sent_at", { ascending: false })
        .limit(MAX_AUTOMATIC_ATTEMPTS);

      if (failureLookupError) {
        console.error(
          `Error loading previous attempts for profile ${profile.nome}:`,
          failureLookupError.message,
        );
        continue;
      }

      if (!canRetryAutomaticReminder(recentFailures ?? [], now)) {
        continue;
      }

      const template = profile.whatsapp_templates as {
        id: string;
        nome: string;
        corpo: string;
      } | null;
      if (!template) continue;

      const vars = formatAppointmentVars({
        patientName: patient.nome,
        scheduledAt: new Date(appt.scheduled_at),
        serviceName: (appt.service_types as { nome: string } | null)?.nome ?? null,
        convenioName: (appt.convenios as { nome: string } | null)?.nome ?? null,
        clinicName: clinicName,
        confirmationToken: appt.confirmation_token,
        baseUrl: baseUrl,
      });

      const renderedText = renderTemplate(template.corpo, vars);
      const wantsButton = hasConfirmButtonVar(template.corpo);
      const messageText = stripConfirmButtonVar(renderedText);
      const normalizedPhoneNum = normalizePhone(targetPhone);

      if (!normalizedPhoneNum) continue;

      try {
        if (!instanceId) {
          throw new Error("Instance ID da W-API não configurado.");
        }
        if (!apiKey) {
          throw new Error("Token da W-API não configurado.");
        }

        const headers = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey.trim()}`,
        };

        const sendText = async (text: string) => {
          const res = await fetch(
            `${apiHost}/v1/message/send-text?instanceId=${encodeURIComponent(instanceId)}`,
            {
              method: "POST",
              headers,
              body: JSON.stringify({ phone: normalizedPhoneNum, message: text }),
            },
          );
          if (!res.ok) {
            throw new Error(`W-API retornou status ${res.status}: ${await res.text()}`);
          }
        };

        if (wantsButton) {
          const buttons = [
            { id: `confirmar:${appt.confirmation_token}`, type: "REPLY", label: "1 - Sim, confirmo" },
            { id: `cancelar:${appt.confirmation_token}`, type: "REPLY", label: "2 - Não poderei ir" },
          ];
          const res = await fetch(
            `${apiHost}/v1/message/send-button-actions?instanceId=${encodeURIComponent(instanceId)}`,
            {
              method: "POST",
              headers,
              body: JSON.stringify({
                phone: normalizedPhoneNum,
                message: messageText,
                title: "",
                footer: "Responda 1 para confirmar ou 2 para cancelar",
                buttonActions: buttons,
                buttons,
              }),
            },
          );
          if (!res.ok) {
            console.warn("Falha ao enviar botão, enviando texto:", await res.text());
            await sendText(
              `${messageText}\n\nResponda *1* para CONFIRMAR ou *2* para CANCELAR.`,
            );
          }
        } else {
          await sendText(messageText);
        }



        // Log success
        await supabaseAdmin.from("whatsapp_sending_logs").insert({
          profile_id: profile.id,
          appointment_id: appt.id,
          status: "sucesso",
        } as never);

        totalSent++;
      } catch (err) {
        console.error(`Failed to send automatic reminder to ${patient.nome}:`, err);

        // Log failure
        await supabaseAdmin.from("whatsapp_sending_logs").insert({
          profile_id: profile.id,
          appointment_id: appt.id,
          status: "erro",
          error_message: err instanceof Error ? err.message : String(err),
        } as never);

        totalErrors++;
      }
    }
  }

  return {
    success: true,
    message: `Disparos automáticos executados. Enviados com sucesso: ${totalSent}. Falhas: ${totalErrors}.`,
    sentCount: totalSent,
    errorCount: totalErrors,
  };
}

/**
 * Server Function handler for triggering reminders from UI (with user session auth)
 * or from webhooks/cron jobs (with CRON_SECRET / WHATSAPP_ACCESS_TOKEN authorization).
 */
export const triggerAutomaticReminders = createServerFn({ method: "POST" })
  .inputValidator((input: { force?: boolean; token?: string }) =>
    z
      .object({
        force: z.boolean().optional(),
        token: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data: inputData }) => {
    try {
      const force = !!inputData?.force;
      const clientToken = inputData?.token;

      // Retrieve headers to perform manual authorization
      const request = getRequest();
      const authHeader = request?.headers?.get("authorization");
      const cronSecret = process.env.CRON_SECRET || process.env.WHATSAPP_ACCESS_TOKEN;

      let authorized = false;

      // 1. Check if token matches CRON_SECRET / WHATSAPP_ACCESS_TOKEN
      if (cronSecret) {
        if (
          clientToken === cronSecret ||
          authHeader === `Bearer ${cronSecret}` ||
          (authHeader && authHeader.replace("Bearer ", "") === cronSecret)
        ) {
          authorized = true;
        }
      }

      // 2. Otherwise, check standard Supabase bearer token from client
      if (!authorized && authHeader && authHeader.startsWith("Bearer ")) {
        const token = authHeader.replace("Bearer ", "");
        if (token) {
          const SUPABASE_URL = process.env.SUPABASE_URL;
          const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
          if (SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY) {
            const { createClient } = await import("@supabase/supabase-js");
            const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
              global: { headers: { Authorization: `Bearer ${token}` } },
              auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
            });
            const { data } = await supabase.auth.getClaims(token);
            if (data?.claims?.sub) {
              authorized = true;
            }
          }
        }
      }

      if (!authorized) {
        return {
          success: false,
          error: "Unauthorized: Invalid session or cron token",
          sentCount: 0,
          errorCount: 0,
        };
      }

      return await runAutomaticRemindersQueue({ force });
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : String(err),
        sentCount: 0,
        errorCount: 0,
      };
    }
  });
