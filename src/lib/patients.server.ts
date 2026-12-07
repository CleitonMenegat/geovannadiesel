import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const normalizeName = (n: string | null | undefined) =>
  (n ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const normalizePhone = (p: string | null | undefined) => {
  const digits = p ? p.replace(/\D/g, "") : "";
  return digits.length >= 8 ? digits.slice(-8) : "";
};

export const normalizeEmail = (e: string | null | undefined) => (e ? e.toLowerCase().trim() : "");

/**
 * Unifica pacientes duplicados (mesmo nome + telefone), mantendo o registro
 * mais antigo, enriquecendo os dados faltantes e migrando os agendamentos.
 */
export async function dedupePatients(): Promise<{ merged: number }> {
  const { data: patients, error } = await supabaseAdmin
    .from("patients")
    .select("id, nome, telefone, telefone_2, email, observacoes, created_at")
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  if (!patients?.length) return { merged: 0 };

  const byNamePhone = new Map<string, string>();
  const canonical = new Map<string, (typeof patients)[number]>();
  const duplicates: { dupId: string; keepId: string }[] = [];

  for (const p of patients) {
    const nName = normalizeName(p.nome);
    const nPhone = normalizePhone(p.telefone) || normalizePhone(p.telefone_2);
    const key = nName ? `${nName}|${nPhone}` : "";
    const keepId = key ? byNamePhone.get(key) : undefined;

    if (keepId && keepId !== p.id) {
      duplicates.push({ dupId: p.id, keepId });
      const keep = canonical.get(keepId);
      if (keep) {
        const patch: { telefone?: string; email?: string } = {};
        if (!keep.telefone && p.telefone) patch.telefone = p.telefone;
        if (!keep.email && p.email) patch.email = p.email;
        if (Object.keys(patch).length > 0) {
          await supabaseAdmin.from("patients").update(patch).eq("id", keepId);
          if (patch.telefone) keep.telefone = patch.telefone;
          if (patch.email) keep.email = patch.email;
        }
      }
      continue;
    }

    canonical.set(p.id, p);
    if (key && !byNamePhone.has(key)) byNamePhone.set(key, p.id);
  }

  for (const { dupId, keepId } of duplicates) {
    await supabaseAdmin.from("appointments").update({ patient_id: keepId }).eq("patient_id", dupId);
    await supabaseAdmin.from("patients").delete().eq("id", dupId);
  }

  return { merged: duplicates.length };
}
