
export interface TemplateVars {
  nome_paciente?: string;
  data?: string;
  hora?: string;
  servico?: string;
  convenio?: string;
  clinica?: string;
  link_confirmacao?: string;
  botao_confirmacao?: string;
}

export const TEMPLATE_VARIABLES = [
  "nome_paciente",
  "data",
  "hora",
  "servico",
  "convenio",
  "clinica",
  "link_confirmacao",
  "botao_confirmacao",
] as const;

export const CONFIRM_BUTTON_VAR = "botao_confirmacao";
export const CONFIRM_BUTTON_LABEL = "Confirmar presença";

// Indica se o template pede o botão interativo de confirmação
export function hasConfirmButtonVar(body: string): boolean {
  return new RegExp(`\\{\\{\\s*${CONFIRM_BUTTON_VAR}\\s*\\}\\}`).test(body);
}

// Remove a variável do texto (o botão é anexado pela W-API, não faz parte do corpo)
export function stripConfirmButtonVar(text: string): string {
  return text
    .replace(new RegExp(`\\{\\{\\s*${CONFIRM_BUTTON_VAR}\\s*\\}\\}`, "g"), "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function renderTemplate(body: string, vars: TemplateVars): string {
  return body.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const v = vars[key as keyof TemplateVars];
    return v !== undefined && v !== null ? String(v) : `{{${key}}}`;
  });
}


export function normalizePhone(phone: string | null | undefined): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  // If starts with 55 keep, else assume Brazilian number and prepend 55
  if (digits.startsWith("55")) return digits;
  return `55${digits}`;
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const normalized = normalizePhone(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export const CLINIC_TIME_ZONE = "America/Sao_Paulo";

export const HOURS_PER_DAY = 24;

// Calcula o instante exato do disparo a partir do horário real do atendimento.
export function getAutomaticReminderSendAt(
  scheduledAt: string | Date,
  leadHours: number,
): Date {
  const appointmentTime = scheduledAt instanceof Date ? scheduledAt.getTime() : new Date(scheduledAt).getTime();
  return new Date(appointmentTime - leadHours * 60 * 60 * 1000);
}

export function formatLeadTime(leadHours: number): string {
  if (leadHours % HOURS_PER_DAY === 0) {
    const days = leadHours / HOURS_PER_DAY;
    return `${leadHours} horas (${days} ${days === 1 ? "dia" : "dias"})`;
  }
  return `${leadHours} horas`;
}

// Formata data/hora sempre no fuso da clínica (evita hora errada quando roda no servidor em UTC)
export function formatInClinicTZ(date: Date, kind: "date" | "time"): string {
  const opts: Intl.DateTimeFormatOptions =
    kind === "date"
      ? { day: "2-digit", month: "2-digit", year: "numeric", timeZone: CLINIC_TIME_ZONE }
      : {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          hourCycle: "h23",
          timeZone: CLINIC_TIME_ZONE,
        };
  return new Intl.DateTimeFormat("pt-BR", opts).format(date);
}

// Converte a data/hora informada na clínica (Brasília) para o instante UTC salvo no banco.
export function clinicLocalDateTimeToIso(value: string): string {
  const match = value.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2})?$/);
  if (!match) return new Date(value).toISOString();
  return new Date(`${match[1]}T${match[2]}:00-03:00`).toISOString();
}

// Gera o valor de datetime-local sempre no fuso da clínica, não no fuso do navegador.
export function formatClinicDateTimeInput(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    hourCycle: "h23",
    timeZone: CLINIC_TIME_ZONE,
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

export function formatAppointmentVars(args: {
  patientName: string;
  scheduledAt: Date;
  serviceName?: string | null;
  convenioName?: string | null;
  clinicName: string;
  confirmationToken?: string | null;
  baseUrl?: string;
}): TemplateVars {
  const link = args.confirmationToken
    ? `${args.baseUrl ?? (typeof window !== "undefined" ? window.location.origin : "")}/confirmar/${args.confirmationToken}`
    : "";
  return {
    nome_paciente: args.patientName,
    data: formatInClinicTZ(args.scheduledAt, "date"),
    hora: formatInClinicTZ(args.scheduledAt, "time"),
    servico: args.serviceName ?? "consulta",
    convenio: args.convenioName ?? "",
    clinica: args.clinicName,
    link_confirmacao: link,
  };
}

export const WAPI_DEFAULT_HOST = "https://api.w-api.app";

// Normaliza o host da W-API, ignorando valores inválidos (ex.: e-mail colado no campo)
export function normalizeWApiHost(url: string | null | undefined): string {
  const raw = (url || "").trim().replace(/\/+$/, "");
  if (!raw) return WAPI_DEFAULT_HOST;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.username || parsed.password || !parsed.hostname.includes(".")) {
      return WAPI_DEFAULT_HOST;
    }
    return withScheme.replace(/\/+$/, "");
  } catch {
    return WAPI_DEFAULT_HOST;
  }
}
