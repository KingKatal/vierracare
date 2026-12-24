# Vierra Care Services — Website

Static multi-page site with custom animations (no framework, fast on mobile data), pre-rendered at build time and served by a Node.js 22 HTTP server.

## Run it
```bash
npm install
npm run build            # renders pages into dist/
npm start                # serves dist/ on PORT (defaults to 3000)
```

## Before going live (important)
1. **Edit `config/site.js`**: phone, WhatsApp number, email, address, hours, social links. Every page updates.
2. **Set `SITE_URL` in the GoDaddy build environment** to `https://vierracare.ca` so generated canonical URLs and the sitemap use the published domain.
3. **Photos** — `public/img/` already ships web-optimised care photos (`hero-1..4.jpg` hero slides, `care-1..8.jpg` gallery, `frame-home.jpg` / `frame-about.jpg` tall frames). To swap in new ones, drop the source into the folder and re-crop at the same aspect (hero 900×1170, care 1600×1067, frame 900×1035) so the layouts keep lining up.
4. Have the privacy policy (`views/pages/privacy.html`) reviewed for your country's rules.
5. Add real client testimonials only once you have permission from real clients.

## Pages
Home · About · Services · Request Care (3-step form) · Careers (application form) · FAQ · Contact · Privacy · 404

## Admin inbox — `/admin`
The admin page is served at `/admin`, but its login and inbox API require the Netlify backend and are not available on GoDaddy.

## Email alerts (optional)
SMTP settings are used by the legacy Netlify form functions; they do not enable form submissions on GoDaddy.

## Deploy
For GoDaddy Node.js Hosting, select Node.js 22, use `npm run build` as the build command, and set `server/index.js` as the startup file (or use `npm start`). The server listens on the port provided by the host and serves the generated files from `dist/`, including clean URLs such as `/contact`.

The form and admin API endpoints currently depend on Netlify Functions and Netlify Database. They are not available on GoDaddy; requests to `/api/*` return an explicit service-unavailable response until an API and database are configured for that host. `vercel.json` separately configures Vercel to publish the same static build.

## Structure
config/site.js (business details) · scripts/build.js (static page renderer) · netlify/functions/ (form + admin API) · db/ (schema + queries) · server/ (auth, mailer, templating) · views/ (layout, partials, pages, admin) · public/ (css, js, img, fonts)

Add a page: create `views/pages/name.html`, register it in `PAGES` in `server/render.js`.
