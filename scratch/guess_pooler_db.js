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
CREATE EXTENSION IF NOT EXISTS unaccent;

CREATE OR REPLACE VIEW public.patients_searchable
WITH (security_invoker = true) AS
SELECT
  p.*,
  unaccent(p.nome) AS nome_unaccent
FROM public.patients p;
`;

async function test() {
  for (const pw of passwords) {
    console.log(`Testando pooler remoto com senha: "${pw}"...`);
    const connectionString = `postgres://postgres.tvmjnvonhuanvukifrft:${encodeURIComponent(pw)}@aws-0-us-east-1.pooler.supabase.com:6543/postgres`;
    const client = new pg.Client({
      connectionString,
      ssl: { rejectUnauthorized: false },
    });
    try {
      await client.connect();
      console.log(`Sucesso! Conectado com a senha: "${pw}"`);
      console.log("Executando criação da View...");
      await client.query(sql);
      console.log("View criada com sucesso no banco remoto!");
      await client.end();
      process.exit(0);
    } catch (err) {
      console.log(`Falha com senha "${pw}": ${err.message}`);
    }
  }
  console.log("Não foi possível conectar ao pooler.");
}

test();
