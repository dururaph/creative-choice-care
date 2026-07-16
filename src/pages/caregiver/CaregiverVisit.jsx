// One visit: start/end tap (timestamps saved to visit_logs) + the
// per-visit task checklist (meds, meals, hygiene, mobility, etc). Checklist
// completions are scoped to this shift_id, so each visit gets its own
// independent checklist state even if the same client has two visits today.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabaseClient'
import { useAuth } from '../../contexts/AuthContext'
import { getCurrentPosition, checkGeofence, GEOFENCE_RADIUS_FT } from '../../lib/geo'

export default function CaregiverVisit() {
  const { shiftId } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [shift, setShift] = useState(null)
  const [items, setItems] = useState([])
  const [completions, setCompletions] = useState([])
  const [visitLog, setVisitLog] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [gpsBusy, setGpsBusy] = useState(false)

  async function load() {
    setLoading(true)
    const { data: shiftRow } = await supabase
      .from('shifts')
      .select('*, clients:client_id(id, full_name, address, home_lat, home_lng)')
      .eq('id', shiftId)
      .single()
    setShift(shiftRow)

    if (shiftRow) {
      const [{ data: itemRows }, { data: completionRows }, { data: logRow }] = await Promise.all([
        supabase.from('checklist_items').select('*').eq('client_id', shiftRow.client_id).eq('active', true).order('category'),
        supabase.from('checklist_completions').select('*').eq('shift_id', shiftId),
        supabase.from('visit_logs').select('*').eq('shift_id', shiftId).maybeSingle(),
      ])
      setItems(itemRows || [])
      setCompletions(completionRows || [])
      setVisitLog(logRow || null)
    }
    setLoading(false)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shiftId])

  async function startVisit() {
    setError('')
    setGpsBusy(true)
    let gpsFields = {
      start_lat: null,
      start_lng: null,
      start_distance_ft: null,
      start_within_geofence: null,
    }
    try {
      const pos = await getCurrentPosition()
      const check = checkGeofence(pos.lat, pos.lng, shift.clients?.home_lat, shift.clients?.home_lng)
      gpsFields = {
        start_lat: pos.lat,
        start_lng: pos.lng,
        start_distance_ft: check ? Math.round(check.distanceFt) : null,
        start_within_geofence: check ? check.withinRange : null,
      }
      if (check && !check.withinRange) {
        setGpsBusy(false)
        setError(
          `You are ${Math.round(check.distanceFt)} ft from the client's home, which is outside the ${GEOFENCE_RADIUS_FT} ft check-in radius. Move closer and try again.`
        )
        return
      }
    } catch (gpsErr) {
      // No coordinates on file, permission denied, or unsupported device --
      // still allow the visit to start, just without GPS verification.
      setError(gpsErr.message + ' Visit will start without GPS verification.')
    }

    const { data, error } = await supabase
      .from('visit_logs')
      .insert([{ shift_id: shiftId, staff_id: user.id, client_id: shift.client_id, started_at: new Date().toISOString(), ...gpsFields }])
      .select()
      .single()
    setGpsBusy(false)
    if (error) setError(error.message)
    else setVisitLog(data)
  }

  async function endVisit() {
    setError('')
    setGpsBusy(true)
    let gpsFields = {
      end_lat: null,
      end_lng: null,
      end_distance_ft: null,
      end_within_geofence: null,
    }
    try {
      const pos = await getCurrentPosition()
      const check = checkGeofence(pos.lat, pos.lng, shift.clients?.home_lat, shift.clients?.home_lng)
      gpsFields = {
        end_lat: pos.lat,
        end_lng: pos.lng,
        end_distance_ft: check ? Math.round(check.distanceFt) : null,
        end_within_geofence: check ? check.withinRange : null,
      }
    } catch (gpsErr) {
      // Ending a visit is always allowed regardless of GPS -- a caregiver
      // shouldn't get stuck mid-shift because location failed.
    }

    const { data, error } = await supabase
      .from('visit_logs')
      .update({ ended_at: new Date().toISOString(), ...gpsFields })
      .eq('id', visitLog.id)
      .select()
      .single()
    setGpsBusy(false)
    if (error) setError(error.message)
    else setVisitLog(data)
  }

  async function toggleItem(itemId) {
    const existing = completions.find((c) => c.checklist_item_id === itemId)
    if (existing) {
      await supabase.from('checklist_completions').delete().eq('id', existing.id)
    } else {
      await supabase.from('checklist_completions').insert([
        { checklist_item_id: itemId, shift_id: shiftId, staff_id: user.id, client_id: shift.client_id },
      ])
    }
    load()
  }

  if (loading) return <div className="p-6 text-center text-sm text-slate-500">Loading…</div>
  if (!shift) return <div className="p-6 text-center text-sm text-slate-500">Visit not found.</div>

  const started = !!visitLog
  const ended = !!visitLog?.ended_at

  const grouped = items.reduce((acc, item) => {
    const key = item.category || 'General'
    acc[key] = acc[key] || []
    acc[key].push(item)
    return acc
  }, {})

  return (
    <div className="min-h-screen bg-slate-50 pb-10 dark:bg-slate-950">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <button onClick={() => navigate('/today')} className="text-slate-500 dark:text-slate-400">‹ Back</button>
        <div>
          <p className="font-bold text-slate-900 dark:text-white">{shift.clients?.full_name}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{shift.clients?.address}</p>
        </div>
      </header>

      <main className="mx-auto max-w-md space-y-4 px-4 py-5">
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
          {!started && (
            <button
              onClick={startVisit}
              disabled={gpsBusy}
              className="w-full rounded-xl bg-blue-600 py-3 font-bold text-white active:scale-[0.98] disabled:opacity-60"
            >
              {gpsBusy ? 'Checking location…' : 'Start Visit'}
            </button>
          )}
          {started && !ended && (
            <>
              <p className="mb-1 text-center text-sm text-slate-500 dark:text-slate-400">
                Started at {new Date(visitLog.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
              <GpsStatus distanceFt={visitLog.start_distance_ft} withinGeofence={visitLog.start_within_geofence} />
              <button
                onClick={endVisit}
                disabled={gpsBusy}
                className="mt-3 w-full rounded-xl bg-emerald-600 py-3 font-bold text-white active:scale-[0.98] disabled:opacity-60"
              >
                {gpsBusy ? 'Checking location…' : 'End Visit'}
              </button>
            </>
          )}
          {ended && (
            <>
              <p className="text-center text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                Visit completed: {new Date(visitLog.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} –{' '}
                {new Date(visitLog.ended_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
              <div className="mt-2 flex flex-col items-center gap-1">
                <GpsStatus label="Start" distanceFt={visitLog.start_distance_ft} withinGeofence={visitLog.start_within_geofence} />
                <GpsStatus label="End" distanceFt={visitLog.end_distance_ft} withinGeofence={visitLog.end_within_geofence} />
              </div>
            </>
          )}
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-white">Visit Checklist</h2>
          {items.length === 0 ? (
            <p className="text-sm text-slate-400">No checklist items set up for this client.</p>
          ) : (
            Object.entries(grouped).map(([category, catItems]) => (
              <div key={category} className="mb-4 last:mb-0">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">{category}</p>
                <div className="space-y-2">
                  {catItems.map((item) => {
                    const done = completions.some((c) => c.checklist_item_id === item.id)
                    return (
                      <label
                        key={item.id}
                        className={`flex items-center gap-3 rounded-xl border p-3 transition ${
                          done
                            ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={done}
                          onChange={() => toggleItem(item.id)}
                          className="h-5 w-5 accent-emerald-600"
                        />
                        <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{item.task_text}</span>
                      </label>
                    )
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  )
}

// Small inline badge showing whether a start/end tap was GPS-verified
// against the client's home address. `withinGeofence === null` means the
// client has no coordinates on file yet, so there's nothing to verify
// against -- shown as a neutral "not verified" state, not an error.
function GpsStatus({ label, distanceFt, withinGeofence }) {
  if (withinGeofence == null) {
    return (
      <p className="text-center text-xs text-slate-400">
        {label ? `${label}: ` : ''}No GPS coordinates on file for this client
      </p>
    )
  }
  return (
    <p className={`text-center text-xs font-semibold ${withinGeofence ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
      {label ? `${label}: ` : ''}
      {withinGeofence ? `✓ Verified at client's home (${distanceFt} ft)` : `⚠ ${distanceFt} ft away — outside geofence`}
    </p>
  )
}
