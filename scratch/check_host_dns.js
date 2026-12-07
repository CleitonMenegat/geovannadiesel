import dns from "dns";

const regions = [
  "sa-east-1",     // São Paulo (highly likely for user)
  "us-east-1",     // N. Virginia
  "us-east-2",     // Ohio
  "us-west-1",     // N. California
  "us-west-2",     // Oregon
  "eu-west-1",     // Ireland
  "eu-central-1",  // Frankfurt
  "ap-southeast-1",// Singapore
  "ap-northeast-1",// Tokyo
];

async function check() {
  for (const region of regions) {
    const host = `aws-0-${region}.pooler.supabase.com`;
    try {
      const ip = await new Promise((resolve, reject) => {
        dns.lookup(host, (err, address) => {
          if (err) reject(err);
          else resolve(address);
        });
      });
      console.log(`RESOLVIDO: ${host} -> ${ip}`);
    } catch (err) {
      // console.log(`Falhou: ${host}`);
    }
  }
}

check();
