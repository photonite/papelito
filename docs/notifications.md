# Notifications and email

## Notifications

When someone acts on a todo you share with them, the other person sees a notification in the app. The owner of a board is also told when someone joins it or leaves it, and a person you invite to a board by email, who already has an account, gets a notification they can join from, in addition to the email. Some can also reach you by email or as a push, as chosen per category in the notification settings (the gear in the notifications list, or **Notification settings** in the account menu). Emails and pushes wait 30 seconds and are skipped if they stopped being true or were read in the app first. A notification opens its todo, in the app, from its email and from its push.

Emails are grouped so a burst doesn't flood the inbox: everything due for one person goes in one email, sent once 30 seconds pass with nothing new (at most 5 minutes after the first), and never within 30 minutes of the previous email. Mentions and assignments skip the wait. When a push reached one of the person's devices, its email follows only if it is still unread an hour later. Every email has an unsubscribe link and one-click unsubscribe headers that turn that email's categories off.

In-app notifications need no setup. To see the emails locally:

1. Add the variables from the "Notification emails" section of `.env.example` to your `.env.local`. Set `NOTIFICATIONS_SECRET` to any long random string, `SUPABASE_SECRET_KEY` to the secret key printed by `npx supabase status`, and `APP_URL` to the address you open the app at.
2. Restart Supabase so it exposes the test inbox's SMTP port: `npx supabase stop` then `npx supabase start`. Your data is kept.
3. Restart `npm run dev`. It checks for due emails every 5 seconds.
4. Have the other account finish a todo you shared, don't open the notification, and after about 30 seconds look in the test inbox at http://127.0.0.1:54324. No mail leaves your machine.

## Pushes

Pushes are off until the keys are set; without them, emails go out as if nobody had a device.

1. Make a key pair with `npx web-push generate-vapid-keys` and put it in `.env.local` as `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`, with `VAPID_SUBJECT` set to a `mailto:` address or the app's URL. Restart `npm run dev`.
2. Open the app in Chrome or Edge (not headless: it always refuses notifications), open the notification settings and press **Turn on** for this device.
3. Have the other account mention you and look away: about 30 seconds later the push arrives. Clicking it opens the todo.

On an iPhone or iPad, pushes work only once Papelito is on the home screen (iOS 16.4 or later); the settings and the phone hint say so. Signing out turns push off for that device.

## Invitation emails

When you share a todo with a specific person, Papelito can email them the invitation. It uses the same settings as above, so once notification emails work locally, invitations do too: open a todo, click your photo, enter an address, press **Invite** and look in the test inbox. Invitations are sent immediately and don't need the scheduler.

The email contains your name and the link, nothing about the todo. Each user can send 20 in any 24 hours, counting failed attempts. Without `SMTP_URL`, `MAIL_FROM` and `APP_URL` the app gives you the link to send yourself.

## Sign-in emails

Signing in by email sends one email with a button and a 6-digit code. Papelito writes and sends it, in the visitor's language: Supabase calls `POST /api/auth/send-email` (its Send Email hook) with the code, and the app sends it through `SMTP_URL`. Locally this is set up in `supabase/config.jsonc` and needs `SEND_EMAIL_HOOK_SECRET` in `.env.local` and the app on port 3000; the emails land in the test inbox. The button opens `/auth/confirm`, which works in any browser; the code works where it was asked for. Confirming a passkey change on the Account page sends the code alone, because a link would open the browser instead of the installed app.

On the hosted Supabase project, once:

1. Authentication → Providers: turn on **Email**, with "Confirm email" on. The email says the code and link last 1 hour, so keep "Email OTP expiration" at 3600 seconds.
2. Authentication → Hooks: add a **Send Email** hook of type HTTPS, at `<production domain>/api/auth/send-email`. Generate its secret there and set it as `SEND_EMAIL_HOOK_SECRET` on your host.
3. Authentication → URL Configuration: add `<production domain>/auth/confirm**` to the redirect URLs. Without it Supabase drops the address the app asked for: links lead to the boards, emails lose the visitor's language, and confirmation codes arrive as ordinary sign-in emails.

If sign-in says the email wasn't sent, the hook's answer is in Supabase's auth logs: 401 means the secrets differ, 500 means `SMTP_URL`, `MAIL_FROM` or `APP_URL` is missing or the provider refused the email.

## When deploying

- Point `SMTP_URL` at a real provider (for Resend: `smtps://resend:<api key>@smtp.resend.com:465`) and set `MAIL_FROM` to an address on a domain verified with it, and `APP_URL` to the public URL.
- Have a scheduler call `POST /api/notifications/send` every 15–30 seconds with the header `Authorization: Bearer <NOTIFICATIONS_SECRET>`. It fires due reminders, then sends pushes, then emails. The built-in interval only runs in development. Run it less often and reminders, pushes, mentions and assignments arrive late. Reminders depend on this tick: one that can't be sent within an hour of its moment is dropped (a repeating one moves on to its next moment), so a scheduler that stops for longer loses those reminders. See [The scheduler on Supabase](#the-scheduler-on-supabase).
- Set the three VAPID variables from step 1 of "Pushes", with their own key pair. Changing the pair later makes every device turn push on again.

### The scheduler on Supabase

`pg_cron` can run every 30 seconds, which Vercel Cron can't. Do this once, in the production project's SQL editor, not in a migration: the secret stays out of git, and development has its own interval.

1. Under Database → Extensions, turn on `pg_cron` and `pg_net`.
2. Save the app's address and the secret in Vault. Run each line as its own query: if one fails, the whole query is undone, and nothing says the other line was undone too.

   ```sql
   select vault.create_secret('https://<production domain>', 'app_url');
   ```
   ```sql
   select vault.create_secret('<production NOTIFICATIONS_SECRET>', 'notifications_secret');
   ```

   Use the address with no trailing slash, and the secret your production host has, which may differ from the one in `.env.local`. If a name already exists, change its value with `select vault.update_secret(id, '<value>') from vault.secrets where name = '<name>';`.
3. Schedule the call:

   ```sql
   select cron.schedule('send-notifications', '30 seconds', $$
     select net.http_post(
       url := (select decrypted_secret from vault.decrypted_secrets where name = 'app_url') || '/api/notifications/send',
       headers := jsonb_build_object('Authorization', 'Bearer ' ||
         (select decrypted_secret from vault.decrypted_secrets where name = 'notifications_secret')),
       timeout_milliseconds := 25000
     );
   $$);
   ```

4. Check that `select jobid, jobname from cron.job;` lists only this job. After a minute, check the newest runs and what the app answered:

   ```sql
   select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
   select status_code, left(content, 300) as content, error_msg, created from net._http_response order by created desc limit 5;
   ```

   - **200 with `{"sent":…,"pushed":…,"reminded":…}`:** it works.
   - **A failed run with `null value in column "url"`:** `app_url` is missing from Vault.
   - **`Could not resolve hostname`:** `app_url` holds an address that doesn't exist.
   - **401:** `notifications_secret` doesn't match production's `NOTIFICATIONS_SECRET`.
   - **403 or a login page:** your host's deployment protection is blocking the request.

To stop it: `select cron.unschedule('send-notifications');`.

Searching Google contacts while inviting is set up in [Google setup](google-setup.md#contact-suggestions).
