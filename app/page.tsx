import Link from 'next/link'
import { Activity, Users, Stethoscope, MonitorPlay } from 'lucide-react'

export default function Home() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 font-sans text-slate-800">
      
      <div className="text-center mb-16">
        <div className="inline-flex items-center justify-center w-20 h-20 bg-blue-600 rounded-2xl shadow-lg mb-6">
          <Activity className="w-10 h-10 text-white" />
        </div>
        <h1 className="text-5xl font-extrabold tracking-tight text-slate-900 mb-4">Queue Cure &apos;26</h1>
        <p className="text-xl text-slate-500 max-w-2xl mx-auto">
          The next-generation, real-time clinic queue management system. 
          Zero paper. Zero waiting anxiety.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl w-full">
        
        {/* Receptionist */}
        <Link href="/receptionist" className="group bg-white p-8 rounded-3xl shadow-sm border border-slate-200 hover:shadow-xl hover:border-blue-300 transition-all transform hover:-translate-y-1">
          <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
            <Users className="w-7 h-7" />
          </div>
          <h2 className="text-2xl font-bold mb-3">Receptionist</h2>
          <p className="text-slate-500">Manage patient intake, toggle emergency overrides, and monitor the live queue.</p>
        </Link>

        {/* Doctor */}
        <Link href="/doctor" className="group bg-white p-8 rounded-3xl shadow-sm border border-slate-200 hover:shadow-xl hover:emerald-300 transition-all transform hover:-translate-y-1">
          <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
            <Stethoscope className="w-7 h-7" />
          </div>
          <h2 className="text-2xl font-bold mb-3">Doctor Dashboard</h2>
          <p className="text-slate-500">Create a doctor profile, filter by specialization, and manage your own consultation queue.</p>
        </Link>

        {/* Waiting Room */}
        <Link href="/waiting-room" className="group bg-white p-8 rounded-3xl shadow-sm border border-slate-200 hover:shadow-xl hover:purple-300 transition-all transform hover:-translate-y-1">
          <div className="w-14 h-14 bg-purple-50 text-purple-600 rounded-xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
            <MonitorPlay className="w-7 h-7" />
          </div>
          <h2 className="text-2xl font-bold mb-3">Waiting Room TV</h2>
          <p className="text-slate-500">Hospital-wide TV display with doctor status, current patients, next up, and emergency alerts.</p>
        </Link>

      </div>
    </div>
  )
}
