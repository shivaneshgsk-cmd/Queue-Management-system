'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Doctor, supabase, Token } from '@/lib/supabase'
import { Activity, AlertTriangle, MonitorPlay, Stethoscope, Users } from 'lucide-react'

type TokenChangePayload = {
  eventType: string;
  new: Partial<Token>;
}

export default function WaitingRoomView() {
  const [tokens, setTokens] = useState<Token[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [currentTime, setCurrentTime] = useState<Date | null>(null)
  const [latestEmergency, setLatestEmergency] = useState<Token | null>(null)

  async function fetchData() {
    if (!supabase.from) return

    const [tokensRes, doctorsRes] = await Promise.all([
      supabase
        .from('tokens')
        .select('*')
        .in('status', ['waiting', 'in-consultation', 'on-hold'])
        .order('is_emergency', { ascending: false })
        .order('token_number', { ascending: true }),
      supabase.from('doctors').select('*').order('doctor_name', { ascending: true })
    ])

    if (tokensRes.data) {
      setTokens(tokensRes.data)
      const activeEmergency = (tokensRes.data as Token[]).find((token) => token.is_emergency && token.status !== 'completed')
      setLatestEmergency(activeEmergency || null)
    }
    if (doctorsRes.data) setDoctors(doctorsRes.data)
  }

  useEffect(() => {
    const firstTick = window.setTimeout(() => setCurrentTime(new Date()), 0)
    const timer = window.setInterval(() => setCurrentTime(new Date()), 1000)
    return () => {
      window.clearTimeout(firstTick)
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    const initialFetch = window.setTimeout(() => {
      void fetchData()
    }, 0)

    const tokensSub = supabase
      .channel('waiting-room-tokens')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tokens' }, (payload: TokenChangePayload) => {
        fetchData()
        if (payload.eventType === 'INSERT' && payload.new.is_emergency) {
          setLatestEmergency(payload.new as Token)
        }
      })
      .subscribe()

    const doctorsSub = supabase
      .channel('waiting-room-doctors')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'doctors' }, fetchData)
      .subscribe()

    return () => {
      window.clearTimeout(initialFetch)
      supabase.removeChannel(tokensSub)
      supabase.removeChannel(doctorsSub)
    }
  }, [])

  const specialtyQueues = useMemo(() => {
    return doctors.map((doctor) => {
      const relatedTokens = tokens.filter((token) => {
        const matchesDoctor = token.assigned_doctor_id === doctor.id
        const unassignedSpecialty = !token.assigned_doctor_id && token.specialization === doctor.specialization
        return matchesDoctor || unassignedSpecialty
      })

      const current = relatedTokens.find((token) => token.status === 'in-consultation' && token.assigned_doctor_id === doctor.id) || null
      const waiting = relatedTokens.filter((token) => token.status === 'waiting' || token.status === 'on-hold')

      return {
        doctor,
        current,
        next: waiting[0] || null,
        waitingCount: waiting.length,
        hasEmergency: relatedTokens.some((token) => token.is_emergency)
      }
    })
  }, [doctors, tokens])

  const overflowSpecialties = useMemo(() => {
    const doctorSpecialties = new Set(doctors.map((doctor) => doctor.specialization))
    const unstaffed = tokens.filter((token) => !doctorSpecialties.has(token.specialization))
    return Array.from(new Set(unstaffed.map((token) => token.specialization))).map((specialization) => ({
      specialization,
      waitingCount: unstaffed.filter((token) => token.specialization === specialization).length,
      next: unstaffed.find((token) => token.specialization === specialization) || null
    }))
  }, [doctors, tokens])

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <header className="flex flex-col gap-4 border-b border-slate-800 bg-slate-900 px-8 py-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-500">
            <MonitorPlay className="h-9 w-9 text-white" />
          </div>
          <div>
            <h1 className="text-4xl font-black tracking-tight">Queue Cure Live</h1>
            <p className="mt-1 text-slate-400">Hospital-wide doctor status and queue board</p>
          </div>
        </div>
        <div className="text-left md:text-right">
          <div className="font-mono text-5xl font-light tracking-wider">
            {currentTime ? currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'}
          </div>
          <div className="mt-1 text-sm font-bold uppercase tracking-widest text-blue-300">
            {currentTime ? currentTime.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }) : 'Loading live clock'}
          </div>
        </div>
      </header>

      {latestEmergency && (
        <section className="animate-pulse border-b border-red-400 bg-red-600 px-8 py-5">
          <div className="mx-auto flex max-w-screen-2xl items-center justify-center gap-4 text-center">
            <AlertTriangle className="h-10 w-10 shrink-0" />
            <div>
              <p className="text-sm font-black uppercase tracking-[0.25em]">Emergency Alert</p>
              <p className="text-3xl font-black">{latestEmergency.patient_name} | {latestEmergency.specialization} | Token {latestEmergency.token_number}</p>
            </div>
          </div>
        </section>
      )}

      <section className="mx-auto max-w-screen-2xl px-8 py-8">
        <div className="mb-6 grid gap-4 md:grid-cols-4">
          <Metric icon={<Stethoscope className="h-7 w-7" />} label="Doctors" value={doctors.length} />
          <Metric icon={<Users className="h-7 w-7" />} label="Waiting" value={tokens.filter((token) => token.status === 'waiting' || token.status === 'on-hold').length} />
          <Metric icon={<Activity className="h-7 w-7" />} label="Consulting" value={tokens.filter((token) => token.status === 'in-consultation').length} />
          <Metric icon={<AlertTriangle className="h-7 w-7" />} label="Emergencies" value={tokens.filter((token) => token.is_emergency).length} />
        </div>

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {specialtyQueues.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-slate-700 p-16 text-center text-slate-400">
              No doctor profiles are online yet. Ask doctors to open the Doctor Dashboard setup screen.
            </div>
          ) : (
            specialtyQueues.map(({ doctor, current, next, waitingCount, hasEmergency }) => (
              <article key={doctor.id} className={`rounded-2xl border p-6 ${hasEmergency ? 'border-red-500 bg-red-950/30' : 'border-slate-800 bg-slate-900'}`}>
                <div className="mb-6 flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-black">{doctor.doctor_name}</h2>
                    <p className="mt-1 text-blue-300">{doctor.specialization}</p>
                  </div>
                  <StatusPill status={doctor.status} />
                </div>

                <div className="grid gap-4">
                  <QueueStat label="Currently Treating" patient={current?.patient_name || 'Ready'} token={current?.token_number} highlight={current?.is_emergency} />
                  <QueueStat label="Next Up" patient={next?.patient_name || 'No patient waiting'} token={next?.token_number} highlight={next?.is_emergency} />
                  <div className="flex items-center justify-between rounded-xl bg-slate-950/70 p-4">
                    <span className="text-sm font-bold uppercase tracking-wider text-slate-400">Total Waiting</span>
                    <span className="text-4xl font-black text-emerald-300">{waitingCount}</span>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>

        {overflowSpecialties.length > 0 && (
          <div className="mt-8 rounded-2xl border border-amber-400/40 bg-amber-950/30 p-6">
            <h2 className="mb-4 text-xl font-black text-amber-200">Unstaffed Specialty Queues</h2>
            <div className="grid gap-3 md:grid-cols-3">
              {overflowSpecialties.map((item) => (
                <div key={item.specialization} className="rounded-xl bg-slate-950/60 p-4">
                  <p className="font-black">{item.specialization}</p>
                  <p className="mt-1 text-sm text-slate-300">Next: {item.next?.patient_name || 'None'}</p>
                  <p className="mt-3 text-3xl font-black text-amber-200">{item.waitingCount}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </main>
  )
}

function Metric({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return (
    <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900 p-5">
      <div className="text-blue-300">{icon}</div>
      <div className="text-right">
        <p className="text-sm font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <p className="text-4xl font-black">{value}</p>
      </div>
    </div>
  )
}

function StatusPill({ status }: { status: Doctor['status'] }) {
  const styles = {
    active: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
    'in-surgery': 'bg-purple-500/15 text-purple-300 border-purple-400/30',
    'on-break': 'bg-amber-500/15 text-amber-300 border-amber-400/30'
  }

  return (
    <span className={`rounded-full border px-3 py-1 text-sm font-black uppercase tracking-wide ${styles[status]}`}>
      {status.replace('-', ' ')}
    </span>
  )
}

function QueueStat({ label, patient, token, highlight }: { label: string; patient: string; token?: number; highlight?: boolean }) {
  return (
    <div className={`rounded-xl p-4 ${highlight ? 'bg-red-600 text-white' : 'bg-slate-950/70'}`}>
      <div className="mb-2 flex items-center justify-between">
        <span className={`text-sm font-bold uppercase tracking-wider ${highlight ? 'text-red-100' : 'text-slate-400'}`}>{label}</span>
        {token && <span className="rounded-lg bg-white/10 px-2 py-1 font-black">#{token}</span>}
      </div>
      <p className="truncate text-2xl font-black">{patient}</p>
    </div>
  )
}
