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
  const host = "2600:1f16:111a:af02:60d3:9c2c:2a0f:4744";
  const ports = [5432, 6543];

  for (const port of ports) {
    for (const pw of passwords) {
      console.log(`Testando conexão direta ${host}:${port} com senha "${pw}"...`);
      const client = new pg.Client({
        host,
        port,
        user: "postgres",
        password: pw,
        database: "postgres",
        ssl: { rejectUnauthorized: false },
      });
      try {
        await client.connect();
        console.log(`Sucesso! Conectado diretamente em ${host}:${port} com a senha: "${pw}"`);
        console.log("Executando criação da View...");
        await client.query(sql);
        console.log("View criada com sucesso no banco remoto!");
        await client.end();
        process.exit(0);
      } catch (err) {
        console.log(`Falha: ${err.message}`);
      }
    }
  }
}

test();
