// Client (consumer) profiles: name, address, emergency contact, care plan,
// notes, active/inactive. Admin can add and toggle active status; a fuller
// edit form is intentionally simple (single form, no modal) to keep this
// screen easy to use on a phone too.
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'

const emptyForm = {
  full_name: '',
  address: '',
  home_lat: '',
  home_lng: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
  care_plan: '',
  notes: '',
}

export default function AdminClients() {
  const [clients, setClients] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function loadClients() {
    setLoading(true)
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .order('active', { ascending: false })
      .order('full_name')
    if (error) setError(error.message)
    else setClients(data)
    setLoading(false)
  }

  useEffect(() => {
    loadClients()
  }, [])

  async function handleAdd(e) {
    e.preventDefault()
    setError('')
    if (!form.full_name || !form.address) {
      setError('Name and address are required.')
      return
    }
    setSaving(true)
    const payload = {
      ...form,
      active: true,
      home_lat: form.home_lat === '' ? null : parseFloat(form.home_lat),
      home_lng: form.home_lng === '' ? null : parseFloat(form.home_lng),
    }
    const { error } = await supabase.from('clients').insert([payload])
    setSaving(false)
    if (error) {
      setError(error.message)
      return
    }
    setForm(emptyForm)
    loadClients()
  }

  async function toggleActive(client) {
    const { error } = await supabase
      .from('clients')
      .update({ active: !client.active })
      .eq('id', client.id)
    if (error) setError(error.message)
    else loadClients()
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-white">Add Client</h2>
        <form onSubmit={handleAdd} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            placeholder="Full name"
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            className="input"
          />
          <input
            placeholder="Address"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="input"
          />
          <div className="sm:col-span-2">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <input
                placeholder="Latitude (for GPS visit check-in)"
                value={form.home_lat}
                onChange={(e) => setForm({ ...form, home_lat: e.target.value })}
                className="input"
              />
              <input
                placeholder="Longitude"
                value={form.home_lng}
                onChange={(e) => setForm({ ...form, home_lng: e.target.value })}
                className="input"
              />
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(form.address || form.full_name || '')}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Find on Maps
              </a>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Optional but required for GPS-verified visit check-in (EVV). Click "Find on Maps," right-click the
              pin → "What's here?", then copy the two numbers shown into Latitude/Longitude.
            </p>
          </div>
          <input
            placeholder="Emergency contact name"
            value={form.emergency_contact_name}
            onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })}
            className="input"
          />
          <input
            placeholder="Emergency contact phone"
            value={form.emergency_contact_phone}
            onChange={(e) => setForm({ ...form, emergency_contact_phone: e.target.value })}
            className="input"
          />
          <textarea
            placeholder="Care plan"
            value={form.care_plan}
            onChange={(e) => setForm({ ...form, care_plan: e.target.value })}
            className="input sm:col-span-2 min-h-20"
          />
          <textarea
            placeholder="General notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className="input sm:col-span-2 min-h-20"
          />
          {error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-50 sm:col-span-2"
          >
            {saving ? 'Saving…' : 'Save Client'}
          </button>
        </form>
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-white">All Clients</h2>
        {loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : clients.length === 0 ? (
          <p className="text-sm text-slate-500">No clients yet.</p>
        ) : (
          <div className="space-y-3">
            {clients.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{c.full_name}</p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">{c.address}</p>
                    <p className="mt-1">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          c.home_lat != null && c.home_lng != null
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {c.home_lat != null && c.home_lng != null ? '📍 GPS check-in enabled' : 'No GPS coordinates on file'}
                      </span>
                    </p>
                    {c.emergency_contact_name && (
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Emergency: {c.emergency_contact_name} · {c.emergency_contact_phone}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        c.active
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {c.active ? 'Active' : 'Inactive'}
                    </span>
                    <button
                      onClick={() => toggleActive(c)}
                      className="text-xs font-semibold text-blue-600 hover:underline"
                    >
                      {c.active ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </div>
                {c.care_plan && (
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                    <span className="font-medium">Care plan:</span> {c.care_plan}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
