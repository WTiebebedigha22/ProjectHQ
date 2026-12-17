# ProjectHQ

ProjectHQ is a multi-institution academic project support workspace. It helps university students organise legitimate seminar and final-year project support, communicate with a support team, and track progress.

## Product scope

- Guest requests: students can submit a request without creating an account by providing their name and contact details.
- Student accounts: sign up or sign in to track requests, milestones, feedback, files and activity.
- Request builder: institution, faculty, department, project type, topic, requested chapters, deadline, instructions and optional support services.
- Transparent estimates before submission.
- Admin workspace for reviewing requests, assigning staff, updating progress and communicating with students.
- Private document storage and role-based access controls.
- WhatsApp contact workflow for the ProjectHQ support team.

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

- Next.js and TypeScript
- Supabase Auth, Postgres, Row Level Security, Storage and Realtime
- Vercel deployments

## Local development

1. Install Node.js 20 or later.
2. Install dependencies with `npm install`.
3. Create `.env.local` using `.env.example`.
4. Start the development server with `npm run dev`.

Never commit Supabase service-role keys, database passwords, or other secrets. Only public client configuration belongs in `NEXT_PUBLIC_*` variables.

## Deployment

The GitHub repository is connected to the Vercel project **projecthq-github**. Pushes to `main` will trigger deployments once the application source is committed.

The existing production deployment is maintained separately until the complete source is restored and verified.

## Initial rollout

The first pilot institution is Wellspring University. The platform is designed to expand to additional institutions.

## Contact

WhatsApp: 09063999255 · 08080957174
