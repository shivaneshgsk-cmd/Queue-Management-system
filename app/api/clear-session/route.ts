import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Server-side Supabase client using the service role key (bypasses RLS)
// Falls back to anon key if service role key is not set
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

/**
 * POST /api/clear-session
 * Deletes ALL rows from the tokens table (waiting room) and the doctors table.
 * Called on server startup (via instrumentation.ts) and by the doctor dashboard
 * on first mount so stale data from crashed or previously-closed sessions is
 * removed immediately.
 */
export async function POST() {
  // Clear waiting room tokens (all non-completed + completed)
  const { error: tokensError } = await supabaseAdmin
    .from('tokens')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000') // match all rows

  if (tokensError) {
    return NextResponse.json({ error: `tokens: ${tokensError.message}` }, { status: 500 })
  }

  // Clear all doctor availability info
  const { error: doctorsError } = await supabaseAdmin
    .from('doctors')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000') // match all rows

  if (doctorsError) {
    return NextResponse.json({ error: `doctors: ${doctorsError.message}` }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
