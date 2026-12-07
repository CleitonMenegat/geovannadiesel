import pg from "pg";

const passwords = [
  "CleitonMenegat",
  "Pai",
  "menegat1011",
  "cleiton",
];

const host = "aws-1-us-east-2.pooler.supabase.com";
const username = "postgres.tvmjnvonhuanvukifrft";

async function test() {
  for (const pw of passwords) {
    console.log(`Testando senha remota: "${pw}"...`);
    const connectionString = `postgres://${username}:${encodeURIComponent(pw)}@${host}:6543/postgres`;
    const client = new pg.Client({
      connectionString,
      ssl: { rejectUnauthorized: false },
    });
    try {
      await client.connect();
      console.log(`SUCESSO! Conectado remotamente com a senha: "${pw}"`);
      await client.end();
      process.exit(0);
    } catch (err) {
      console.log(`Falhou: ${err.message}`);
    }
  }
  console.log("Nenhuma das senhas funcionou.");
}

test();
