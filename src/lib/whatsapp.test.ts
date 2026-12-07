import { describe, it, expect } from "vitest";
import {
  hasConfirmButtonVar,
  stripConfirmButtonVar,
  renderTemplate,
  normalizePhone,
  buildWhatsAppLink,
  normalizeWApiHost,
  WAPI_DEFAULT_HOST,
  clinicLocalDateTimeToIso,
  formatClinicDateTimeInput,
  formatAppointmentVars,
  getAutomaticReminderSendAt,
  formatLeadTime,
} from "./whatsapp";

describe("WhatsApp Utilities", () => {
  describe("hasConfirmButtonVar", () => {
    it("should return true if template contains confirm button variable", () => {
      expect(hasConfirmButtonVar("Por favor, clique em {{botao_confirmacao}} para confirmar.")).toBe(true);
      expect(hasConfirmButtonVar("Confirme aqui: {{  botao_confirmacao  }}")).toBe(true);
    });

    it("should return false if template does not contain confirm button variable", () => {
      expect(hasConfirmButtonVar("Olá {{nome_paciente}}, seu agendamento está marcado.")).toBe(false);
    });
  });

  describe("stripConfirmButtonVar", () => {
    it("should remove the confirm button variable and normalize spaces", () => {
      const template = "Olá!\n\n{{botao_confirmacao}}\n\nAté logo.";
      const stripped = stripConfirmButtonVar(template);
      expect(stripped).toBe("Olá!\n\nAté logo.");
    });
  });

  describe("renderTemplate", () => {
    it("should replace template variables with values", () => {
      const body = "Olá {{nome_paciente}}, sua consulta de {{servico}} é dia {{data}} às {{hora}}.";
      const vars = {
        nome_paciente: "Maria",
        servico: "Nutrição",
        data: "10/08/2026",
        hora: "14:00",
      };
      const rendered = renderTemplate(body, vars);
      expect(rendered).toBe("Olá Maria, sua consulta de Nutrição é dia 10/08/2026 às 14:00.");
    });

    it("should preserve placeholders for missing variables", () => {
      const body = "Olá {{nome_paciente}}, sua consulta de {{servico}} está confirmada.";
      const rendered = renderTemplate(body, { nome_paciente: "Pedro" });
      expect(rendered).toBe("Olá Pedro, sua consulta de {{servico}} está confirmada.");
    });
  });

  describe("appointment time", () => {
    it("should keep the scheduled Brasília time in the hora variable", () => {
      const scheduledAt = new Date("2026-08-18T16:26:00.000Z");
      const vars = formatAppointmentVars({
        patientName: "Cleiton",
        scheduledAt,
        clinicName: "Clínica",
      });

      expect(vars.hora).toBe("13:26");
      expect(formatClinicDateTimeInput(scheduledAt)).toBe("2026-08-18T13:26");
      expect(clinicLocalDateTimeToIso("2026-08-18T13:26")).toBe(
        "2026-08-18T16:26:00.000Z",
      );
    });

    it.each([
      [24, "2026-09-19T17:00:00.000Z"],
      [48, "2026-09-18T17:00:00.000Z"],
      [72, "2026-09-17T17:00:00.000Z"],
      [240, "2026-09-10T17:00:00.000Z"],
    ])("should schedule %i hours before the appointment", (hours, expected) => {
      const appointment = "2026-09-20T17:00:00.000Z";
      expect(getAutomaticReminderSendAt(appointment, hours).toISOString()).toBe(expected);
    });

    it("should show the equivalent number of days for complete 24-hour periods", () => {
      expect(formatLeadTime(24)).toBe("24 horas (1 dia)");
      expect(formatLeadTime(240)).toBe("240 horas (10 dias)");
      expect(formatLeadTime(36)).toBe("36 horas");
    });
  });

  describe("normalizePhone", () => {
    it("should format Brazilian numbers with country code", () => {
      expect(normalizePhone("11999998888")).toBe("5511999998888");
      expect(normalizePhone("(11) 99999-8888")).toBe("5511999998888");
    });

    it("should keep country code if already present", () => {
      expect(normalizePhone("5511999998888")).toBe("5511999998888");
      expect(normalizePhone("+55 11 99999-8888")).toBe("5511999998888");
    });

    it("should return empty string for empty inputs", () => {
      expect(normalizePhone("")).toBe("");
      expect(normalizePhone(null)).toBe("");
    });
  });

  describe("buildWhatsAppLink", () => {
    it("should return a valid WhatsApp URL with encoded message", () => {
      const phone = "11999998888";
      const message = "Olá! Teste de envio.";
      const link = buildWhatsAppLink(phone, message);
      expect(link).toBe("https://wa.me/5511999998888?text=Ol%C3%A1!%20Teste%20de%20envio.");
    });
  });

  describe("normalizeWApiHost", () => {
    it("should return default host for empty or invalid urls", () => {
      expect(normalizeWApiHost("")).toBe(WAPI_DEFAULT_HOST);
      expect(normalizeWApiHost("invalid-email@domain.com")).toBe(WAPI_DEFAULT_HOST);
    });

    it("should prepend https if scheme is missing", () => {
      expect(normalizeWApiHost("api.w-api.app")).toBe("https://api.w-api.app");
    });

    it("should strip trailing slashes", () => {
      expect(normalizeWApiHost("https://api.w-api.app///")).toBe("https://api.w-api.app");
    });
  });
});
