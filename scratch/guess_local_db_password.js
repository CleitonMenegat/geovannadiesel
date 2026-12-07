import pg from "pg";

const passwords = [
  "",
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

async function test() {
  for (const pw of passwords) {
    console.log(`Testando senha local: "${pw}"...`);
    const client = new pg.Client({
      host: "localhost",
      port: 5432,
      user: "postgres",
      password: pw,
      database: "postgres",
    });
    try {
      await client.connect();
      console.log(`SUCESSO! Conectado localmente com a senha: "${pw}"`);
      await client.end();
      process.exit(0);
    } catch (err) {
      console.log(`Falhou: ${err.message}`);
    }
  }
  console.log("Não foi possível conectar ao PostgreSQL local.");
}

test();
