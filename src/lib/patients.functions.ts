import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Localiza pacientes duplicados (mesmo nome e telefone),
 * mantém o registro mais antigo, migra os agendamentos e remove as cópias.
 */
export const removeDuplicatePatients = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { dedupePatients } = await import("@/lib/patients.server");
    const { merged } = await dedupePatients();
    return { success: true, merged };
  });
