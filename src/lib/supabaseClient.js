// Single shared Supabase client for the whole app. All data access (auth,
// database, storage) goes through this -- nothing is ever kept in
// localStorage/sessionStorage ourselves; Supabase's own client handles
// session persistence securely under the hood.
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
export const supabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

if (!supabaseConfigured) {
  // Loud, obvious warning in dev rather than a silent broken client -- but
  // NOT a thrown error, so the UI can still render for design/layout
  // preview before a real Supabase project is wired up. Every screen that
  // actually needs data will simply fail its fetch and show an error state,
  // which is expected until real credentials are added.
  console.warn(
    'Missing Supabase env vars -- showing UI only, no data will load. ' +
      'Copy .env.example to .env and fill in VITE_SUPABASE_URL and ' +
      'VITE_SUPABASE_ANON_KEY from your Supabase project settings, then restart `npm run dev`.'
  )
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key'
)
