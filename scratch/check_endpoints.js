const project1 = "tvmjnvonhuanvukifrft";
const project2 = "gitspuzcppuovjdylxbt";

async function check(project) {
  const url = `https://${project}.supabase.co`;
  try {
    const res = await fetch(url);
    console.log(`[${project}] HTTP ${res.status} ${res.statusText}`);
  } catch (err) {
    console.log(`[${project}] Fetch failed: ${err.message}`);
  }
}

async function run() {
  await check(project1);
  await check(project2);
}

run();
