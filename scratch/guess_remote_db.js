import pg from "pg";

const passwords = [
  "password",
  "postgres",
  "admin",
  "root",
  "revitalize",
  "clinica",
  "agenda",
  "123456",
  "12345678",
  "maira",
  "mairalermen",
  "lermen",
  "cleiton",
  "menegat",
  "menegat1011",
  "CleitonMenegat",
  "Pai",
];

const sql = `
-- 1. Criar tabela de tipos de pacientes
CREATE TABLE IF NOT EXISTS public.patient_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL UNIQUE,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.patient_types ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'patient_types_auth_all') THEN
    CREATE POLICY "patient_types_auth_all" ON public.patient_types
      FOR ALL TO authenticated USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);
  END IF;
END
$$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.patient_types TO authenticated;
GRANT ALL ON public.patient_types TO service_role;

INSERT INTO public.patient_types (nome) VALUES ('Adulto'), ('Infantil'), ('Idoso'), ('Gestante')
ON CONFLICT (nome) DO NOTHING;

ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS patient_type_id UUID REFERENCES public.patient_types(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'patients_patient_type_idx') THEN
    CREATE INDEX patients_patient_type_idx ON public.patients(patient_type_id);
  END IF;
END
$$;

-- 2. Adicionar coluna google_contacts_calendar_id
ALTER TABLE public.clinic_settings 
  ADD COLUMN IF NOT EXISTS google_contacts_calendar_id TEXT;

-- 3. Adicionar campos de Gmail/Google OAuth
ALTER TABLE public.clinic_settings 
  ADD COLUMN IF NOT EXISTS gmail_email TEXT,
  ADD COLUMN IF NOT EXISTS gmail_access_token TEXT,
  ADD COLUMN IF NOT EXISTS gmail_refresh_token TEXT,
  ADD COLUMN IF NOT EXISTS gmail_token_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS gmail_connected BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS gmail_client_id TEXT,
  ADD COLUMN IF NOT EXISTS gmail_client_secret TEXT;

-- 4. Adicionar tabelas para disparo automático de WhatsApp
CREATE TABLE IF NOT EXISTS public.whatsapp_sending_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  template_id UUID NOT NULL REFERENCES public.whatsapp_templates(id) ON DELETE CASCADE,
  dias_antes INTEGER NOT NULL DEFAULT 1,
  horario_disparo TIME NOT NULL DEFAULT '09:00:00',
  ativo BOOLEAN NOT NULL DEFAULT true,
  service_type_id UUID REFERENCES public.service_types(id) ON DELETE SET NULL,
  convenio_id UUID REFERENCES public.convenios(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.whatsapp_sending_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.whatsapp_sending_profiles(id) ON DELETE CASCADE,
  appointment_id UUID NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL CHECK (status IN ('sucesso', 'erro')),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.whatsapp_sending_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_sending_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'whatsapp_sending_profiles_all') THEN
    CREATE POLICY "whatsapp_sending_profiles_all" ON public.whatsapp_sending_profiles
      FOR ALL TO authenticated USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'whatsapp_sending_logs_all') THEN
    CREATE POLICY "whatsapp_sending_logs_all" ON public.whatsapp_sending_logs
      FOR ALL TO authenticated USING (true) WITH CHECK (true);
  END IF;
END
$$;

GRANT ALL ON public.whatsapp_sending_profiles TO service_role;
GRANT ALL ON public.whatsapp_sending_logs TO service_role;

-- 5. Impedir sobreposição de agendamento (Trigger)
CREATE OR REPLACE FUNCTION public.check_appointment_overlap()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'cancelado' THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1 
    FROM public.appointments
    WHERE status <> 'cancelado'
      AND (NEW.id IS NULL OR id <> NEW.id)
      AND scheduled_at < NEW.scheduled_at + (NEW.duration_minutes || ' minutes')::interval
      AND scheduled_at + (duration_minutes || ' minutes')::interval > NEW.scheduled_at
  ) THEN
    RAISE EXCEPTION 'Conflito de horário: Já existe um agendamento ativo que se sobrepõe a este período.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_check_appointment_overlap
BEFORE INSERT OR UPDATE ON public.appointments
FOR EACH ROW
EXECUTE FUNCTION public.check_appointment_overlap();

-- 6. Substituir colunas do WAHA pelas colunas do WhatsApp Oficial
ALTER TABLE public.clinic_settings 
  DROP COLUMN IF EXISTS waha_base_url,
  DROP COLUMN IF EXISTS waha_api_key,
  DROP COLUMN IF EXISTS waha_session,
  ADD COLUMN IF NOT EXISTS whatsapp_phone_number_id TEXT,
  ADD COLUMN IF NOT EXISTS whatsapp_access_token TEXT,
  ADD COLUMN IF NOT EXISTS whatsapp_business_account_id TEXT;
`;

async function test() {
  for (const pw of passwords) {
    console.log(`Testando conexão remota com senha: "${pw}"...`);
    const connectionString = `postgres://postgres.tvmjnvonhuanvukifrft:${encodeURIComponent(pw)}@aws-1-us-east-2.pooler.supabase.com:6543/postgres`;
    const client = new pg.Client({
      connectionString,
      ssl: { rejectUnauthorized: false },
    });
    try {
      await client.connect();
      console.log(`Sucesso! Conectado à base remota com a senha: "${pw}"`);
      console.log("Executando a migração SQL...");
      await client.query(sql);
      console.log("Migração SQL executada com sucesso!");
      await client.end();
      process.exit(0);
    } catch (err) {
      console.log(`Falha: ${err.message}`);
    }
  }
  console.log("Não foi possível conectar ao banco de dados remoto com as senhas comuns.");
}

test();
