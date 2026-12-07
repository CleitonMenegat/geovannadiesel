import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  "https://tvmjnvonhuanvukifrft.supabase.co",
  "sb_publishable_tAoEmO-fjyVuXjHN5AVYFw_1AloTu4g",
);

async function check() {
  const { data, error } = await supabase.from("clinic_settings").select("gmail_client_id").limit(1);

  if (error) {
    console.log("ERRO DETECTADO:", error.message);
  } else {
    console.log("SUCESSO: A coluna 'gmail_client_id' existe no banco de dados!", data);
  }
}

check();
