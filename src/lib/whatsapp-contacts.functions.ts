import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

type ContactStatus = 'nao_contatado' | 'enviado' | 'erro' | 'confirmado' | 'cancelado';

type ContactRow = {
  patientId: string;
  name: string;
  phone: string;
  status: ContactStatus;
  lastContactAt: string | null;
  origin: 'manual' | 'automatico' | null;
};

export const getWhatsAppContacts = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { search?: string; status?: ContactStatus | 'all'; page?: number }) =>
    z
      .object({
        search: z.string().max(100).optional().default(''),
        status: z
          .enum(['all', 'nao_contatado', 'enviado', 'erro', 'confirmado', 'cancelado'])
          .optional()
          .default('all'),
        page: z.number().int().min(1).optional().default(1),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const patients: Array<{ id: string; nome: string; telefone: string | null; telefone_2: string | null }> = [];
    const batchSize = 1000;

    for (let from = 0; ; from += batchSize) {
      const { data: batch, error } = await context.supabase
        .from('patients')
        .select('id, nome, telefone, telefone_2')
        .order('nome')
        .range(from, from + batchSize - 1);
      if (error) throw new Error(error.message);
      patients.push(...(batch ?? []));
      if (!batch || batch.length < batchSize) break;
    }

    const latestByPatient = new Map<
      string,
      { sentAt: string; status: ContactStatus; origin: 'manual' | 'automatico' }
    >();

    for (let from = 0; ; from += batchSize) {
      const { data: logs, error } = await context.supabase
        .from('whatsapp_sending_logs')
        .select('sent_at, status, appointments(patient_id, status), whatsapp_sending_profiles(nome)')
        .order('sent_at', { ascending: false })
        .range(from, from + batchSize - 1);
      if (error) throw new Error(error.message);

      for (const log of logs ?? []) {
        const appointment = log.appointments as {
          patient_id: string;
          status: string;
        } | null;
        if (!appointment?.patient_id || latestByPatient.has(appointment.patient_id)) continue;
        const profile = log.whatsapp_sending_profiles as { nome: string } | null;
        const responseStatus =
          appointment.status === 'confirmado' || appointment.status === 'cancelado'
            ? appointment.status
            : null;
        latestByPatient.set(appointment.patient_id, {
          sentAt: log.sent_at,
          status: responseStatus ?? (log.status === 'sucesso' ? 'enviado' : 'erro'),
          origin: profile?.nome === 'Envio manual' ? 'manual' : 'automatico',
        });
      }
      if (!logs || logs.length < batchSize) break;
    }

    const normalizedSearch = data.search.trim().toLocaleLowerCase('pt-BR');
    const digitsSearch = data.search.replace(/\D/g, '');
    const contacts: ContactRow[] = patients
      .map((patient) => {
        const phone = patient.telefone?.trim() || patient.telefone_2?.trim() || '';
        const latest = latestByPatient.get(patient.id);
        return {
          patientId: patient.id,
          name: patient.nome,
          phone,
          status: latest?.status ?? 'nao_contatado',
          lastContactAt: latest?.sentAt ?? null,
          origin: latest?.origin ?? null,
        } satisfies ContactRow;
      })
      .filter((contact) => contact.phone)
      .filter((contact) => {
        if (!normalizedSearch) return true;
        return (
          contact.name.toLocaleLowerCase('pt-BR').includes(normalizedSearch) ||
          (!!digitsSearch && contact.phone.replace(/\D/g, '').includes(digitsSearch))
        );
      })
      .filter((contact) => data.status === 'all' || contact.status === data.status);

    const pageSize = 50;
    const offset = (data.page - 1) * pageSize;
    return {
      contacts: contacts.slice(offset, offset + pageSize),
      total: contacts.length,
      pageSize,
    };
  });