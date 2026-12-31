# Deployment

## Production on GoDaddy

The published site is **https://vierracare.ca**, hosted on GoDaddy Node.js Hosting.

### Application settings

- **Node.js version:** 22
- **Build command:** `npm run build`
- **Start command:** `npm start`
- **Startup file (if the panel asks for one):** `server/index.js`
- **Production site URL:** `SITE_URL=https://vierracare.ca`

`npm start` runs the Node HTTP server. It listens on the `PORT` environment variable supplied by GoDaddy (falling back to `3000` locally), serves generated files from `dist/`, and routes `/api/*` requests to the application backend.

### Required GoDaddy environment variables

Attach the GoDaddy Hosted Database to the app. GoDaddy automatically injects its `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` values into the app; do not copy credentials into source or commit them.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DB_HOST` | Yes | MySQL server hostname |
| `DB_PORT` | No | MySQL port; defaults to `3306` |
| `DB_NAME` | Yes | Database name |
| `DB_USER` | Yes | Database user |
| `DB_PASSWORD` | Yes | Database password |
| `DB_SSL` | No | TLS is enabled by default; set `false` only if GoDaddy confirms the connection is private and does not support TLS |
| `DB_SSL_CA` | No | Optional provider CA certificate when required for TLS verification |
| `ADMIN_USER` | No | Admin username; defaults to `admin` |
| `ADMIN_PASSWORD` | Yes | Admin inbox password, at least 12 characters |
| `SESSION_SECRET` | Yes | Random key of at least 32 bytes used to sign admin sessions |
| `SITE_URL` | Recommended | `https://vierracare.ca`, used in canonical URLs and sitemap |

Generate a session secret locally with:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Do not commit passwords or secrets. Add them only in GoDaddy's private application environment settings.

### Optional email notifications

Set these GoDaddy environment variables to send notifications when forms are submitted:

- `SMTP_HOST`, `SMTP_PORT` (defaults to `587`), `SMTP_SECURE` (`true` or `false`)
- `SMTP_USER` and `SMTP_PASS` when the SMTP server requires authentication
- `MAIL_FROM` and `NOTIFY_TO` to set sender and notification recipient

SMTP is optional. Form submissions are saved to MySQL even when SMTP is not configured.

### Telegram and browser push alerts

Telegram and browser push are optional and do not block form submissions if a provider is unavailable.

1. Create a Telegram bot with [@BotFather](https://t.me/BotFather), then obtain the bot token and the destination chat ID. Start a private chat with the bot (or add it to the target group) so it can deliver alerts.
2. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in GoDaddy's private application settings.
3. Generate one VAPID key pair locally:

   ```bash
   node -e "console.log(JSON.stringify(require('web-push').generateVAPIDKeys()))"
   ```

4. Set the generated `publicKey` and `privateKey` as `WEB_PUSH_PUBLIC_KEY` and `WEB_PUSH_PRIVATE_KEY` in GoDaddy. Also set `WEB_PUSH_CONTACT` to a monitored email address. Never commit the private key or Telegram token.
5. Rebuild and restart. Sign in at `/admin` on each phone or browser and select **Enable browser alerts**. The browser asks for notification permission once.

Alerts contain only the inquiry category and a link to the protected admin inbox, not the person's phone number or care details. Telegram notifications work when the dashboard is closed; browser push requires HTTPS and a browser that supports the Push API. The database user needs permission to create the `admin_push_subscriptions` table. Push subscriptions are saved there and removed automatically when a browser endpoint expires.

### What happens on startup

The app validates its admin settings, connects to MySQL over certificate-validated TLS, and creates the `inquiries` table if it does not exist. The database user therefore needs permission to create tables. If database configuration or connection fails, startup fails and the error is logged rather than presenting a healthy site with non-working submissions. Form endpoints validate their input and rate limit submissions; the in-memory rate limit resets on app restart. Admin routes require a signed, secure, same-site session cookie.

### Deployment checklist

1. Attach the GoDaddy Hosted Database to the app and confirm GoDaddy injects its `DB_*` variables.
2. Deploy the intended GitHub branch or commit to GoDaddy.
3. Select Node.js 22.
4. Configure `npm run build` and `npm start` (or `server/index.js` as the startup file).
5. Add `ADMIN_USER`, `ADMIN_PASSWORD`, and `SESSION_SECRET` to the GoDaddy app's private Secrets; set `SITE_URL=https://vierracare.ca`.
6. Rebuild and restart the Node application.
7. Check the home page and clean routes such as `/about`, `/contact`, and `/privacy`.
8. Test Contact Us, Request Care, and Careers submissions, then sign in at `/admin` and verify the inbox.

### Troubleshooting

- **Gateway error or unreachable site:** confirm GoDaddy is using `npm start` or `server/index.js`, the install/build completed, and the process listens on GoDaddy's assigned `PORT`.
- **App exits during startup:** check GoDaddy's application logs for missing database/admin environment variables, incorrect database credentials, or database access restrictions.
- **Form submissions fail:** verify the MySQL credentials, table creation permissions, and GoDaddy app logs. Check `SMTP_*` separately if the submission saves but email does not arrive.
- **Missing or stale pages:** rebuild after deployment so `dist/` matches the deployed source.
- **Wrong canonical links or sitemap host:** set `SITE_URL=https://vierracare.ca` in the build environment and rebuild.

## Vercel previews

Vercel remains configured for preview/testing in `vercel.json`; it runs `npm run build` and publishes `dist/`. Production hosting and the MySQL-backed API run on GoDaddy.

## Existing inquiry data

The GoDaddy MySQL database starts with an empty inbox. Records in the former Netlify Database are not migrated automatically. Export and securely retain any records that are still needed before retiring or deleting the old Netlify database.
