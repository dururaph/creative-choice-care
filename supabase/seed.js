// Seeds demo/placeholder data -- NO real client information, per the
// project ground rules. Run once after applying schema.sql:
//
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=xxxx node supabase/seed.js
//
// Uses the SERVICE ROLE key (never the anon key, and never in the browser --
// this script only ever runs on your own machine/CI) because creating auth
// users requires admin privileges that RLS intentionally keeps away from
// the frontend.
import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = process.env.SUPABASE_URL
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY env vars first (see comment at top of this file).')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

async function createDemoUser({ email, password, full_name, role, phone }) {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true, // demo accounts -- skip the confirmation email
    user_metadata: { full_name, role, phone },
  })
  if (error && !error.message.includes('already been registered')) throw error
  if (data?.user) return data.user
  // Already exists -- look it up instead.
  const { data: list } = await supabase.auth.admin.listUsers()
  return list.users.find((u) => u.email === email)
}

async function main() {
  console.log('Creating demo login accounts…')
  const admin = await createDemoUser({
    email: 'admin@demo.creativechoices.test',
    password: 'DemoPass123!',
    full_name: 'Alex Administrator',
    role: 'admin',
    phone: '555-0100',
  })
  const caregiver1 = await createDemoUser({
    email: 'jordan@demo.creativechoices.test',
    password: 'DemoPass123!',
    full_name: 'Jordan Rivera',
    role: 'caregiver',
    phone: '555-0101',
  })
  const caregiver2 = await createDemoUser({
    email: 'sam@demo.creativechoices.test',
    password: 'DemoPass123!',
    full_name: 'Sam Nguyen',
    role: 'caregiver',
    phone: '555-0102',
  })
  console.log('Accounts ready:', [admin, caregiver1, caregiver2].map((u) => u.email))

  console.log('Seeding demo clients…')
  const { data: clients, error: clientErr } = await supabase
    .from('clients')
    .insert([
      {
        full_name: 'Pat Morgan (Demo)',
        address: '123 Maple St, Springfield',
        emergency_contact_name: 'Casey Morgan',
        emergency_contact_phone: '555-0200',
        care_plan: 'Assist with morning medication, light meal prep, and mobility support.',
        notes: 'Prefers a quiet environment in the mornings.',
        active: true,
      },
      {
        full_name: 'Robin Lee (Demo)',
        address: '456 Oak Ave, Springfield',
        emergency_contact_name: 'Jamie Lee',
        emergency_contact_phone: '555-0201',
        care_plan: 'Evening check-in, medication reminder, and hygiene assistance.',
        notes: 'Enjoys chatting about gardening.',
        active: true,
      },
    ])
    .select()
  if (clientErr) throw clientErr
  console.log('Clients:', clients.map((c) => c.full_name))

  console.log('Seeding certifications…')
  await supabase.from('staff_certifications').insert([
    { staff_id: caregiver1.id, name: 'CPR/First Aid', issued_date: '2025-01-15', expiration_date: '2026-01-15' },
    { staff_id: caregiver1.id, name: 'Background Check', issued_date: '2025-06-01', expiration_date: '2027-06-01' },
    { staff_id: caregiver2.id, name: 'CPR/First Aid', issued_date: '2024-03-01', expiration_date: '2026-03-01' },
  ])

  console.log('Seeding assignments…')
  await supabase.from('assignments').insert([
    { staff_id: caregiver1.id, client_id: clients[0].id },
    { staff_id: caregiver2.id, client_id: clients[1].id },
  ])

  console.log('Seeding checklist templates…')
  const { data: checklistItems } = await supabase
    .from('checklist_items')
    .insert([
      { client_id: clients[0].id, task_text: 'Administer morning medication', category: 'Medication' },
      { client_id: clients[0].id, task_text: 'Prepare and serve breakfast', category: 'Meals' },
      { client_id: clients[0].id, task_text: 'Assist with morning hygiene routine', category: 'Hygiene' },
      { client_id: clients[0].id, task_text: 'Short walk / mobility exercise', category: 'Mobility' },
      { client_id: clients[1].id, task_text: 'Administer evening medication', category: 'Medication' },
      { client_id: clients[1].id, task_text: 'Prepare and serve dinner', category: 'Meals' },
      { client_id: clients[1].id, task_text: 'Assist with evening hygiene routine', category: 'Hygiene' },
    ])
    .select()

  console.log('Seeding this week\'s shifts…')
  const today = new Date()
  const todayStr = today.toISOString().slice(0, 10)
  const tomorrow = new Date(today.getTime() + 86400000).toISOString().slice(0, 10)

  await supabase.from('shifts').insert([
    { staff_id: caregiver1.id, client_id: clients[0].id, shift_date: todayStr, start_time: '08:00', end_time: '10:00' },
    { staff_id: caregiver2.id, client_id: clients[1].id, shift_date: todayStr, start_time: '17:00', end_time: '19:00' },
    { staff_id: caregiver1.id, client_id: clients[0].id, shift_date: tomorrow, start_time: '08:00', end_time: '10:00' },
  ])

  console.log('\nDone! Demo logins (password for all: DemoPass123!):')
  console.log('  Admin:     admin@demo.creativechoices.test')
  console.log('  Caregiver: jordan@demo.creativechoices.test')
  console.log('  Caregiver: sam@demo.creativechoices.test')
}

main().catch((err) => {
  console.error('Seed failed:', err.message)
  process.exit(1)
})
