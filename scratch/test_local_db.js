import pg from "pg";

const passwords = ["", "postgres", "admin", "root"];

async function test() {
  for (const pw of passwords) {
    console.log(`Testando conexão local com senha: "${pw}"...`);
    const client = new pg.Client({
      host: "localhost",
      port: 5432,
      user: "postgres",
      password: pw,
      database: "postgres",
    });
    try {
      await client.connect();
      console.log(`Sucesso! Conectado localmente com a senha: "${pw}"`);
      await client.end();
      process.exit(0);
    } catch (err) {
      console.log(`Falha: ${err.message}`);
    }
  }
  console.log("Não foi possível conectar ao PostgreSQL local com as senhas padrão.");
}

test();
