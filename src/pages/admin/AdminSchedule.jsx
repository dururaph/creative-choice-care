// Weekly calendar: assign a caregiver to a client on a given day/time.
// Mon-Sun grid with prev/next navigation, same shape as a shift.
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'

function startOfWeek(offsetWeeks) {
  const now = new Date()
  const dow = now.getDay()
  const diffToMonday = dow === 0 ? -6 : 1 - dow
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday + offsetWeeks * 7)
}

function toDateStr(d) {
  return d.toISOString().slice(0, 10)
}

export default function AdminSchedule() {
  const [weekOffset, setWeekOffset] = useState(0)
  const [shifts, setShifts] = useState([])
  const [staff, setStaff] = useState([])
  const [clients, setClients] = useState([])
  const [form, setForm] = useState({ staff_id: '', client_id: '', shift_date: '', start_time: '', end_time: '' })
  const [error, setError] = useState('')

  const days = useMemo(() => {
    const monday = startOfWeek(weekOffset)
    return Array.from({ length: 7 }, (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i))
  }, [weekOffset])

  async function loadWeek() {
    const from = toDateStr(days[0])
    const to = toDateStr(days[6])
    const [{ data: shiftRows }, { data: staffRows }, { data: clientRows }] = await Promise.all([
      supabase
        .from('shifts')
        .select('*, profiles:staff_id(full_name), clients:client_id(full_name)')
        .gte('shift_date', from)
        .lte('shift_date', to)
        .order('start_time'),
      supabase.from('profiles').select('id, full_name').eq('role', 'caregiver').order('full_name'),
      supabase.from('clients').select('id, full_name').eq('active', true).order('full_name'),
    ])
    setShifts(shiftRows || [])
    setStaff(staffRows || [])
    setClients(clientRows || [])
  }

  useEffect(() => {
    loadWeek()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekOffset])

  async function handleAddShift(e) {
    e.preventDefault()
    setError('')
    if (!form.staff_id || !form.client_id || !form.shift_date) {
      setError('Caregiver, client, and date are required.')
      return
    }
    const { error } = await supabase.from('shifts').insert([form])
    if (error) {
      setError(error.message)
      return
    }
    setForm({ staff_id: '', client_id: '', shift_date: '', start_time: '', end_time: '' })
    loadWeek()
  }

  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const todayStr = toDateStr(new Date())

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-white">Schedule a Visit</h2>
        <form onSubmit={handleAddShift} className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <select value={form.staff_id} onChange={(e) => setForm({ ...form, staff_id: e.target.value })} className="input col-span-2 sm:col-span-1">
            <option value="">Caregiver…</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
          </select>
          <select value={form.client_id} onChange={(e) => setForm({ ...form, client_id: e.target.value })} className="input col-span-2 sm:col-span-1">
            <option value="">Client…</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
          </select>
          <input type="date" value={form.shift_date} onChange={(e) => setForm({ ...form, shift_date: e.target.value })} className="input" />
          <input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} className="input" />
          <input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} className="input" />
          {error && <p className="col-span-2 text-sm text-red-600 sm:col-span-5">{error}</p>}
          <button type="submit" className="col-span-2 rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-700 sm:col-span-5">
            Schedule
          </button>
        </form>
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Week of {days[0].toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} –{' '}
            {days[6].toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </h2>
          <div className="flex gap-2">
            <button onClick={() => setWeekOffset(weekOffset - 1)} className="rounded-lg border border-slate-300 px-3 py-1 text-sm dark:border-slate-700">‹ Prev</button>
            <button onClick={() => setWeekOffset(0)} className="rounded-lg border border-slate-300 px-3 py-1 text-sm dark:border-slate-700">This Week</button>
            <button onClick={() => setWeekOffset(weekOffset + 1)} className="rounded-lg border border-slate-300 px-3 py-1 text-sm dark:border-slate-700">Next ›</button>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-7">
          {days.map((d, i) => {
            const dateStr = toDateStr(d)
            const dayShifts = shifts.filter((s) => s.shift_date === dateStr)
            return (
              <div
                key={dateStr}
                className={`rounded-xl border p-2 ${
                  dateStr === todayStr ? 'border-blue-500 ring-1 ring-blue-500' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <p className="mb-2 text-xs font-bold uppercase text-slate-400">
                  {dayNames[i]} <span className="block text-sm text-slate-700 dark:text-slate-200">{d.getMonth() + 1}/{d.getDate()}</span>
                </p>
                <div className="space-y-1.5">
                  {dayShifts.length === 0 && <p className="text-xs text-slate-400">No visits</p>}
                  {dayShifts.map((s) => (
                    <div key={s.id} className="rounded-lg border-l-2 border-blue-600 bg-slate-50 p-1.5 text-xs dark:bg-slate-800">
                      <p className="font-bold text-slate-700 dark:text-slate-200">{s.start_time || '—'}{s.end_time ? `–${s.end_time}` : ''}</p>
                      <p className="text-slate-500 dark:text-slate-400">{s.profiles?.full_name} → {s.clients?.full_name}</p>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
