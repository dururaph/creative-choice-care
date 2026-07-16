// Mobile-first "today" screen: the caregiver's list of visits for today,
// each showing client name, time, and visit status (not started / in
// progress / completed). Tapping a visit opens the checklist + start/end
// controls.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabaseClient'
import { useAuth } from '../../contexts/AuthContext'

function toDateStr(d) {
  return d.toISOString().slice(0, 10)
}

export default function CaregiverHome() {
  const { user, profile, signOut } = useAuth()
  const [shifts, setShifts] = useState([])
  const [visitLogs, setVisitLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  async function load() {
    setLoading(true)
    const today = toDateStr(new Date())
    const [{ data: shiftRows }, { data: logRows }] = await Promise.all([
      supabase
        .from('shifts')
        .select('*, clients:client_id(id, full_name, address)')
        .eq('staff_id', user.id)
        .eq('shift_date', today)
        .order('start_time'),
      supabase.from('visit_logs').select('*').eq('staff_id', user.id).gte('started_at', today),
    ])
    setShifts(shiftRows || [])
    setVisitLogs(logRows || [])
    setLoading(false)
  }

  useEffect(() => {
    if (user) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  function statusFor(shiftId) {
    const log = visitLogs.find((l) => l.shift_id === shiftId)
    if (!log) return 'not_started'
    if (log.ended_at) return 'completed'
    return 'in_progress'
  }

  const statusStyles = {
    not_started: { label: 'Not started', className: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400' },
    in_progress: { label: 'In progress', className: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300' },
    completed: { label: 'Completed', className: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' },
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-10 dark:bg-slate-950">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 px-4 py-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Welcome back</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white">{profile?.full_name}</p>
          </div>
          <button onClick={signOut} className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 py-5">
        <h1 className="mb-3 text-base font-bold text-slate-900 dark:text-white">Today&apos;s Visits</h1>
        {loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : shifts.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-400 dark:border-slate-700">
            No visits scheduled for today.
          </p>
        ) : (
          <div className="space-y-3">
            {shifts.map((s) => {
              const status = statusStyles[statusFor(s.id)]
              return (
                <button
                  key={s.id}
                  onClick={() => navigate(`/today/${s.id}`)}
                  className="w-full rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200 transition active:scale-[0.98] dark:bg-slate-900 dark:ring-slate-800"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{s.clients?.full_name}</p>
                      <p className="text-sm text-slate-500 dark:text-slate-400">{s.clients?.address}</p>
                      <p className="mt-1 text-sm font-medium text-slate-600 dark:text-slate-300">
                        {s.start_time || '—'}{s.end_time ? ` – ${s.end_time}` : ''}
                      </p>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${status.className}`}>{status.label}</span>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}
