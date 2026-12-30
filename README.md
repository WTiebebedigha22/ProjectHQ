# ProjectHQ

ProjectHQ is a multi-institution academic project support workspace. It helps university students organise legitimate seminar and final-year project support, communicate with a support team, and track progress.

## Live application

https://projecthq-github.vercel.app

## Product scope

- Guest requests without account creation, using name and WhatsApp contact details.
- Student email/password sign-up and sign-in.
- Institution, department, project type, topic, requested chapters, deadline and instructions.
- Transparent quote estimates before submission.
- Student request list and basic admin request/status workspace.
- Main enquiries: WhatsApp 08080957174.
- Guest project requests and submission follow-up: WhatsApp 09063999255.
- Supabase Row Level Security and private document storage foundation.

## Academic integrity

ProjectHQ provides research guidance, tutoring, chapter coaching, editing, formatting, citation support and implementation mentoring. Students remain the authors of all assessed work. The service does not facilitate plagiarism, ghostwriting or evasion of academic integrity checks.

## Pricing defaults

| Service | Price |
| --- | ---: |
| Chapter guidance | ₦25,000 per chapter |
| Implementation mentoring | ₦50,000 |
| PowerPoint preparation | ₦15,000 |
| Formatting and originality review | ₦8,000 |

## Technology

- Next.js 15, React 19 and TypeScript
- Supabase Auth, Postgres, Row Level Security and Storage
- Vercel production hosting

## Local development

1. Install Node.js 22 or later.
2. Install dependencies with `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
5. Run `npm run dev` and open http://localhost:3000.

Never commit Supabase service-role keys, database passwords or other secrets. Only public client configuration belongs in `NEXT_PUBLIC_*` variables.

## Database

The production Supabase project currently tracks these migrations:

- `projecthq_initial_schema`
- `guest_project_requests`
- `guest_request_department_details`
- `public_institution_catalog`

Keep migration SQL under `supabase/migrations` and apply migrations in order when provisioning a fresh environment.

Guest submissions use the restricted `submit_guest_project_request` database function. The browser cannot read guest requests directly from the requests table.

## Current MVP and next modules

The deployed MVP supports guest submissions, authentication, quote calculation, a student request list and basic admin status updates. Detailed milestone workspaces, secure file upload/download, comments, activity history, notifications, staff assignment and financial reporting remain follow-on modules.

## Initial rollout and contact

The pilot institution is Wellspring University, with the data model designed to expand to other institutions.

Main enquiries: 08080957174

Guest project requests: 09063999255
