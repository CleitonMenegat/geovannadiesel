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

const host = "aws-1-us-east-2.pooler.supabase.com";

async function test() {
  for (const pw of passwords) {
    console.log(`Testando senha: "${pw}"...`);
    const connectionString = `postgres://postgres.tvmjnvonhuanvukifrft:${encodeURIComponent(pw)}@${host}:6543/postgres`;
    const client = new pg.Client({
      connectionString,
      ssl: { rejectUnauthorized: false },
    });
    try {
      await client.connect();
      console.log(`SUCESSO! Conectado com a senha: "${pw}"`);
      await client.end();
      process.exit(0);
    } catch (err) {
      console.log(`Falhou: ${err.message}`);
    }
  }
  console.log("Nenhuma senha funcionou.");
}

test();
