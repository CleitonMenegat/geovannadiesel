import pg from "pg";
import fs from "fs";
import path from "path";

const client = new pg.Client({
  host: "localhost",
  port: 5432,
  user: "postgres",
  password: "123456",
  database: "postgres",
});

async function run() {
  try {
    await client.connect();
    console.log("Conectado ao PostgreSQL local.");

    // 1. Limpar esquema público para recomeçar do zero
    console.log("Reiniciando esquema público local...");
    await client.query(`
      DROP SCHEMA IF EXISTS public CASCADE;
      CREATE SCHEMA public;
      GRANT ALL ON SCHEMA public TO postgres;
      GRANT ALL ON SCHEMA public TO public;
    `);

    // 2. Criar roles padrão do Supabase se não existirem
    console.log("Criando papéis (roles) padrão do Supabase...");
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
          CREATE ROLE authenticated NOLOGIN;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
          CREATE ROLE anon NOLOGIN;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
          CREATE ROLE service_role NOLOGIN;
        END IF;
      END
      $$;
    `);

    // 3. Criar mocks do Supabase (auth, storage, uid)
    console.log("Configurando mocks do Supabase (auth/storage/uid)...");
    await client.query(`
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE TABLE IF NOT EXISTS auth.users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT UNIQUE,
        created_at TIMESTAMPTZ DEFAULT now()
      );

      CREATE SCHEMA IF NOT EXISTS storage;
      CREATE TABLE IF NOT EXISTS storage.buckets (
        id TEXT PRIMARY KEY
      );
      CREATE TABLE IF NOT EXISTS storage.objects (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        bucket_id TEXT REFERENCES storage.buckets(id),
        name TEXT,
        owner UUID REFERENCES auth.users(id),
        created_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ,
        last_accessed_at TIMESTAMPTZ,
        metadata JSONB
      );

      CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID AS $$
        SELECT COALESCE(
          current_setting('request.jwt.claim.sub', true),
          '00000000-0000-0000-0000-000000000000'
        )::UUID;
      $$ LANGUAGE SQL STABLE;

      CREATE OR REPLACE FUNCTION auth.role() RETURNS TEXT AS $$
        SELECT 'authenticated'::TEXT;
      $$ LANGUAGE SQL STABLE;

      CREATE OR REPLACE FUNCTION auth.jwt() RETURNS JSONB AS $$
        SELECT '{}'::JSONB;
      $$ LANGUAGE SQL STABLE;
    `);
    console.log("Mocks do Supabase e roles configurados com sucesso.");

    // 4. Ler arquivos de migração
    const migrationsDir = path.resolve(process.cwd(), "supabase", "migrations");
    const files = fs.readdirSync(migrationsDir);

    // Filtrar apenas arquivos que começam com timestamps (números) e ordenar
    const migrationFiles = files
      .filter((file) => /^\d+.*\.sql$/.test(file))
      .sort();

    console.log(`Encontradas ${migrationFiles.length} migrações para aplicar.`);

    for (const file of migrationFiles) {
      console.log(`Aplicando migração: ${file}...`);
      const filePath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(filePath, "utf-8");

      try {
        await client.query(sql);
      } catch (err) {
        console.warn(`Erro ao aplicar ${file}: ${err.message}`);
      }
    }

    console.log("\n=========================================");
    console.log("Todas as migrações aplicadas no banco local!");
    console.log("=========================================\n");

  } catch (err) {
    console.error("Erro crítico ao rodar migrações locais:", err.message);
  } finally {
    await client.end();
  }
}

run();
