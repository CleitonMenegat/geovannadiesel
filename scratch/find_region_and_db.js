import pg from "pg";

const regions = [
  "sa-east-1",
  "us-east-1",
  "us-east-2",
  "us-west-1",
  "us-west-2",
  "eu-west-1",
  "eu-central-1",
  "ap-southeast-1",
  "ap-northeast-1",
];

async function probe() {
  console.log("Probing regions...");
  for (const region of regions) {
    const host = `aws-0-${region}.pooler.supabase.com`;
    // We try with a random password to see the error message
    const connectionString = `postgres://postgres.tvmjnvonhuanvukifrft:dummy_password@${host}:6543/postgres`;
    const client = new pg.Client({
      connectionString,
      ssl: { rejectUnauthorized: false },
    });
    try {
      await client.connect();
      console.log(`[${region}] CONNECTED! (Wow, dummy password worked?)`);
      await client.end();
    } catch (err) {
      console.log(`[${region}] Error: ${err.message}`);
    }
  }
}

probe();
