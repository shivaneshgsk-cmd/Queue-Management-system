'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase, Doctor, DoctorStatus, SPECIALIZATIONS, Specialization, Token } from '@/lib/supabase'
import { AlertTriangle, CheckCircle, ChevronRight, LogOut, Stethoscope, UserRound } from 'lucide-react'

type TokenChangePayload = {
  eventType: string;
  new: Partial<Token>;
}

type DoctorChangePayload = {
  new: Partial<Doctor>;
}

const statusLabels: Record<DoctorStatus, string> = {
  active: 'Active',
  'in-surgery': 'In Surgery',
  'on-break': 'On Break'
}

export default function DoctorDashboard() {
  const [doctor, setDoctor] = useState<Doctor | null>(null)
  const [doctorName, setDoctorName] = useState('')
  const [specialization, setSpecialization] = useState<Specialization>(SPECIALIZATIONS[0])
  const [tokens, setTokens] = useState<Token[]>([])
  const [emergencyAlert, setEmergencyAlert] = useState<Token | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  // Keep a ref so the beforeunload handler always has the latest doctor id
  const doctorRef = useRef<Doctor | null>(null)

  // On mount: clear localStorage + wipe all stale doctor rows from DB
  // (handles doctors left over from crashed tabs or a previous server run)
  useEffect(() => {
    window.localStorage.removeItem('queue-cure-doctor')

    async function purgeAllDoctors() {
      try {
        await fetch('/api/clear-session', { method: 'POST' })
      } catch {
        // best-effort; ignore network errors
      }
    }
    void purgeAllDoctors()
  }, [])

  // Delete this doctor from DB — used on tab close AND sign-out
  const deleteDoctorFromDb = async (id: string) => {
    if (!supabase.from) return
    await supabase.from('doctors').delete().eq('id', id)
  }

  // Register beforeunload so closing the tab removes the doctor from the DB
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (doctorRef.current?.id) {
        // Use sendBeacon for reliable fire-and-forget on tab close
        // Fall back to synchronous XHR which blocks unload just long enough
        const id = doctorRef.current.id
        const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/doctors?id=eq.${id}`
        const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
        navigator.sendBeacon(
          url,
          // sendBeacon only supports POST; Supabase REST DELETE isn't available this way.
          // So we use a synchronous XHR DELETE instead which briefly delays unload.
          undefined
        )
        // Synchronous XHR DELETE — runs before tab closes
        try {
          const xhr = new XMLHttpRequest()
          xhr.open('DELETE', url, false) // false = synchronous
          xhr.setRequestHeader('apikey', key)
          xhr.setRequestHeader('Authorization', `Bearer ${key}`)
          xhr.send()
        } catch {
          // Best-effort – ignore errors on tab close
        }
      }
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [])

  async function fetchTokens(activeDoctor: Doctor) {
    if (!supabase.from) return

    const { data } = await supabase
      .from('tokens')
      .select('*')
      .in('status', ['waiting', 'in-consultation', 'on-hold'])
      .eq('specialization', activeDoctor.specialization)
      .or(`assigned_doctor_id.is.null,assigned_doctor_id.eq.${activeDoctor.id}`)
      .order('is_emergency', { ascending: false })
      .order('token_number', { ascending: true })

    if (data) setTokens(data)
  }

  useEffect(() => {
    if (!doctor) return

    // Keep ref in sync for the beforeunload handler
    doctorRef.current = doctor

    const initialFetch = window.setTimeout(() => {
      void fetchTokens(doctor)
    }, 0)

    const tokensSub = supabase
      .channel(`doctor-tokens-${doctor.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tokens' }, (payload: TokenChangePayload) => {
        fetchTokens(doctor)
        if (payload.eventType === 'INSERT' && payload.new.is_emergency && payload.new.specialization === doctor.specialization) {
          setEmergencyAlert(payload.new as Token)
          setTimeout(() => setEmergencyAlert(null), 7000)
        }
      })
      .subscribe()

    const doctorsSub = supabase
      .channel(`doctor-profile-${doctor.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'doctors', filter: `id=eq.${doctor.id}` }, (payload: DoctorChangePayload) => {
        if (payload.new) {
          const updatedDoctor = payload.new as Doctor
          setDoctor(updatedDoctor)
          doctorRef.current = updatedDoctor
        }
      })
      .subscribe()

    return () => {
      window.clearTimeout(initialFetch)
      supabase.removeChannel(tokensSub)
      supabase.removeChannel(doctorsSub)
    }
  }, [doctor])

  const handleDoctorSetup = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!doctorName.trim()) return

    setIsLoading(true)

    // Check if doctor with same name and specialization exists
    let { data: existingDoctor, error: fetchError } = await supabase
      .from('doctors')
      .select('*')
      .eq('doctor_name', doctorName.trim())
      .eq('specialization', specialization)
      .maybeSingle()

    if (fetchError && fetchError.code !== 'PGRST116') {
      alert(`Error fetching doctor profile: ${fetchError.message}`)
      setIsLoading(false)
      return
    }

    if (existingDoctor) {
      // Update status to active
      const { data, error } = await supabase
        .from('doctors')
        .update({ status: 'active', updated_at: new Date().toISOString() })
        .eq('id', existingDoctor.id)
        .select()
        .single()

      if (error) {
        alert(`Error updating doctor profile: ${error.message}`)
      } else if (data) {
        doctorRef.current = data
        setDoctor(data)
      }
    } else {
      // Insert new
      const { data, error } = await supabase
        .from('doctors')
        .insert({
          doctor_name: doctorName.trim(),
          specialization,
          status: 'active'
        })
        .select()
        .single()

      if (error) {
        alert(`Error creating doctor profile: ${error.message}`)
      } else if (data) {
        doctorRef.current = data
        setDoctor(data)
      }
    }

    setIsLoading(false)
  }

  const updateDoctorStatus = async (status: DoctorStatus) => {
    if (!doctor) return
    const updated = { ...doctor, status }
    setDoctor(updated)
    doctorRef.current = updated
    await supabase.from('doctors').update({ status, updated_at: new Date().toISOString() }).eq('id', doctor.id)
  }

  const callNextPatient = async () => {
    if (!doctor || doctor.status !== 'active') return

    setIsLoading(true)
    const { data, error } = await supabase.rpc('call_next_patient', {
      p_doctor_id: doctor.id,
      p_specialization: doctor.specialization
    })

    if (error) {
      alert(`Error calling next patient: ${error.message}`)
    } else if (!data || data.length === 0) {
      alert('No patients are waiting for your specialization.')
    } else {
      setEmergencyAlert(null)
    }

    setIsLoading(false)
  }

  const finishConsultation = async () => {
    const currentPatient = tokens.find((token) => token.status === 'in-consultation')
    if (!currentPatient) return

    setIsLoading(true)
    await supabase
      .from('tokens')
      .update({
        status: 'completed',
        ended_at: new Date().toISOString()
      })
      .eq('id', currentPatient.id)
    setIsLoading(false)
  }

  // Sign out: delete the doctor from DB immediately, then reset UI
  const signOutDoctor = async () => {
    if (doctor) {
      await deleteDoctorFromDb(doctor.id)
    }
    doctorRef.current = null
    setDoctor(null)
    setTokens([])
    setDoctorName('')
    setSpecialization(SPECIALIZATIONS[0])
  }

  const currentPatient = tokens.find((token) => token.status === 'in-consultation') || null
  const waitingPatients = useMemo(
    () => tokens.filter((token) => token.status === 'waiting' || token.status === 'on-hold'),
    [tokens]
  )

  // Always show setup form if no active doctor session
  if (!doctor) {
    return (
      <main className="min-h-screen bg-slate-950 px-6 py-10 text-slate-100">
        <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-5xl items-center">
          <section className="grid w-full gap-8 lg:grid-cols-[1fr_420px] lg:items-center">
            <div>
              <div className="mb-6 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500 text-white">
                <Stethoscope className="h-8 w-8" />
              </div>
              <h1 className="max-w-2xl text-5xl font-black tracking-tight text-white">Doctor Login</h1>
              <p className="mt-5 max-w-xl text-lg leading-8 text-slate-300">
                Enter your name and specialization to open your live dashboard. Your profile is active only while this tab is open — it is automatically removed when you close it.
              </p>
            </div>

            <form onSubmit={handleDoctorSetup} className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
              <div className="mb-6">
                <h2 className="text-xl font-bold text-white">Enter Doctor Details</h2>
                <p className="mt-1 text-sm text-slate-400">Your profile appears on the waiting-room screen immediately.</p>
              </div>

              <label className="mb-2 block text-sm font-semibold text-slate-300">Doctor Name</label>
              <input
                value={doctorName}
                onChange={(event) => setDoctorName(event.target.value)}
                className="mb-5 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20"
                placeholder="Dr. Asha Mehta"
                required
              />

              <label className="mb-2 block text-sm font-semibold text-slate-300">Specialization</label>
              <select
                value={specialization}
                onChange={(event) => setSpecialization(event.target.value as Specialization)}
                className="mb-6 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20"
              >
                {SPECIALIZATIONS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>

              <button
                type="submit"
                disabled={isLoading}
                className="flex w-full items-center justify-center rounded-xl bg-emerald-500 px-4 py-3 font-bold text-emerald-950 transition hover:bg-emerald-400 disabled:opacity-60"
              >
                <UserRound className="mr-2 h-5 w-5" />
                {isLoading ? 'Opening dashboard...' : 'Open Dashboard'}
              </button>
            </form>
          </section>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-slate-950 p-6 text-slate-100 md:p-10">
      {emergencyAlert && (
        <div className="fixed left-0 top-0 z-50 flex w-full animate-pulse items-center justify-center bg-red-600 p-4 text-white shadow-lg">
          <AlertTriangle className="mr-3 h-6 w-6" />
          <span className="text-lg font-black">EMERGENCY: {emergencyAlert.patient_name} needs {doctor.specialization}</span>
        </div>
      )}

      <div className="mx-auto max-w-6xl space-y-8">
        <header className="flex flex-col gap-4 border-b border-slate-800 pb-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-emerald-400">{doctor.specialization}</p>
            <h1 className="mt-1 text-3xl font-black text-white">{doctor.doctor_name}</h1>
            <p className="mt-1 text-slate-400">{waitingPatients.length} waiting for this specialty</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={doctor.status}
              onChange={(event) => updateDoctorStatus(event.target.value as DoctorStatus)}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 font-semibold text-white outline-none"
            >
              {Object.entries(statusLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            <button onClick={signOutDoctor} className="inline-flex items-center rounded-xl border border-slate-700 px-4 py-3 font-semibold text-slate-300 transition hover:bg-slate-900">
              <LogOut className="mr-2 h-4 w-4" />
              Sign Out
            </button>
          </div>
        </header>

        <section className="grid gap-8 lg:grid-cols-[440px_1fr]">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <h2 className="mb-6 text-sm font-bold uppercase tracking-wider text-slate-400">Current Consultation</h2>
            {currentPatient ? (
              <div>
                <div className={`mb-5 inline-flex h-20 w-20 items-center justify-center rounded-2xl text-3xl font-black ${currentPatient.is_emergency ? 'bg-red-500 text-white' : 'bg-blue-500 text-white'}`}>
                  {currentPatient.token_number}
                </div>
                <h3 className="text-3xl font-black text-white">{currentPatient.patient_name}</h3>
                <div className="mt-3 space-y-1 text-sm text-slate-300">
                  {currentPatient.patient_age !== null && currentPatient.patient_age !== undefined && <p>Age: {currentPatient.patient_age}</p>}
                  {currentPatient.phone_number && <p>Phone: {currentPatient.phone_number}</p>}
                  {currentPatient.disease_symptoms && <p>Symptoms: {currentPatient.disease_symptoms}</p>}
                </div>
                {currentPatient.is_emergency && (
                  <div className="mt-5 inline-flex items-center rounded-full border border-red-400/40 bg-red-500/10 px-3 py-1 text-sm font-bold text-red-300">
                    <AlertTriangle className="mr-2 h-4 w-4" />
                    Emergency priority
                  </div>
                )}
                <button
                  onClick={finishConsultation}
                  disabled={isLoading}
                  className="mt-8 flex w-full items-center justify-center rounded-xl bg-emerald-500 px-5 py-4 font-black text-emerald-950 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  <CheckCircle className="mr-2 h-5 w-5" />
                  Finish Consultation
                </button>
              </div>
            ) : (
              <div>
                <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-2xl bg-slate-800 text-slate-500">
                  <UserRound className="h-10 w-10" />
                </div>
                <p className="text-xl font-semibold text-slate-300">No active consultation</p>
                <button
                  onClick={callNextPatient}
                  disabled={isLoading || waitingPatients.length === 0 || doctor.status !== 'active'}
                  className="mt-8 flex w-full items-center justify-center rounded-xl bg-blue-500 px-5 py-4 font-black text-white transition hover:bg-blue-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Call Next Patient
                  <ChevronRight className="ml-2 h-5 w-5" />
                </button>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <h2 className="mb-6 text-sm font-bold uppercase tracking-wider text-slate-400">Specialty Queue</h2>
            <div className="space-y-3">
              {waitingPatients.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-700 p-10 text-center text-slate-500">No patients waiting for {doctor.specialization}.</div>
              ) : (
                waitingPatients.map((token) => (
                  <div key={token.id} className={`flex items-center justify-between rounded-xl border p-4 ${token.is_emergency ? 'border-red-500/40 bg-red-500/10' : 'border-slate-800 bg-slate-950/50'}`}>
                    <div className="flex items-center gap-4">
                      <div className={`flex h-12 w-12 items-center justify-center rounded-xl text-lg font-black ${token.is_emergency ? 'bg-red-500 text-white' : 'bg-slate-800 text-slate-200'}`}>
                        {token.token_number}
                      </div>
                      <div>
                        <p className="font-bold text-white">{token.patient_name}</p>
                        <p className="text-sm text-slate-400">{token.patient_age ? `${token.patient_age} yrs | ` : ''}{token.status.replace('-', ' ')}</p>
                      </div>
                    </div>
                    {token.is_emergency && <AlertTriangle className="h-5 w-5 text-red-400" />}
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}
