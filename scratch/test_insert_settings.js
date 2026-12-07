import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Erro: SUPABASE_URL ou SUPABASE_PUBLISHABLE_KEY não definidos no ambiente");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
  console.log("Inserindo registro padrão em clinic_settings...");
  const { data, error } = await supabase.from("clinic_settings").insert({
    nome_clinica: "Minha Clínica",
    google_calendar_enabled: false,
    whatsapp_api_url: "https://api.w-api.app"
  }).select();

  if (error) {
    console.error("Erro ao inserir:", error.message);
  } else {
    console.log("Inserido com sucesso:", JSON.stringify(data, null, 2));
  }
}

run();
