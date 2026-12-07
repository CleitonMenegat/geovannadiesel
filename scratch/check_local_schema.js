import pg from "pg";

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
    console.log("Conectado ao PostgreSQL local com sucesso!");

    const res = await client.query("SELECT * FROM public.clinic_settings;");
    console.log("clinic_settings no banco local:", JSON.stringify(res.rows, null, 2));

  } catch (err) {
    console.error("Erro ao ler tabela local:", err.message);
  } finally {
    await client.end();
  }
}

run();
