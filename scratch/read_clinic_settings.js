import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Erro: SUPABASE_URL ou SUPABASE_PUBLISHABLE_KEY não definidos no ambiente");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
  const { data, error } = await supabase.from("clinic_settings").select("*");
  if (error) {
    console.error("Erro ao consultar clinic_settings:", error.message);
  } else {
    console.log("clinic_settings:", JSON.stringify(data, null, 2));
  }
}

run();
