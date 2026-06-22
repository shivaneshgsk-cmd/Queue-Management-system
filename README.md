# Queue Cure

Realtime hospital queue management built with Next.js, Supabase, Tailwind CSS, and Supabase Realtime.

## Screens

- `/receptionist` registers patients with name, age, phone, symptoms, specialization, optional doctor assignment, and emergency priority.
- `/doctor` starts with doctor onboarding, then shows a specialization-filtered dashboard for that doctor.
- `/waiting-room` shows a TV-friendly hospital overview with doctor status, currently treating, next up, total waiting, and emergency alerts.

## Database

For a fresh Supabase project, run `schema.sql` in the SQL editor. For an existing Queue Cure database, run `migration-multi-doctor.sql` instead so existing patient rows are preserved.

The schema includes:

- `doctors`: doctor name, specialization, and current status.
- `tokens`: patient intake data, age, emergency flag, specialization, optional doctor assignment, and queue status.
- `clinic_settings`: average consultation time.
- `call_next_patient(p_doctor_id, p_specialization)`: picks emergency cases first, then the lowest token number for the doctor's specialization.

## Live Sync Logic

1. Receptionist inserts a patient row into `tokens`.
2. Supabase Realtime publishes the row change.
3. Doctor dashboards subscribed to the matching specialization refresh their queue.
4. Waiting-room TV refreshes both `tokens` and `doctors`, recalculating doctor stats client-side.
5. Emergency inserts set `is_emergency = true`, sort first in queues, and trigger flashing alerts on doctor and TV screens.
6. Doctor status updates write to `doctors.status`, which the TV display receives immediately.

## Local Development

Create `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

Run the app:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.
"# Queue-Management-system" 
