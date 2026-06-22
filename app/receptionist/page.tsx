'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase, ClinicSettings, Doctor, Token } from '@/lib/supabase'
import { AlertCircle, Clock, Plus, Siren, Users } from 'lucide-react'

export default function ReceptionistDashboard() {
  const [patientName, setPatientName] = useState('')
  const [patientAge, setPatientAge] = useState('')
  const [phoneNo, setPhoneNo] = useState('')
  const [symptoms, setSymptoms] = useState('')
  const [specialization, setSpecialization] = useState<string>('General Medicine')
  const [assignedDoctorId, setAssignedDoctorId] = useState('')
  const [tokens, setTokens] = useState<Token[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [avgTime, setAvgTime] = useState(10)
  const [isLoading, setIsLoading] = useState(false)
  const [emergencyAdded, setEmergencyAdded] = useState(false)

  async function fetchInitialData() {
    if (!supabase.from) return

    const [tokensRes, doctorsRes, settingsRes] = await Promise.all([
      supabase
        .from('tokens')
        .select('*')
        .in('status', ['waiting', 'in-consultation', 'on-hold'])
        .order('is_emergency', { ascending: false })
        .order('token_number', { ascending: true }),
      supabase.from('doctors').select('*').order('doctor_name', { ascending: true }),
      supabase.from('clinic_settings').select('avg_consultation_time').eq('id', 1).single()
    ])

    if (tokensRes.data) setTokens(tokensRes.data)
    if (doctorsRes.data) setDoctors(doctorsRes.data)
    if (settingsRes.data) setAvgTime((settingsRes.data as ClinicSettings).avg_consultation_time)
  }

  useEffect(() => {
    const initialFetch = window.setTimeout(() => {
      void fetchInitialData()
    }, 0)

    const tokensSub = supabase
      .channel('receptionist-tokens')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tokens' }, fetchInitialData)
      .subscribe()

    const doctorsSub = supabase
      .channel('receptionist-doctors')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'doctors' }, fetchInitialData)
      .subscribe()

    const settingsSub = supabase
      .channel('receptionist-settings')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clinic_settings' }, fetchInitialData)
      .subscribe()

    return () => {
      window.clearTimeout(initialFetch)
      supabase.removeChannel(tokensSub)
      supabase.removeChannel(doctorsSub)
      supabase.removeChannel(settingsSub)
    }
  }, [])

  const availableDoctors = useMemo(
    () => doctors.filter((doctor) => doctor.status === 'active'),
    [doctors]
  )

  // Instant emergency — no form needed, adds patient immediately
  const handleEmergencyActivate = async () => {
    setIsLoading(true)
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    const { error } = await supabase.from('tokens').insert({
      patient_name: `EMERGENCY (${timestamp})`,
      patient_age: null,
      phone_number: null,
      disease_symptoms: null,
      specialization: 'General Medicine',
      assigned_doctor_id: null,
      is_emergency: true,
      status: 'waiting'
    })

    if (!error) {
      setEmergencyAdded(true)
      setTimeout(() => setEmergencyAdded(false), 2500)
    } else {
      alert(`Error adding emergency patient: ${error.message}`)
    }
    setIsLoading(false)
  }

  const handleAddPatient = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!patientName.trim()) return

    setIsLoading(true)
    const { error } = await supabase.from('tokens').insert({
      patient_name: patientName.trim(),
      patient_age: patientAge ? Number(patientAge) : null,
      phone_number: phoneNo || null,
      disease_symptoms: symptoms || null,
      specialization,
      assigned_doctor_id: assignedDoctorId || null,
      is_emergency: false,
      status: 'waiting'
    })

    if (!error) {
      setPatientName('')
      setPatientAge('')
      setPhoneNo('')
      setSymptoms('')
      setAssignedDoctorId('')
    } else {
      alert(`Error adding patient: ${error.message}`)
    }

    setIsLoading(false)
  }

  const updateAvgTime = async (newTime: number) => {
    setAvgTime(newTime)
    await supabase.from('clinic_settings').update({ avg_consultation_time: newTime }).eq('id', 1)
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6 text-slate-800 md:p-10">
      <div className="mx-auto max-w-7xl space-y-8">
        <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-3xl font-black tracking-tight text-slate-900">Receptionist Dashboard</h1>
            <p className="mt-1 text-slate-500">Patient intake, specialty routing, and emergency priority control</p>
          </div>
          <div className="flex items-center rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-blue-700">
            <Clock className="mr-3 h-5 w-5" />
            <label className="text-sm font-bold">
              Avg consult
              <input
                type="number"
                min="1"
                value={avgTime}
                onChange={(event) => updateAvgTime(Number(event.target.value))}
                className="ml-3 w-14 border-b border-blue-200 bg-transparent text-center outline-none"
              />
              min
            </label>
          </div>
        </header>

        <section className="grid gap-8 lg:grid-cols-[420px_1fr]">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-6 flex items-center text-xl font-black">
              <Plus className="mr-2 h-5 w-5 text-emerald-500" />
              Register Patient
            </h2>

            {/* Emergency instant-add — single click, no data entry */}
            <button
              type="button"
              onClick={handleEmergencyActivate}
              disabled={isLoading}
              className={`mb-6 flex w-full items-center justify-between rounded-xl border p-4 text-left transition active:scale-[0.98] disabled:opacity-60 ${emergencyAdded ? 'border-green-400 bg-green-50 text-green-700 shadow-sm shadow-green-100' : 'border-red-300 bg-red-50 text-red-700 shadow-sm shadow-red-100 hover:bg-red-100'}`}
            >
              <span>
                <span className="block font-black">{emergencyAdded ? '✓ Emergency Patient Added!' : '🚨 Emergency Case — Instant Add'}</span>
                <span className="text-xs">{emergencyAdded ? 'Patient has been fast-tracked to the top of the queue.' : 'Click to immediately add to queue. No details required.'}</span>
              </span>
              <Siren className={`h-7 w-7 ${emergencyAdded ? 'text-green-600' : 'animate-pulse text-red-600'}`} />
            </button>

            <div className="relative mb-5 flex items-center">
              <div className="flex-grow border-t border-slate-200"></div>
              <span className="mx-4 flex-shrink text-xs font-bold uppercase text-slate-400">Or register normally</span>
              <div className="flex-grow border-t border-slate-200"></div>
            </div>

            <form onSubmit={handleAddPatient} className="space-y-5">
              <div className="grid grid-cols-[1fr_110px] gap-3">
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-700">Patient Name</label>
                  <input
                    required
                    value={patientName}
                    onChange={(event) => setPatientName(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
                    placeholder="Enter full name"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-700">Age</label>
                  <input
                    type="number"
                    min="0"
                    max="130"
                    value={patientAge}
                    onChange={(event) => setPatientAge(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
                    placeholder="Age"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-bold text-slate-700">Phone Number</label>
                <input
                  type="tel"
                  value={phoneNo}
                  onChange={(event) => setPhoneNo(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
                  placeholder="Enter phone number"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-bold text-slate-700">Assign Doctor</label>
                <select
                  value={assignedDoctorId}
                  onChange={(event) => {
                    const selectedDoctor = doctors.find((doctor) => doctor.id === event.target.value)
                    setAssignedDoctorId(event.target.value)
                    setSpecialization(selectedDoctor?.specialization || 'General Medicine')
                  }}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
                >
                  <option value="">General queue</option>
                  {availableDoctors.map((doctor) => (
                    <option key={doctor.id} value={doctor.id}>{doctor.doctor_name} - {doctor.specialization}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-bold text-slate-700">Symptoms</label>
                <textarea
                  value={symptoms}
                  onChange={(event) => setSymptoms(event.target.value)}
                  className="min-h-[100px] w-full rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
                  placeholder="Describe symptoms or triage notes"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full rounded-xl bg-emerald-500 px-4 py-4 font-black text-white transition active:scale-[0.99] disabled:opacity-60 hover:bg-emerald-600"
              >
                {isLoading ? 'Adding...' : 'Add to Queue'}
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-6 flex items-center text-xl font-black">
              <Users className="mr-2 h-5 w-5 text-blue-500" />
              Live Queue ({tokens.length})
            </h2>

            <div className="space-y-3">
              {tokens.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-14 text-center text-slate-400">No patients in the queue.</div>
              ) : (
                tokens.map((token) => (
                  <div key={token.id} className={`flex flex-col gap-3 rounded-xl border p-4 md:flex-row md:items-center md:justify-between ${token.status === 'in-consultation' ? 'border-blue-200 bg-blue-50' : token.is_emergency ? 'border-red-200 bg-red-50' : 'border-slate-100 bg-white'}`}>
                    <div className="flex items-center gap-4">
                      <div className={`flex h-12 w-12 items-center justify-center rounded-xl text-lg font-black ${token.status === 'in-consultation' ? 'bg-blue-500 text-white' : token.is_emergency ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-700'}`}>
                        {token.token_number || '-'}
                      </div>
                      <div>
                        <p className="font-black text-slate-900">{token.patient_name}</p>
                        <p className="text-sm text-slate-500">
                          {token.patient_age ? `${token.patient_age} yrs | ` : ''}{token.specialization} | {token.status.replace('-', ' ')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 md:text-right">
                      {token.is_emergency && <AlertCircle className="h-5 w-5 animate-pulse text-red-600" />}
                      <p className="text-xs text-slate-400">
                        Added {new Date(token.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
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
