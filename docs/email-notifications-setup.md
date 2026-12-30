# ProjectHQ transactional email notifications

The migration queues an email for every user notification. In-app alert preferences do not disable email delivery.

## One-time provider setup
1. Create a Resend account and verify a sender domain/address.
2. Deploy `supabase/functions/notification-email/index.ts` as the `notification-email` Supabase Edge Function.
3. Configure Edge Function secrets: `RESEND_API_KEY`, `PROJECTHQ_FROM_EMAIL` (verified sender), and a long random `PROJECTHQ_WORKER_SECRET`. Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
4. Create a Supabase Database Webhook for INSERT on `public.notification_email_queue`, targeting the `notification-email` function. Add `x-projecthq-worker-secret: <PROJECTHQ_WORKER_SECRET>` and `Content-Type: application/json`.
5. Test with a registered account and confirm the queue row becomes `sent`.

## Events
- New requests notify admins/staff.
- Project status and staff assignment updates use the existing notification triggers.
- Deadline changes notify the registered student.
- Public comments notify the other party; internal admin notes are not sent to students.
- Admin notices can target everyone, students, or admins/staff.
- Guest requests notify the admin team but do not have account email recipients.

Timed reminders (for example, 7 days and 24 hours before a deadline) require a scheduler and are not included in this initial event-based delivery.
