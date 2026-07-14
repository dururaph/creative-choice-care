// Staff (caregiver) profiles: contact info, certifications with expiration
// dates, and which clients they're assigned to. Creating a login account
// happens via Supabase Auth (invite email) separately -- this screen
// manages the profile data that layers on top of that account.
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'

function certStatus(expirationDate) {
  if (!expirationDate) return { label: 'No expiration', className: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400' }
  const daysLeft = Math.round((new Date(expirationDate) - new Date()) / 86400000)
  if (daysLeft < 0) return { label: 'Expired', className: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300' }
  if (daysLeft <= 30) return { label: `Expires in ${daysLeft}d`, className: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300' }
  return { label: 'Current', className: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' }
}

export default function AdminStaff() {
  const [staff, setStaff] = useState([])
  const [clients, setClients] = useState([])
  const [assignments, setAssignments] = useState([])
  const [certifications, setCertifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [phoneDraft, setPhoneDraft] = useState({})
  const [error, setError] = useState('')
  const [certForm, setCertForm] = useState({ staffId: '', name: '', expiration_date: '' })

  async function loadAll() {
    setLoading(true)
    const [{ data: staffRows }, { data: clientRows }, { data: assignRows }, { data: certRows }] =
      await Promise.all([
        supabase.from('profiles').select('*').eq('role', 'caregiver').order('full_name'),
        supabase.from('clients').select('id, full_name').eq('active', true).order('full_name'),
        supabase.from('assignments').select('*'),
        supabase.from('staff_certifications').select('*'),
      ])
    setStaff(staffRows || [])
    setClients(clientRows || [])
    setAssignments(assignRows || [])
    setCertifications(certRows || [])
    setLoading(false)
  }

  useEffect(() => {
    loadAll()
  }, [])

  // Saves the phone number for a caregiver whose login/profile already
  // exists (created the moment they accept the Supabase invite -- see the
  // "Inviting a new caregiver" note below and the DB trigger in
  // supabase/schema.sql that auto-creates their profiles row).
  async function savePhone(staffId) {
    const phone = phoneDraft[staffId]
    if (phone === undefined) return
    const { error } = await supabase.from('profiles').update({ phone }).eq('id', staffId)
    if (error) setError(error.message)
    else loadAll()
  }

  async function toggleAssignment(staffId, clientId) {
    const existing = assignments.find((a) => a.staff_id === staffId && a.client_id === clientId)
    if (existing) {
      await supabase.from('assignments').delete().eq('id', existing.id)
    } else {
      await supabase.from('assignments').insert([{ staff_id: staffId, client_id: clientId }])
    }
    loadAll()
  }

  async function addCertification(e) {
    e.preventDefault()
    if (!certForm.staffId || !certForm.name) return
    await supabase.from('staff_certifications').insert([
      { staff_id: certForm.staffId, name: certForm.name, expiration_date: certForm.expiration_date || null },
    ])
    setCertForm({ staffId: '', name: '', expiration_date: '' })
    loadAll()
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <h2 className="mb-1 text-base font-bold text-slate-900 dark:text-white">Inviting a New Caregiver</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Creating logins requires Supabase&apos;s service-role key, which must never run in the
          browser. Send the invite from your{' '}
          <a
            href="https://supabase.com/dashboard"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-blue-600 hover:underline"
          >
            Supabase Dashboard → Authentication → Invite user
          </a>{' '}
          instead. Their profile (defaulting to the Caregiver role) is created automatically the
          moment they accept -- then set their phone, certifications, and client assignments right
          here.
        </p>
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-white">Add Certification</h2>
        <form onSubmit={addCertification} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <select value={certForm.staffId} onChange={(e) => setCertForm({ ...certForm, staffId: e.target.value })} className="input">
            <option value="">Select caregiver…</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>{s.full_name}</option>
            ))}
          </select>
          <input placeholder="e.g. CPR/First Aid" value={certForm.name} onChange={(e) => setCertForm({ ...certForm, name: e.target.value })} className="input" />
          <input type="date" value={certForm.expiration_date} onChange={(e) => setCertForm({ ...certForm, expiration_date: e.target.value })} className="input" />
          <button type="submit" className="rounded-lg bg-slate-800 px-4 py-2.5 font-semibold text-white hover:bg-slate-900 dark:bg-slate-700">
            Add
          </button>
        </form>
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-white">Caregivers</h2>
        {loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : staff.length === 0 ? (
          <p className="text-sm text-slate-500">No caregivers yet -- invite one above.</p>
        ) : (
          <div className="space-y-4">
            {staff.map((s) => {
              const myCerts = certifications.filter((c) => c.staff_id === s.id)
              const myAssignments = assignments.filter((a) => a.staff_id === s.id).map((a) => a.client_id)
              return (
                <div key={s.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                  <p className="font-semibold text-slate-900 dark:text-white">{s.full_name}</p>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mb-2">{s.email}</p>
                  <div className="flex gap-2">
                    <input
                      placeholder="Phone number"
                      defaultValue={s.phone || ''}
                      onChange={(e) => setPhoneDraft({ ...phoneDraft, [s.id]: e.target.value })}
                      className="input max-w-xs"
                    />
                    <button
                      onClick={() => savePhone(s.id)}
                      className="rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                    >
                      Save
                    </button>
                  </div>

                  <div className="mt-3">
                    <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-400">Certifications</p>
                    {myCerts.length === 0 ? (
                      <p className="text-sm text-slate-400">None on file</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {myCerts.map((c) => {
                          const status = certStatus(c.expiration_date)
                          return (
                            <span key={c.id} className={`rounded-full px-2 py-0.5 text-xs font-semibold ${status.className}`}>
                              {c.name} · {status.label}
                            </span>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  <div className="mt-3">
                    <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-400">Assigned Clients</p>
                    <div className="flex flex-wrap gap-2">
                      {clients.map((c) => {
                        const assigned = myAssignments.includes(c.id)
                        return (
                          <button
                            key={c.id}
                            onClick={() => toggleAssignment(s.id, c.id)}
                            className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                              assigned
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-300 text-slate-500 hover:border-blue-400 dark:border-slate-700'
                            }`}
                          >
                            {c.full_name}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
