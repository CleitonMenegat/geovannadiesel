import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";

// Read VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY from .env manually
const envPath = path.resolve(process.cwd(), ".env");
const envContent = fs.readFileSync(envPath, "utf-8");
const getEnvVal = (key) => {
  const match = envContent.match(new RegExp(`${key}="?([^"\\n\\r]+)"?`));
  return match ? match[1] : null;
};

const url = getEnvVal("VITE_SUPABASE_URL");
const key = getEnvVal("VITE_SUPABASE_PUBLISHABLE_KEY");

if (!url || !key) {
  console.error("Missing Supabase credentials in .env");
  process.exit(1);
}

const supabase = createClient(url, key);

async function test() {
  console.log("Querying patients_searchable view...");
  const { data, error } = await supabase
    .from("patients_searchable")
    .select("id, nome")
    .limit(5);

  if (error) {
    console.error("Error querying view:", error.message);
  } else {
    console.log("Success! View queried successfully:", data);
  }
}

test();
