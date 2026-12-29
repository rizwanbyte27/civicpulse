import { createClient } from "@supabase/supabase-js";

// These two values are safe to put in the browser. They only allow what your
// Supabase rules allow (login, and uploading photos into your own folder).
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY is missing. Copy client/.env.example to client/.env and fill it in."
  );
}

export const supabase = createClient(supabaseUrl, supabaseKey);
