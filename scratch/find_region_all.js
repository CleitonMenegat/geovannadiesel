import pg from "pg";

const regions = [
  "sa-east-1",
  "us-east-1",
  "us-east-2",
  "us-west-1",
  "us-west-2",
  "eu-west-1",
  "eu-west-2",     // London
  "eu-west-3",     // Paris
  "eu-central-1",
  "ca-central-1",  // Canada
  "ap-southeast-1",
  "ap-southeast-2",// Sydney
  "ap-northeast-1",
  "ap-northeast-2",// Seoul
  "ap-south-1",    // Mumbai
];

async function probe() {
  console.log("Probing all regions...");
  for (const region of regions) {
    const host = `aws-0-${region}.pooler.supabase.com`;
    const connectionString = `postgres://postgres.tvmjnvonhuanvukifrft:dummy_password@${host}:6543/postgres`;
    const client = new pg.Client({
      connectionString,
      ssl: { rejectUnauthorized: false },
    });
    try {
      await client.connect();
      console.log(`[${region}] CONNECTED!`);
      await client.end();
    } catch (err) {
      if (err.message.includes("tenant/user postgres.tvmjnvonhuanvukifrft not found")) {
        // tenant not found
      } else {
        console.log(`[${region}] TENANT FOUND! Error: ${err.message}`);
      }
    }
  }
  console.log("Probe complete.");
}

probe();
