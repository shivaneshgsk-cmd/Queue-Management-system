/**
 * Next.js Instrumentation hook
 * Runs once when the server starts (or restarts).
 * We use it to clear stale waiting-room tokens and doctor availability
 * from the database, so every server restart begins with a clean slate.
 */
export async function onRequestError() {
  // intentionally empty — required to activate the instrumentation file
}

export async function register() {
  // Only run cleanup on the Node.js server, not in the Edge runtime
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { createClient } = await import('@supabase/supabase-js')

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (!supabaseUrl || !supabaseKey) {
      console.log('[queue-cure] Supabase not configured — skipping startup cleanup.')
      return
    }

    const supabase = createClient(supabaseUrl, supabaseKey)

    const clearSession = async () => {
      // Delete all tokens (waiting room data)
      const { error: tokensErr } = await supabase
        .from('tokens')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000')

      if (tokensErr) {
        console.error('[queue-cure] Failed to clear tokens:', tokensErr.message)
      }

      // Delete all doctors (availability info)
      const { error: doctorsErr } = await supabase
        .from('doctors')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000')

      if (doctorsErr) {
        console.error('[queue-cure] Failed to clear doctors:', doctorsErr.message)
      }
    }

    console.log('[queue-cure] Server starting — clearing stale session data...')
    await clearSession()
    console.log('[queue-cure] Startup cleanup complete — waiting room and doctors cleared.')

    process.on('SIGINT', async () => {
      console.log('[queue-cure] Server shutting down — clearing session data...')
      await clearSession()
      process.exit(0)
    })

    process.on('SIGTERM', async () => {
      console.log('[queue-cure] Server shutting down — clearing session data...')
      await clearSession()
      process.exit(0)
    })
  }
}
