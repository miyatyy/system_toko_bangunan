import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : null;

/**
 * Menguji koneksi jaringan ke server Supabase (mengembalikan true jika
 * URL & Anon Key valid dan server dapat dijangkau).
 */
export async function checkSupabaseConnection(isOnline: boolean): Promise<boolean> {
  if (!isOnline || !isSupabaseConfigured || !supabaseUrl || !supabaseAnonKey) {
    return false;
  }
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/`, {
      method: 'HEAD',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
      },
    });
    return res.ok || res.status === 404 || res.status === 401;
  } catch {
    return false;
  }
}
