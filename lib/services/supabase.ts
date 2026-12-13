import { getSupabaseClient } from "../../repositories/supabase.client";

export const supabase = getSupabaseClient();
export { getSupabaseClient };