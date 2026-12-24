import { createClient } from '@supabase/supabase-js';
import { isNativePlatform } from './native';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// Both are optional: without them the app still works fully offline/local-only
// (favorites, progress, and khatmah plans just live in this browser only).
// The Android app has no accounts: Google Play would require in-app account deletion first.
export const isSupabaseConfigured = !!(supabaseUrl && supabaseAnonKey) && !isNativePlatform();

const storage = typeof window !== 'undefined' ? window.localStorage : undefined;

export const supabase = createClient(supabaseUrl || 'https://placeholder.supabase.co', supabaseAnonKey || 'placeholder', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    ...(storage ? { storage } : {}),
  },
});
