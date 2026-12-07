import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { normalizePhone, normalizeWApiHost } from "./whatsapp";
import { type SupabaseClient } from "@supabase/supabase-js";

// Configuração da integração W-API
// whatsapp_api_url  -> host da W-API (padrão https://api.w-api.app)
// whatsapp_api_key  -> token legado salvo nas configurações
// whatsapp_session  -> instanceId
async function getWApiConfig(supabase: SupabaseClient) {
  try {
    const { data: settings, error } = await supabase
      .from("clinic_settings")
      .select("whatsapp_api_url, whatsapp_api_key, whatsapp_session")
      .limit(1)
      .maybeSingle();

    if (!error && settings) {
      return {
        host: normalizeWApiHost(settings.whatsapp_api_url || process.env.WAPI_HOST),
        apiKey:
          process.env.WAPI_TOKEN ||
          settings.whatsapp_api_key ||
          process.env.WAPI_API_KEY || "",
        instanceId: settings.whatsapp_session || process.env.WAPI_INSTANCE_ID || "",
      };
    }
  } catch (err) {
    console.warn("Falha ao buscar configuração W-API, usando variáveis de ambiente:", err);
  }
  return {
    host: normalizeWApiHost(process.env.WAPI_HOST),
    apiKey: process.env.WAPI_TOKEN || process.env.WAPI_API_KEY || "",
    instanceId: process.env.WAPI_INSTANCE_ID || "",
  };
}

async function logManualSend(
  supabase: SupabaseClient,
  appointmentId: string | undefined,
  status: 'sucesso' | 'erro',
  errorMessage?: string,
) {
  if (!appointmentId) return;
  const { data: template } = await supabase
    .from('whatsapp_templates')
    .select('id')
    .order('is_default', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!template) return;

  let { data: profile } = await supabase
    .from('whatsapp_sending_profiles')
    .select('id')
    .eq('nome', 'Envio manual')
    .limit(1)
    .maybeSingle();
  if (!profile) {
    const { data: created } = await supabase
      .from('whatsapp_sending_profiles')
      .insert({ nome: 'Envio manual', template_id: template.id, dias_antes: 1, ativo: false })
      .select('id')
      .single();
    profile = created;
  }
  if (!profile) return;
  await supabase.from('whatsapp_sending_logs').insert({
    profile_id: profile.id,
    appointment_id: appointmentId,
    status,
    error_message: errorMessage ?? null,
  });
}

function buildHeaders(apiKey: string) {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey.trim()}`,
  } satisfies Record<string, string>;
}

async function postSendText(args: {
  host: string;
  apiKey: string;
  instanceId: string;
  phone: string;
  message: string;
}) {
  const response = await fetch(
    `${args.host}/v1/message/send-text?instanceId=${encodeURIComponent(args.instanceId)}`,
    {
      method: "POST",
      headers: buildHeaders(args.apiKey),
      body: JSON.stringify({ phone: args.phone, message: args.message }),
    },
  );

  const bodyText = await response.text();
  if (!response.ok) {
    throw new Error(`W-API retornou status ${response.status}: ${bodyText}`);
  }
  try {
    const parsed = JSON.parse(bodyText) as { error?: string; message?: string };
    if (parsed?.error) throw new Error(String(parsed.error));
  } catch (err) {
    if (err instanceof Error && err.message && !err.message.includes("JSON")) throw err;
  }
  return true;
}

// Envia mensagem com botões de resposta rápida (1 = sim, 2 = não) via W-API
async function postSendButtons(args: {
  host: string;
  apiKey: string;
  instanceId: string;
  phone: string;
  message: string;
  buttons: { id: string; label: string }[];
  footer?: string;
}) {
  const buttons = args.buttons.map((b) => ({ id: b.id, type: "REPLY", label: b.label }));
  const response = await fetch(
    `${args.host}/v1/message/send-button-actions?instanceId=${encodeURIComponent(args.instanceId)}`,
    {
      method: "POST",
      headers: buildHeaders(args.apiKey),
      body: JSON.stringify({
        phone: args.phone,
        message: args.message,
        title: "",
        footer: args.footer ?? "",
        buttonActions: buttons,
        buttons,
      }),
    },
  );

  const bodyText = await response.text();
  if (!response.ok) {
    throw new Error(`W-API retornou status ${response.status}: ${bodyText}`);
  }
  try {
    const parsed = JSON.parse(bodyText) as { error?: string };
    if (parsed?.error) throw new Error(String(parsed.error));
  } catch (err) {
    if (err instanceof Error && err.message && !err.message.includes("JSON")) throw err;
  }
  return true;
}

// Envia mensagem de confirmação com botão; se a instância não suportar botões, cai para texto
export const sendWhatsAppConfirmationMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { to: string; text: string; token: string; withButton?: boolean; appointmentId?: string }) =>
    z
      .object({
        to: z.string(),
        text: z.string(),
        token: z.string(),
        withButton: z.boolean().optional().default(true),
        appointmentId: z.string().uuid().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const config = await getWApiConfig(context.supabase);
      if (!config.instanceId) throw new Error("Instance ID da W-API não configurado.");
      if (!config.apiKey) throw new Error("Token da W-API não configurado.");

      const normalizedPhone = normalizePhone(data.to);
      if (!normalizedPhone) throw new Error("Telefone inválido.");

      // Instrução textual: 1 = sim (confirmado), 2 = não
      const choiceHint = "\n\nResponda *1* para CONFIRMAR ou *2* para CANCELAR.";

      if (!data.withButton) {
        await postSendText({
          host: config.host,
          apiKey: config.apiKey,
          instanceId: config.instanceId,
          phone: normalizedPhone,
          message: data.text,
        });
        await logManualSend(context.supabase, data.appointmentId, 'sucesso');
        return { success: true, mode: "text" as const };
      }

      try {
        await postSendButtons({
          host: config.host,
          apiKey: config.apiKey,
          instanceId: config.instanceId,
          phone: normalizedPhone,
          message: data.text,
          buttons: [
            { id: `confirmar:${data.token}`, label: "1 - Sim, confirmo" },
            { id: `cancelar:${data.token}`, label: "2 - Não poderei ir" },
          ],
          footer: "Responda 1 para confirmar ou 2 para cancelar",
        });
        await logManualSend(context.supabase, data.appointmentId, 'sucesso');
        return { success: true, mode: "button" as const };
      } catch (buttonErr) {
        console.warn("Falha ao enviar botão, enviando texto:", buttonErr);
        await postSendText({
          host: config.host,
          apiKey: config.apiKey,
          instanceId: config.instanceId,
          phone: normalizedPhone,
          message: `${data.text}${choiceHint}`,
        });
        await logManualSend(context.supabase, data.appointmentId, 'sucesso');
        return { success: true, mode: "text" as const };
      }
    } catch (err) {
      console.error("Erro ao enviar confirmação W-API:", err);
      await logManualSend(
        context.supabase,
        data.appointmentId,
        'erro',
        err instanceof Error ? err.message : String(err),
      );
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

// Envia mensagem de WhatsApp via W-API
export const sendWhatsAppMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { to: string; text: string; appointmentId?: string }) =>
    z.object({ to: z.string(), text: z.string(), appointmentId: z.string().uuid().optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const config = await getWApiConfig(context.supabase);
      if (!config.instanceId) throw new Error("Instance ID da W-API não configurado.");
      if (!config.apiKey) throw new Error("Token da W-API não configurado.");

      const normalizedPhone = normalizePhone(data.to);
      if (!normalizedPhone) throw new Error("Telefone inválido.");

      console.log(`[W-API SEND] Enviando para ${normalizedPhone} (instância: ${config.instanceId})`);

      await postSendText({
        host: config.host,
        apiKey: config.apiKey,
        instanceId: config.instanceId,
        phone: normalizedPhone,
        message: data.text,
      });

      await logManualSend(context.supabase, data.appointmentId, 'sucesso');

      return { success: true };
    } catch (err) {
      console.error("Erro ao enviar mensagem W-API:", err);
      await logManualSend(
        context.supabase,
        data.appointmentId,
        'erro',
        err instanceof Error ? err.message : String(err),
      );
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

// Testa a conexão verificando o status da instância na W-API
export const testWhatsAppConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { apiUrl: string; apiKey: string; session: string }) =>
    z
      .object({
        apiUrl: z.string(),
        apiKey: z.string(),
        session: z.string(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const host = normalizeWApiHost(data.apiUrl);
      const instanceId = data.session?.trim();
      if (!instanceId) throw new Error("Informe o Instance ID da W-API.");
      const token = process.env.WAPI_TOKEN || data.apiKey;
      if (!token) throw new Error("Informe o token da W-API.");

      console.log(`[W-API STATUS] Instância ${instanceId} em ${host}`);

      const response = await fetch(
        `${host}/v1/instance/status-instance?instanceId=${encodeURIComponent(instanceId)}`,
        { method: "GET", headers: buildHeaders(token) },
      );

      const bodyText = await response.text();
      if (!response.ok) {
        throw new Error(`W-API retornou status ${response.status}: ${bodyText}`);
      }

      let resData: {
        connected?: boolean;
        status?: string;
        error?: string;
        phone?: string;
        name?: string;
       } = {};
      try {
        resData = JSON.parse(bodyText);
      } catch {
        resData = {};
      }

      if (resData.error) throw new Error(String(resData.error));

      return {
        success: true,
        sessionName: instanceId,
        status: resData.connected ? "CONECTADO" : (resData.status ?? "DESCONECTADO"),
        connectedNumber: resData.phone ?? "",
        pushName: resData.name ?? "",
      };
    } catch (err) {
      console.error("Erro ao testar conexão W-API:", err);
      return {
        success: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  });

// Envia uma mensagem de teste a partir da tela de configurações
export const sendWhatsAppTestMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { apiUrl: string; apiKey: string; session: string; to: string; text: string }) =>
      z
        .object({
          apiUrl: z.string(),
          apiKey: z.string(),
          session: z.string(),
          to: z.string(),
          text: z.string(),
        })
        .parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const host = normalizeWApiHost(data.apiUrl);
      const instanceId = data.session?.trim();
      if (!instanceId) throw new Error("Informe o Instance ID da W-API.");
      const token = process.env.WAPI_TOKEN || data.apiKey;
      if (!token) throw new Error("Informe o token da W-API.");

      const normalizedPhone = normalizePhone(data.to);
      if (!normalizedPhone) throw new Error("Telefone de teste inválido.");

      console.log(`[W-API TEST] Enviando para ${normalizedPhone} (instância: ${instanceId})`);

      await postSendText({
        host,
        apiKey: token,
        instanceId,
        phone: normalizedPhone,
        message: data.text,
      });

      return { success: true };
    } catch (err) {
      console.error("Erro ao enviar mensagem de teste W-API:", err);
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

// Estatísticas e limpeza de logs de envio de WhatsApp
export const getMessageLogStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("whatsapp_sending_logs")
      .select("id, sent_at, status", { count: "exact" })
      .order("sent_at", { ascending: false });

    if (error) throw new Error(error.message);

    const total = data?.length ?? 0;
    const oldest = data && data.length > 0 ? data[data.length - 1].sent_at : null;
    const newest = data && data.length > 0 ? data[0].sent_at : null;
    const successCount = data?.filter((r) => r.status === "sucesso").length ?? 0;
    const errorCount = data?.filter((r) => r.status === "erro").length ?? 0;

    return {
      total,
      oldest,
      newest,
      successCount,
      errorCount,
    };
  });

export const clearMessageLogs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { days: number }) =>
    z.object({ days: z.number().int().min(1).max(3650) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: deleted, error } = await context.supabase.rpc("cleanup_old_whatsapp_logs", {
      dias: data.days,
    });

    if (error) throw new Error(error.message);

    return { deleted: deleted ?? 0 };
  });

// Uso de espaço por tabela + evolução dos logs de mensagens
export const getStorageOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [tablesRes, growthRes] = await Promise.all([
      context.supabase.rpc("get_table_storage_stats"),
      context.supabase.rpc("get_whatsapp_log_growth", { meses: 12 }),
    ]);

    if (tablesRes.error) throw new Error(tablesRes.error.message);
    if (growthRes.error) throw new Error(growthRes.error.message);

    const tables = (tablesRes.data ?? []) as {
      table_name: string;
      total_bytes: number;
      total_pretty: string;
      row_estimate: number;
    }[];

    const totalBytes = tables.reduce((sum, t) => sum + Number(t.total_bytes ?? 0), 0);

    return {
      totalBytes,
      tables: tables.map((t) => ({
        tableName: t.table_name,
        totalBytes: Number(t.total_bytes ?? 0),
        totalPretty: t.total_pretty,
        rowEstimate: Number(t.row_estimate ?? 0),
        percent: totalBytes > 0 ? (Number(t.total_bytes ?? 0) / totalBytes) * 100 : 0,
      })),
      logGrowth: ((growthRes.data ?? []) as {
        periodo: string;
        total: number;
        sucesso: number;
        erro: number;
      }[]).map((g) => ({
        periodo: g.periodo,
        total: Number(g.total ?? 0),
        sucesso: Number(g.sucesso ?? 0),
        erro: Number(g.erro ?? 0),
      })),
    };
  });

// Prévia: quantos logs seriam removidos com a retenção informada
export const previewMessageLogCleanup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { days: number }) =>
    z.object({ days: z.number().int().min(1).max(3650) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: count, error } = await context.supabase.rpc("count_old_whatsapp_logs", {
      dias: data.days,
    });
    if (error) throw new Error(error.message);
    return { toDelete: Number(count ?? 0) };
  });
