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
    console.log("Conectado ao PostgreSQL local.");

    const clientId = "40294989754-1gr491epsf4bgv7dnblbjs9boan5cgno.apps.googleusercontent.com";
    const clientSecret = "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";

    const res = await client.query(`
      UPDATE public.clinic_settings 
      SET gmail_client_id = $1, gmail_client_secret = $2
      RETURNING *;
    `, [clientId, clientSecret]);

    if (res.rowCount === 0) {
      const insertRes = await client.query(`
        INSERT INTO public.clinic_settings (nome_clinica, gmail_client_id, gmail_client_secret)
        VALUES ('Minha Clínica', $1, $2)
        RETURNING *;
      `, [clientId, clientSecret]);
      console.log("Configurações inseridas no banco local:", insertRes.rows[0]);
    } else {
      console.log("Configurações atualizadas no banco local:", res.rows[0]);
    }

  } catch (err) {
    console.error("Erro ao atualizar banco local:", err.message);
  } finally {
    await client.end();
  }
}

run();
