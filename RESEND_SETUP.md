# Resend email setup

EDUsphere sends one-time codes, password reset links, and invitations through Resend's Email API. The default sender is `noreply@edusphere.dcbuilds.in`.

1. Add `edusphere.dcbuilds.in` as a sending domain in Resend. Add the DNS records Resend provides and wait until the domain shows as verified for sending. The website's existing DNS records stay in place.
2. Create a Resend API key with sending access for that domain.
3. In the **same Vercel project's Production environment**, set:

   ```env
   RESEND_API_KEY=<your key>
   APP_URL=https://edusphere.dcbuilds.in
   ```

   `MAIL_REPLY_TO` is optional. Set it only to a mailbox that can receive replies. The sender is fixed to `noreply@edusphere.dcbuilds.in` in the mail service, so `MAIL_FROM` is not needed.
4. Remove unused `GMAIL_USER`, `GMAIL_APP_PASSWORD`, and `MAIL_FROM` variables. Redeploy the Vercel project after changing environment variables.
5. Request an OTP for an address you control and check delivery in Resend's dashboard. No `MAIL_TO` variable is needed; the app supplies each recipient when it sends.

For local development, put `RESEND_API_KEY` in `backend/.env` if you want real email delivery. Without a key, the existing development OTP fallback remains available. Never commit an API key.
