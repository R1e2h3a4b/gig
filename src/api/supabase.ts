import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isBackendConfigured, supabaseAnonKey, supabaseUrl } from './supabaseConfig';

export { isBackendConfigured };
export const supabase: SupabaseClient | null = isBackendConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;
