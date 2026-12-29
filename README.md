# Vierra Care Services

The published Vierra Care Services website is hosted on **GoDaddy Node.js Hosting** at **[https://vierracare.ca](https://vierracare.ca)**. The application targets Node.js 22, serves pre-rendered pages, and runs its forms/admin API with GoDaddy MySQL.

## Website and services

- **Published site:** [https://vierracare.ca](https://vierracare.ca)
- **Production host:** GoDaddy Node.js Hosting
- **Runtime:** Node.js 22
- **Database:** GoDaddy MySQL
- **Preview builds:** Vercel (`vercel.json`)

## Local development

```bash
npm install
npm run build
npm test
npm start
```

The server listens on the `PORT` provided by the host, or port `3000` locally. Set `SITE_URL=https://vierracare.ca` when building production pages so canonical links and the sitemap use the published domain. See `.env.example` for application settings; set real values as private environment variables in GoDaddy, not in Git.

## GoDaddy deployment

Select Node.js 22, run `npm run build`, and start the application with `npm start` (equivalent to `node server/index.js`). Attach the GoDaddy Hosted Database and configure the admin credentials and session secret in the hosting environment. GoDaddy injects the `DB_*` connection settings. On startup, the app verifies the connection and creates the `inquiries` table if needed. Database TLS with certificate verification is enabled by default.

See [docs/deployment.md](docs/deployment.md) for the complete setup and troubleshooting guide.

## Forms and admin inbox

Contact Us, Request Care, and Careers submissions are validated and saved to GoDaddy MySQL. The admin inbox at `/admin` supports sign-in, filters/search, status and notes updates, deletion, and CSV export. Configure SMTP variables to enable email notifications; submissions are still saved if SMTP is not configured.

## Pages and project structure

The build pre-renders Home, About, Services, Request Care, Careers, FAQ, Contact, Privacy, and a 404 page.

- `config/site.js` — shared business details and address
- `scripts/build.js` — generates pages and copies public assets into `dist/`
- `server/index.js` — Node.js HTTP server used by GoDaddy
- `server/api.js` — form and admin API routes
- `server/store.js` — GoDaddy MySQL persistence
- `server/render.js` — page rendering and route metadata
- `views/` — page templates and shared layout
- `public/` — CSS, JavaScript, images, fonts, and other static assets
- `vercel.json` — Vercel static preview configuration

Add a page by creating a template under `views/pages/` and registering its route in `PAGES` in `server/render.js`.

## Existing inquiries

The new GoDaddy database starts with an empty inbox. Existing inquiries stored in the former Netlify Database are not copied automatically; export and securely retain any records you still need before retiring that service.

## Before changing public details

Update `config/site.js` to change the phone, WhatsApp number, email, address, hours, or social links. Have the privacy policy reviewed for applicable requirements, and only publish client testimonials with permission.
