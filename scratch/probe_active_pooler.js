import pg from "pg";

const regions = [
  "sa-east-1",
  "us-east-1",
  "us-east-2",
  "us-west-1",
  "us-west-2",
  "eu-west-1",
  "eu-west-2",
  "eu-west-3",
  "eu-central-1",
  "ca-central-1",
  "ap-southeast-1",
  "ap-southeast-2",
  "ap-northeast-1",
  "ap-northeast-2",
  "ap-south-1",
];

const prefixes = ["aws-0", "aws-1"];

async function probe() {
  console.log("Probing all regions and prefixes for tvmjnvonhuanvukifrft...");
  for (const prefix of prefixes) {
    for (const region of regions) {
      const host = `${prefix}-${region}.pooler.supabase.com`;
      const connectionString = `postgres://postgres.tvmjnvonhuanvukifrft:dummy_password@${host}:6543/postgres`;
      const client = new pg.Client({
        connectionString,
        connectionTimeoutMillis: 3000,
        ssl: { rejectUnauthorized: false },
      });
      try {
        await client.connect();
        console.log(`[${prefix}-${region}] CONNECTED!`);
        await client.end();
      } catch (err) {
        if (err.message.includes("tenant/user postgres.tvmjnvonhuanvukifrft not found")) {
          // tenant not found, meaning the pooler answered but doesn't have this tenant
        } else {
          // any other error (like wrong password, connection timeout etc) means the tenant IS hosted here!
          console.log(`[${prefix}-${region}] TENANT FOUND! Message: ${err.message}`);
        }
      }
    }
  }
  console.log("Probe complete.");
}

probe();
