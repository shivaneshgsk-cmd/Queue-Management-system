import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Server-side Supabase client using the service role key (bypasses RLS)
// Falls back to anon key if service role key is not set
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

/**
 * POST /api/clear-doctors
 * Deletes ALL rows from the doctors table.
 * Called by the doctor dashboard on first mount so stale doctor profiles
 * from crashed or previously-closed sessions are removed immediately.
 */
export async function POST() {
  const { error } = await supabaseAdmin
    .from('doctors')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000') // match all rows

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
