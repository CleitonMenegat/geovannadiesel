import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { normalizeWApiHost } from "./whatsapp";

async function getSettings() {
  const { data, error } = await supabaseAdmin
    .from("clinic_settings")
    .select("*")
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

async function checkGoogleStatus(settings: Record<string, any> | null | undefined) {
  if (!settings?.gmail_connected) return { connected: false, label: "Desconectado" };
  if (!settings?.gmail_refresh_token) return { connected: false, label: "Sessão expirada" };
  return {
    connected: true,
    label: settings.gmail_email ? `Conectado (${settings.gmail_email})` : "Conectado",
    email: settings.gmail_email || null,
  };
}

async function checkWhatsAppStatus(settings: Record<string, any> | null | undefined) {
  const host = normalizeWApiHost(settings?.whatsapp_api_url);
  const apiKey = (
    process.env.WAPI_TOKEN ||
    settings?.whatsapp_api_key ||
    process.env.WAPI_API_KEY ||
    ""
  ).trim();
  const instanceId = (settings?.whatsapp_session || "").trim();

  if (!host || !apiKey || !instanceId) {
    return { connected: false, label: "Não configurado" };
  }

  try {
    const response = await fetch(
      `${host}/v1/instance/status-instance?instanceId=${encodeURIComponent(instanceId)}`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
      },
    );

    if (!response.ok) {
      return {
        connected: false,
        label: `Erro ${response.status}`,
      };
    }

    const bodyText = await response.text();
    let resData: {
      connected?: boolean;
      status?: string;
      phone?: string;
      name?: string;
      error?: string;
    } = {};
    try {
      resData = JSON.parse(bodyText);
    } catch {
      resData = {};
    }

    if (resData.error) {
      return { connected: false, label: "Erro na instância" };
    }

    if (resData.connected) {
      return {
        connected: true,
        label: resData.phone ? `Conectado (${resData.phone})` : "Conectado",
        phone: resData.phone || null,
      };
    }

    return { connected: false, label: resData.status || "Desconectado" };
  } catch (err) {
    console.error("Erro ao verificar status W-API:", err);
    return { connected: false, label: "Indisponível" };
  }
}

export const getIntegrationStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const settings = await getSettings();
    const [google, whatsapp] = await Promise.all([
      checkGoogleStatus(settings),
      checkWhatsAppStatus(settings),
    ]);
    return { google, whatsapp };
  });
