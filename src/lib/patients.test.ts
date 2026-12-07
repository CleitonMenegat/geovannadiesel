import { describe, it, expect } from "vitest";
import { normalizeName, normalizePhone, normalizeEmail } from "./patients.server";

describe("Patient Normalization Utilities", () => {
  describe("normalizeName", () => {
    it("should remove accents and lowercase the name", () => {
      expect(normalizeName("João da Silva")).toBe("joao da silva");
      expect(normalizeName("Mário Lermen")).toBe("mario lermen");
      expect(normalizeName("  Cleiton   Menegat  ")).toBe("cleiton menegat");
    });

    it("should handle special characters by replacing with space", () => {
      expect(normalizeName("Ana-Maria")).toBe("ana maria");
      expect(normalizeName("José_Eduardo")).toBe("jose eduardo");
    });

    it("should return empty string for null/undefined/empty input", () => {
      expect(normalizeName(null)).toBe("");
      expect(normalizeName(undefined)).toBe("");
      expect(normalizeName("")).toBe("");
    });
  });

  describe("normalizePhone", () => {
    it("should keep only digits", () => {
      expect(normalizePhone("(11) 99999-8888")).toBe("99998888");
      expect(normalizePhone("5511999998888")).toBe("99998888");
    });

    it("should extract last 8 digits if input is at least 8 digits", () => {
      expect(normalizePhone("999998888")).toBe("99998888");
      expect(normalizePhone("99998888")).toBe("99998888");
    });

    it("should return empty string if input is shorter than 8 digits", () => {
      expect(normalizePhone("1234")).toBe("");
      expect(normalizePhone(null)).toBe("");
    });
  });

  describe("normalizeEmail", () => {
    it("should trim and lowercase email address", () => {
      expect(normalizeEmail(" TESTE@domain.COM ")).toBe("teste@domain.com");
    });

    it("should return empty string for null/undefined", () => {
      expect(normalizeEmail(null)).toBe("");
      expect(normalizeEmail(undefined)).toBe("");
    });
  });
});
