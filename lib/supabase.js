import { createClient } from '@supabase/supabase-js'

const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim()
const supabaseKey = (
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  ''
).trim()

if (!supabaseUrl || !supabaseKey || supabaseUrl.includes('placeholder')) {
  if (typeof window !== 'undefined') {
    console.error('Supabase credentials missing or invalid. Check your .env.local file.', {
      url: supabaseUrl ? 'Set' : 'Missing',
      key: supabaseKey ? 'Set' : 'Missing'
    })
  }
}

// The new sb_publishable_ keys are NOT JWTs — they use the apikey header.
// supabase-js v2.106+ handles this automatically when you pass the key
// as the second argument to createClient.
export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseKey || 'placeholder-key',
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  }
)
