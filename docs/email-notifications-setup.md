# ProjectHQ transactional email notifications

The database migration creates an email queue for every in-app notification. The queue is independent of each user's optional in-app alert preference.

## Required one-time setup

1. Create a Resend account and verify a sender domain/address.
2. Deploy the `notification-email` Supabase Edge Function from `supabase/functions/notification-email/index.ts`.
3. Set these Edge Function secrets in Supabase:
   - `RESEND_API_KEY`
   - `PROJECTHQ_FROM_EMAIL` (a verified sender, e.g. `ProjectHQ <updates@your-domain.example>`)
   - `PROJECTHQ_WORKER_SECRET` (a long random secret)
   - Supabase provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions.
4. In Supabase Database Webhooks, create an INSERT webhook on `public.notification_email_queue` that calls the `notification-email` Edge Function. Add header `x-projecthq-worker-secret: <PROJECTHQ_WORKER_SECRET>` and `Content-Type: application/json`.
5. Send a test notification to a registered account and confirm the queue row changes to `sent`.

## Events covered by the migration

- New registered student request → admins/staff.
- Project status changes and staff assignments → existing notification flow, emailed automatically.
- Project deadline changes → the student.
- Public feedback/comments → the other party; internal admin notes are excluded from student alerts.
- Admin announcements → selected audience (all users, students, or admins/staff).

Guest requests do not have a registered ProjectHQ account and are not included in account notification emails. Deadline reminder scheduling (for example, 7 days and 24 hours before a due date) should be added after a scheduler is configured; this migration emails deadline changes, not timed reminders.
