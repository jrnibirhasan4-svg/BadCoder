# BAD CODER

Cloud storage and file sharing. Next.js 15, Supabase (Auth + Postgres with RLS + private Storage), deployed on Vercel.

> **Status:** this code was written without being able to install packages or run a build in the authoring environment. It has been syntax-checked (all 127 TS/TSX files parse) and every `@/` import and named export was checked to resolve, but it has **not been compiled, type-checked or run**. Run `npm install && npm run build` first and expect to fix a few type errors. Then run the test checklist at the bottom.

## 1. Supabase

1. Create a project. Copy the project URL, `anon` key and `service_role` key (Settings > API).
2. SQL Editor: run `supabase/migrations/0001_init.sql`, then `0002_super_admin.sql`.
3. Authentication > Providers > Email:
   - Turn **off** "Confirm email". Registration is instant and sends nothing.
   - Turn **off** "Allow new users to sign up" (Authentication > Sign In / Providers). This is important: sign-up is done by the app's server (`/api/auth/register`) so the blocklist, rate limit and registration switch always apply. Leaving public sign-up on would let someone call Supabase directly with the anon key. The `handle_new_user` trigger still enforces the blocklist as a second layer.
4. Authentication > URL Configuration: set Site URL to your domain and add `https://YOUR-DOMAIN/auth/callback` to Redirect URLs.
5. Authentication > SMTP: configure a sender. It is used only for password reset emails.

Password security is unchanged by skipping verification: Supabase hashes passwords (bcrypt), sessions are httpOnly cookies, and registration/login/reset are rate limited in Postgres.

## 2. Supabase Storage

A private bucket named `badcoder-files` stores every user file. The server creates short-lived signed upload URLs, the browser uploads directly to the bucket, and the server verifies the stored object size and file signature before finalizing quota. Downloads use short-lived signed URLs. The app enforces a 200 MB hard limit; the Supabase project-level upload limit must be at least as high.

The bucket is configured with a 200 MB per-file limit and an allowlist matching the file types accepted by the application. Keep the bucket private; do not enable public access.

## 3. Environment variables

Copy `.env.example` to `.env.local` (and add the same values in Vercel > Settings > Environment Variables). Never prefix secrets with `NEXT_PUBLIC_`.

| Variable | Notes |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://your-domain` |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public |
| `SUPABASE_SERVICE_ROLE_KEY` | server only |
| Supabase Storage | Uses the existing server-only `SUPABASE_SERVICE_ROLE_KEY`; private bucket `badcoder-files` |
| `OWNER_EMAIL` | the one email allowed to be Super Admin |
| `SHARE_COOKIE_SECRET` | 32+ random characters (`openssl rand -base64 48`) |
| `CRON_SECRET` | random string; Vercel sends it to the cleanup cron |

## 4. Create the Super Admin

1. Set `OWNER_EMAIL` and deploy.
2. Register that email normally at `/register`.
3. In the Supabase SQL Editor:
```sql
update public.profiles set role = 'super_admin' where lower(email) = lower('owner@example.com');
```
This is deliberately a manual step: no page or API can grant roles. Access needs **both** the database role and a matching `OWNER_EMAIL`. Then open `/admin`. Anyone else gets a 404.

## 5. Deploy

Push to Git, import into Vercel, add the variables. `vercel.json` schedules `/api/cron/cleanup` daily (aborts stale uploads (freeing their reserved quota) and purges trash older than 30 days). Then check **Admin > System Settings > Integration status**.

## Admin area

Overview, Users, Email Blocklist, Account Restrictions, All Files, Text Management, Share Links, Storage Management, Website Customization, Upload Settings, Security Settings, Activity Logs, System Settings. All changes are validated again on the server and important ones are written to `admin_activity_logs`. Opening a user's text is also logged.

Notes on behaviour:
- Block email: normalized (lowercase; for Gmail also dots and `+tag` removed) so variants cannot bypass it. Registration says "This email address is not allowed to register."; login says "Your account access has been restricted." Blocked or suspended users have sessions revoked and every API call is rejected.
- Deleting an account deletes its Supabase Storage objects first and stops if any fail; the admin must type the user's email to confirm.
- Storage Management shows the database ledger and a real bucket scan (capped at 100,000 objects) separately.
- Texts do not count toward storage quota.
- Logo and favicon are stored as small data URLs (250 KB max), not in Supabase Storage.

## Backups

Enable Supabase backups (PITR on paid plans) and Supabase backups if you need recovery from accidental deletion. Secure deletion removes Supabase Storage objects immediately.

## Test checklist (not yet executed)

1. Register with email, password, confirm: you land on the dashboard with no email sent. Wrong confirm, short password, duplicate email each show a clear error.
2. Log out, log in; wrong password shows a clear error; repeated failures get rate limited. Forgot password sends a reset mail.
3. Direct `supabase.auth.signUp` with the anon key is refused (public sign-up off).
4. Blocklist `Test+1@Gmail.com`: registering `test1@gmail.com` is refused; blocking an existing user logs them out and their next API call and login are refused.
5. Suspend a user: sessions end, login says restricted; reactivate: login works.
6. Non-owner opening `/admin` or `/api/admin/*` gets 404/403; try `PATCH` role on a profile via the anon client: it must fail.
7. Upload a small file (single PUT) and a 50 MB file (signed upload) to Supabase Storage; cancel one mid-way and confirm quota is freed; upload a renamed `.exe`/video as `.pdf` and confirm rejection; hit the quota with two parallel uploads.
8. Public link, password link, expiry, download toggle, revoke, and "Revoke all links".
9. Change a user quota, disable uploads globally and per user, change site name and colours, purge trash, delete a test account and confirm its Supabase Storage objects are gone.
10. Verify the `revoke_user_sessions` SQL (deletes from `auth.sessions` / `auth.refresh_tokens`) works on your Supabase version.
