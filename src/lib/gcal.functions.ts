import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_calendar/calendar/v3";

function authHeaders() {
  const lovableKey = process.env.LOVABLE_API_KEY;
  const connectorKey = process.env.GOOGLE_CALENDAR_API_KEY;
  if (!lovableKey || !connectorKey) {
    throw new Error(
      "Google Agenda não conectada. Conecte o conector Google Calendar nas Configurações do projeto.",
    );
  }
  return {
    Authorization: `Bearer ${lovableKey}`,
    "X-Connection-Api-Key": connectorKey,
    "Content-Type": "application/json",
  } as Record<string, string>;
}

async function getSettings() {
  const { data, error } = await supabaseAdmin
    .from("clinic_settings")
    .select("*")
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

function resolveGoogleCredentials(settings?: Record<string, any> | null) {
  const envId = process.env.GMAIL_CLIENT_ID || process.env.GOOGLE_OAUTH_CLIENT_ID;
  const envSecret = process.env.GMAIL_CLIENT_SECRET || process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  
  const defaultId = "40294989754-1gr491epsf4bgv7dnblbjs9boan5cgno.apps.googleusercontent.com";
  const defaultSecret = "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";

  let clientId = settings?.gmail_client_id;
  if (!clientId || clientId.includes("ruk67k3d2tc8e2te3")) {
    clientId = envId || defaultId;
  }

  let clientSecret = settings?.gmail_client_secret;
  if (!clientSecret) {
    clientSecret = envSecret || defaultSecret;
  }

  return { clientId, clientSecret };
}

async function getValidGmailAccessToken(settings: {
  id: string;
  gmail_access_token: string | null;
  gmail_refresh_token: string | null;
  gmail_token_expires_at: string | null;
  gmail_client_id: string | null;
  gmail_client_secret: string | null;
}) {
  if (!settings.gmail_refresh_token) {
    throw new Error("Gmail não está autenticado (refresh token ausente).");
  }

  const expiresAt = settings.gmail_token_expires_at
    ? new Date(settings.gmail_token_expires_at).getTime()
    : 0;

  // Refresh if less than 5 minutes (300,000 ms) remains, or if already expired
  if (expiresAt - Date.now() < 300000) {
    const { clientId, clientSecret } = resolveGoogleCredentials(settings);
    if (!clientId || !clientSecret) {
      throw new Error(
        "Variáveis GMAIL_CLIENT_ID ou GMAIL_CLIENT_SECRET não configuradas no ambiente nem nas configurações.",
      );
    }

    const params = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: settings.gmail_refresh_token,
      grant_type: "refresh_token",
    });

    const resp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });

    const tokenData = await resp.json();
    if (!resp.ok) {
      throw new Error(
        tokenData.error_description || `OAuth refresh failed: ${JSON.stringify(tokenData)}`,
      );
    }

    const newAccessToken = tokenData.access_token;
    const newExpiresAt = new Date(Date.now() + tokenData.expires_in * 1000).toISOString();

    const { error } = await supabaseAdmin
      .from("clinic_settings")
      .update({
        gmail_access_token: newAccessToken,
        gmail_token_expires_at: newExpiresAt,
      })
      .eq("id", settings.id);

    if (error) {
      throw new Error("Falha ao salvar o novo token de acesso: " + error.message);
    }

    return newAccessToken;
  }

  return settings.gmail_access_token;
}

async function getGoogleClientConfig() {
  const settings = await getSettings();
  if (settings?.gmail_connected && settings.gmail_refresh_token) {
    const accessToken = await getValidGmailAccessToken(settings);
    return {
      baseUrl: "https://www.googleapis.com/calendar/v3",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
    };
  } else {
    return {
      baseUrl: GATEWAY_URL,
      headers: authHeaders(),
    };
  }
}

async function gfetch(path: string, init: RequestInit = {}) {
  const { baseUrl, headers } = await getGoogleClientConfig();
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
  });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    /* leave as text */
  }
  if (!res.ok) {
    const msg =
      (body as { error?: { message?: string } } | null)?.error?.message ??
      (typeof body === "string" ? body : JSON.stringify(body));
    throw new Error(`Google Calendar ${res.status}: ${msg}`);
  }
  return body as Record<string, unknown>;
}

export const listGoogleCalendars = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    try {
      const data = await gfetch("/users/me/calendarList");
      const items = (data.items as Array<{ id: string; summary: string; primary?: boolean }>) || [];
      return { ok: true, calendars: items };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

export const testGoogleCalendar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { calendarId?: string }) =>
    z.object({ calendarId: z.string().optional() }).parse(input),
  )
  .handler(async ({ data: inputData }) => {
    const settings = await getSettings();
    if (!settings?.google_calendar_enabled) {
      return { ok: false, message: "Sincronização desativada nas configurações." };
    }
    const calId = inputData.calendarId?.trim() || settings.google_calendar_id?.trim() || "primary";
    const started = Date.now();
    const data = (await gfetch(`/calendars/${encodeURIComponent(calId)}`)) as {
      summary?: string;
      id?: string;
    };
    return { ok: true, id: data.id, summary: data.summary, durationMs: Date.now() - started };
  });

export const getGmailAuthUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { redirectUri?: string }) =>
    z.object({ redirectUri: z.string().optional() }).parse(input),
  )
  .handler(async ({ data: inputData }) => {
    const settings = await getSettings();
    const { clientId } = resolveGoogleCredentials(settings);
    const redirectUri = inputData.redirectUri || process.env.GMAIL_REDIRECT_URI;
    if (!clientId || !redirectUri) {
      throw new Error("GMAIL_CLIENT_ID ou GMAIL_REDIRECT_URI não configurados.");
    }
    const scope = encodeURIComponent(
      "https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/contacts https://www.googleapis.com/auth/contacts.other.readonly",
    );
    const state = crypto.randomUUID();
    const url = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(
      redirectUri,
    )}&response_type=code&scope=${scope}&access_type=offline&state=${state}&prompt=select_account%20consent`;
    return { url };
  });

export const exchangeGmailCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { code: string; redirectUri?: string }) =>
    z
      .object({
        code: z.string().nonempty(),
        redirectUri: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const settings = await getSettings();
    const { clientId, clientSecret } = resolveGoogleCredentials(settings);
    const redirectUri = data.redirectUri || process.env.GMAIL_REDIRECT_URI;
    if (!clientId || !clientSecret || !redirectUri) {
      throw new Error(
        "GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET ou GMAIL_REDIRECT_URI não configurados.",
      );
    }
    const params = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code: data.code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
    });
    const resp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    const tokenData = await resp.json();
    if (!resp.ok) throw new Error(tokenData.error_description || "OAuth token exchange failed");

    let userEmail: string | null = null;
    try {
      const infoResp = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (infoResp.ok) {
        const info = await infoResp.json();
        userEmail = info.email || null;
      }
    } catch (err) {
      console.error("Failed to fetch Google user email:", err);
    }

    // Store tokens in clinic_settings
    if (!settings) throw new Error("Configurações não encontradas.");
    const { error } = await supabaseAdmin
      .from("clinic_settings")
      .update({
        gmail_access_token: tokenData.access_token,
        gmail_refresh_token: tokenData.refresh_token,
        gmail_token_expires_at: new Date(Date.now() + tokenData.expires_in * 1000).toISOString(),
        gmail_connected: true,
        gmail_email: userEmail,
      })
      .eq("id", settings.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const disconnectGmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const settings = await getSettings();
    if (!settings) throw new Error("Configurações não encontradas.");

    const { error } = await supabaseAdmin
      .from("clinic_settings")
      .update({
        gmail_access_token: null,
        gmail_refresh_token: null,
        gmail_token_expires_at: null,
        gmail_connected: false,
        gmail_email: null,
      })
      .eq("id", settings.id);

    if (error) throw new Error(error.message);
    return { ok: true };
  });

async function buildEventBody(appointmentId: string) {
  const { data: appt, error } = await supabaseAdmin
    .from("appointments")
    .select(
      "id, scheduled_at, duration_minutes, status, notes, google_event_id, patients(nome, telefone), service_types(nome)",
    )
    .eq("id", appointmentId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!appt) throw new Error("Agendamento não encontrado");

  const patient = appt.patients as { nome?: string; telefone?: string | null } | null;
  const service = appt.service_types as { nome?: string } | null;
  const start = new Date(appt.scheduled_at);
  const end = new Date(start.getTime() + (appt.duration_minutes ?? 20) * 60_000);
  const summary = `${patient?.nome ?? "Paciente"}${service?.nome ? ` — ${service.nome}` : ""}`;
  const descriptionLines = [
    service?.nome ? `Serviço: ${service.nome}` : null,
    patient?.telefone ? `Telefone: ${patient.telefone}` : null,
    `Status: ${appt.status}`,
    appt.notes ? `Observações: ${appt.notes}` : null,
  ].filter(Boolean);

  return {
    appt,
    body: {
      summary,
      description: descriptionLines.join("\n"),
      start: { dateTime: start.toISOString() },
      end: { dateTime: end.toISOString() },
      status: appt.status === "cancelado" ? "cancelled" : "confirmed",
    },
  };
}

export const syncAppointmentToCalendar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { appointmentId: string }) =>
    z.object({ appointmentId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data }) => {
    const settings = await getSettings();
    if (!settings?.google_calendar_enabled) {
      return { synced: false, reason: "disabled" as const };
    }
    const calId = settings.google_calendar_id?.trim() || "primary";
    const { appt, body } = await buildEventBody(data.appointmentId);
    const eventId = (appt as { google_event_id?: string | null }).google_event_id;

    let result: { id?: string };
    if (eventId) {
      result = (await gfetch(
        `/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(eventId)}`,
        { method: "PATCH", body: JSON.stringify(body) },
      )) as { id?: string };
    } else {
      result = (await gfetch(`/calendars/${encodeURIComponent(calId)}/events`, {
        method: "POST",
        body: JSON.stringify(body),
      })) as { id?: string };
      if (result.id) {
        await supabaseAdmin
          .from("appointments")
          .update({ google_event_id: result.id })
          .eq("id", data.appointmentId);
      }
    }
    return { synced: true, eventId: result.id ?? eventId ?? null };
  });

export const deleteCalendarEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { appointmentId: string }) =>
    z.object({ appointmentId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data }) => {
    const settings = await getSettings();
    if (!settings?.google_calendar_enabled) return { deleted: false, reason: "disabled" as const };
    const calId = settings.google_calendar_id?.trim() || "primary";
    const { data: appt } = await supabaseAdmin
      .from("appointments")
      .select("google_event_id")
      .eq("id", data.appointmentId)
      .maybeSingle();
    const eventId = appt?.google_event_id;
    if (!eventId) return { deleted: false, reason: "no_event" as const };

    const { baseUrl, headers } = await getGoogleClientConfig();
    const res = await fetch(
      `${baseUrl}/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(eventId)}`,
      { method: "DELETE", headers },
    );
    if (!res.ok && res.status !== 404 && res.status !== 410) {
      throw new Error(`Google Calendar ${res.status}: ${await res.text()}`);
    }
    return { deleted: true };
  });

interface CalendarEvent {
  summary?: string;
  description?: string;
  attendees?: Array<{ email?: string; self?: boolean }>;
}

const MAX_GOOGLE_CONTACTS = 100000;
const GOOGLE_PAGE_SIZE = 1000;
const MAX_GOOGLE_PAGES = Math.ceil(MAX_GOOGLE_CONTACTS / GOOGLE_PAGE_SIZE);

async function getGoogleContacts(accessToken: string) {
  type Contact = {
    resourceName?: string;
    names?: Array<{ displayName?: string }>;
    phoneNumbers?: Array<{ value?: string }>;
    emailAddresses?: Array<{ value?: string }>;
  };

  const handleError = async (res: Response, label: string) => {
    const errorBody = await res.text();
    console.error(`Failed to fetch ${label}:`, errorBody);
    if (res.status === 403 && errorBody.includes("SERVICE_DISABLED")) {
      const projectNumber = errorBody.match(/projects\/(\d+)/)?.[1];
      throw new Error(
        `O Google informa que a People API está desativada no projeto OAuth${projectNumber ? ` ${projectNumber}` : ""}. Verifique se ela foi ativada no mesmo projeto do Client ID usado pelo aplicativo; se acabou de ativar, aguarde de 5 a 10 minutos e tente novamente.`,
      );
    }
    if (res.status === 403 && errorBody.includes("ACCESS_TOKEN_SCOPE_INSUFFICIENT")) {
      throw new Error(
        "A conta Google conectada não concedeu permissão para ler contatos. Desconecte, conecte novamente e aceite todas as permissões solicitadas.",
      );
    }
    throw new Error(`${label} ${res.status}: ${errorBody}`);
  };

  // Paginação genérica: percorre TODAS as páginas até o limite de 100.000 contatos
  const fetchAllPages = async (
    label: string,
    endpoint: string,
    params: Record<string, string>,
    listKey: "connections" | "otherContacts",
  ): Promise<Contact[]> => {
    const collected: Contact[] = [];
    let pageToken: string | undefined;
    let pages = 0;

    do {
      const url = new URL(endpoint);
      for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
      url.searchParams.set("pageSize", String(GOOGLE_PAGE_SIZE));
      if (pageToken) url.searchParams.set("pageToken", pageToken);

      const res = await fetch(url.toString(), {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
      });
      if (!res.ok) await handleError(res, label);

      const data = (await res.json()) as Record<string, unknown> & { nextPageToken?: string };
      const items = (data[listKey] as Contact[] | undefined) || [];
      collected.push(...items);
      pageToken = data.nextPageToken;
      pages += 1;

      if (collected.length >= MAX_GOOGLE_CONTACTS || pages >= MAX_GOOGLE_PAGES) break;
    } while (pageToken);

    console.log(`${label}: ${collected.length} contatos em ${pages} página(s)`);
    return collected;
  };

  const connections = await fetchAllPages(
    "Google Contacts",
    "https://people.googleapis.com/v1/people/me/connections",
    {
      personFields: "names,phoneNumbers,emailAddresses",
      // Inclui contatos pessoais, perfis e contatos do domínio (Workspace)
      sources: "READ_SOURCE_TYPE_CONTACT",
    },
    "connections",
  );

  const otherContacts = await fetchAllPages(
    "Outros contatos do Google",
    "https://people.googleapis.com/v1/otherContacts",
    {
      readMask: "names,phoneNumbers,emailAddresses",
      sources: "READ_SOURCE_TYPE_CONTACT",
    },
    "otherContacts",
  );

  // Remove repetições entre as duas origens pelo resourceName
  const seen = new Set<string>();
  const all: Contact[] = [];
  for (const c of [...connections, ...otherContacts]) {
    const key = c.resourceName ?? "";
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    all.push(c);
    if (all.length >= MAX_GOOGLE_CONTACTS) break;
  }

  console.log(`Google contacts carregados: ${all.length}`);
  return all;
}



async function createGoogleContact(
  accessToken: string,
  patient: { nome: string; telefone: string | null; email: string | null },
) {
  try {
    const body: Record<string, unknown> = {
      names: [{ givenName: patient.nome }],
    };
    if (patient.telefone) {
      body.phoneNumbers = [{ value: patient.telefone }];
    }
    if (patient.email) {
      body.emailAddresses = [{ value: patient.email }];
    }

    const res = await fetch("https://people.googleapis.com/v1/people:createContact", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text();
      console.error(
        `Failed to create contact for ${patient.nome} in Google: ${res.status} ${text}`,
      );
    } else {
      console.log(`Successfully created contact for ${patient.nome} in Google`);
    }
  } catch (err) {
    console.error(`Error creating Google Contact for ${patient.nome}:`, err);
  }
}

/** Garante o convênio padrão "Sem convênio" e retorna o id */
async function getSemConvenioId(): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("convenios")
    .select("id")
    .ilike("nome", "sem conv%")
    .limit(1)
    .maybeSingle();
  if (data?.id) return data.id;

  const { data: created } = await supabaseAdmin
    .from("convenios")
    .insert({ nome: "Sem convênio", ativo: true } as never)
    .select("id")
    .maybeSingle();
  return created?.id ?? null;
}

export const syncGoogleCalendarPatients = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const settings = await getSettings();
    if (!settings?.google_calendar_enabled && !settings?.gmail_connected) {
      return { success: false, reason: "disabled" as const, count: 0 };
    }

    // Load existing patients to avoid duplicates (paginado: o Data API limita a 1000 por consulta)
    type ExistingPatient = { id: string; nome: string; telefone: string | null; email: string | null };
    const existingPatients: ExistingPatient[] = [];
    const PAGE = 1000;
    for (let offset = 0; ; offset += PAGE) {
      const { data: chunk, error: pErr } = await supabaseAdmin
        .from("patients")
        .select("id, nome, telefone, email")
        .order("created_at", { ascending: true })
        .range(offset, offset + PAGE - 1);
      if (pErr) throw new Error(pErr.message);
      if (!chunk?.length) break;
      existingPatients.push(...(chunk as ExistingPatient[]));
      if (chunk.length < PAGE) break;
    }


    // Convênio padrão para pacientes importados do Google
    const semConvenioId = await getSemConvenioId();

    const newPatients: {
      nome: string;
      telefone: string | null;
      email: string | null;
      convenio_id: string | null;
    }[] = [];
    const updates: { id: string; telefone?: string | null; email?: string | null }[] = [];

    // Helper to normalize phone (compara pelos últimos 8 dígitos, ignora DDI/DDI/9º dígito)
    const normalizePhone = (p: string | null | undefined) => {
      const digits = p ? p.replace(/\D/g, "") : "";
      return digits.length >= 8 ? digits.slice(-8) : digits;
    };

    // Helper to normalize email
    const normalizeEmail = (e: string | null | undefined) => (e ? e.toLowerCase().trim() : "");

    // Helper to normalize name (sem acentos, sem espaços duplicados, minúsculo)
    const normalizeName = (n: string | null | undefined) =>
      (n ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    // Helper to parse phone number
    const extractPhone = (text: string): string | null => {
      const match = text.match(/(?:\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4}/);
      return match ? match[0].trim() : null;
    };

    // Helper to parse email
    const extractEmail = (text: string): string | null => {
      const match = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      return match ? match[0].trim().toLowerCase() : null;
    };

    // Registra um contato vindo do Google, evitando duplicidade por nome, telefone ou e-mail
    const registerIncoming = (name: string, phone: string | null, email: string | null) => {
      const nName = normalizeName(name);
      
      const nEmail = normalizeEmail(email);
      if (!nName) return;

      // Considera duplicado apenas quando o nome coincide (telefone pode ser compartilhado
      // entre familiares) ou quando o e-mail é idêntico.
      const matches = (p: { nome: string; telefone: string | null; email: string | null }) =>
        normalizeName(p.nome) === nName ||
        (!!nEmail && normalizeEmail(p.email) === nEmail);


      const matchedPatient = existingPatients.find(matches);

      if (matchedPatient) {
        const needsPhoneUpdate = !!phone && !normalizePhone(matchedPatient.telefone);
        const needsEmailUpdate = !!email && !normalizeEmail(matchedPatient.email);
        if (needsPhoneUpdate || needsEmailUpdate) {
          const updateObj: { telefone?: string; email?: string } = {};
          if (needsPhoneUpdate && phone) {
            updateObj.telefone = phone;
            matchedPatient.telefone = phone;
          }
          if (needsEmailUpdate && email) {
            updateObj.email = email;
            matchedPatient.email = email;
          }
          updates.push({ id: matchedPatient.id, ...updateObj });
        }
        return;
      }

      // Já capturado nesta mesma execução?
      const pending = newPatients.find(matches);
      if (pending) {
        if (!pending.telefone && phone) pending.telefone = phone;
        if (!pending.email && email) pending.email = email;
        return;
      }

      newPatients.push({ nome: name.trim(), telefone: phone, email, convenio_id: semConvenioId });
    };


    // 1. Sync Calendar Events if calendar is enabled
    if (settings?.google_calendar_enabled) {
      try {
        const calId =
          settings.google_contacts_calendar_id?.trim() ||
          settings.google_calendar_id?.trim() ||
          "primary";

        // Fetch last 250 events
        const timeMin = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(); // last 30 days
        const res = (await gfetch(
          `/calendars/${encodeURIComponent(calId)}/events?maxResults=250&singleEvents=true&timeMin=${encodeURIComponent(timeMin)}`,
        )) as { items?: CalendarEvent[] };
        const events = res.items || [];

        for (const event of events) {
          const summary = event.summary?.trim();
          if (!summary) continue;

          // Clean name from summary (e.g., "Maria Silva - Consulta" or "Consulta: Joao Souza")
          let name = summary;
          const separators = [" - ", " – ", " — ", " : ", ": ", " | ", "| "];
          for (const sep of separators) {
            if (name.includes(sep)) {
              const parts = name.split(sep);
              // Pick the part that is not "consulta", "retorno", "exame", etc.
              const part1Clean = parts[0].trim().toLowerCase();
              const isService = ["consulta", "retorno", "exame", "agendado", "bloqueado"].some(
                (s) => part1Clean.includes(s),
              );
              name = isService ? parts[1] : parts[0];
              break;
            }
          }

          name = name.trim();
          if (!name || name.length < 2) continue;

          // Check if it's just a service name or blocked time
          const isBlacklisted = [
            "consulta",
            "retorno",
            "exame",
            "bloqueado",
            "almoço",
            "particular",
            "unimed",
            "bradesco",
          ].some((s) => name.toLowerCase().includes(s));
          if (isBlacklisted && name.split(" ").length === 1) continue;

          const phone = extractPhone(event.description || "") || extractPhone(summary);
          let email = extractEmail(event.description || "");
          if (!email && event.attendees) {
            const attendee = event.attendees.find(
              (a) => !a.self && a.email && !a.email.includes("lovable.dev"),
            );
            if (attendee && attendee.email) email = attendee.email.toLowerCase().trim();
          }

          registerIncoming(name, phone, email);

        }
      } catch (err) {
        console.error("Error syncing Google Calendar events:", err);
      }
    }

    // 2. Sync Google Contacts if Gmail is connected (busca única, reutilizada no push)
    let googleContacts: Awaited<ReturnType<typeof getGoogleContacts>> = [];
    let gmailAccessToken: string | null = null;
    let contactsError: string | null = null;
    if (settings?.gmail_connected && settings.gmail_refresh_token) {
      try {
        const token = await getValidGmailAccessToken(settings);
        gmailAccessToken = token;
        googleContacts = await getGoogleContacts(token);

        for (const contact of googleContacts) {
          const name = contact.names?.[0]?.displayName?.trim();
          if (!name || name.length < 2) continue;

          const phone = contact.phoneNumbers?.[0]?.value || null;
          const email = contact.emailAddresses?.[0]?.value?.toLowerCase().trim() || null;

          registerIncoming(name, phone, email);
        }
      } catch (cErr) {
        console.error("Error syncing Google Contacts:", cErr);
        contactsError = cErr instanceof Error ? cErr.message : String(cErr);
      }
    }

    if (contactsError) {
      return {
        success: false,
        reason: "contacts_error" as const,
        error: contactsError,
        count: 0,
        googleCreatedCount: 0,
        mergedCount: 0,
      };
    }

    // Perform updates in database
    if (updates.length > 0) {
      for (const upd of updates) {
        const { id, ...data } = upd;
        await supabaseAdmin.from("patients").update(data).eq("id", id);
      }
    }

    // Perform inserts in database
    if (newPatients.length > 0) {
      const { error: insErr } = await supabaseAdmin.from("patients").insert(newPatients as never);
      if (insErr) throw new Error(insErr.message);
    }

    // 3. Validação final: unifica duplicados na mesma execução da sincronização
    const { dedupePatients } = await import("@/lib/patients.server");
    const { merged } = await dedupePatients();

    // 4. Bidirectional sync: envia pacientes ausentes para o Google Contacts
    let createdInGoogleCount = 0;
    if (gmailAccessToken) {
      try {
        // Lista já limpa (sem duplicados) de pacientes
        const { data: allCurrentPatients } = await supabaseAdmin
          .from("patients")
          .select("nome, telefone, email");

        if (allCurrentPatients && allCurrentPatients.length > 0) {
          const googleNames = new Set(
            googleContacts
              .map((c) => normalizeName(c.names?.[0]?.displayName))
              .filter(Boolean),
          );
          const googlePhones = new Set(
            googleContacts
              .flatMap((c) => (c.phoneNumbers || []).map((p) => normalizePhone(p.value)))
              .filter(Boolean),
          );
          const googleEmails = new Set(
            googleContacts
              .flatMap((c) => (c.emailAddresses || []).map((e) => normalizeEmail(e.value)))
              .filter(Boolean),
          );

          const patientsToCreate = allCurrentPatients.filter((p) => {
            const normName = normalizeName(p.nome);
            const normPhone = normalizePhone(p.telefone);
            const normEmail = normalizeEmail(p.email);

            const hasName = !!normName && googleNames.has(normName);
            const hasPhone = !!normPhone && googlePhones.has(normPhone);
            const hasEmail = !!normEmail && googleEmails.has(normEmail);

            return !hasName && !hasPhone && !hasEmail;
          });

          // Envia no máximo 100 contatos por execução para evitar timeout/rate limit
          const toUpload = patientsToCreate.slice(0, 100);
          for (const p of toUpload) {
            await createGoogleContact(gmailAccessToken, p);
            createdInGoogleCount++;
          }
        }
      } catch (gErr) {
        console.error("Error pushing patients to Google Contacts:", gErr);
      }
    }

    return {
      success: true,
      count: newPatients.length,
      googleCreatedCount: createdInGoogleCount,
      mergedCount: merged,
    };
  });

