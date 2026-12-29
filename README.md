# Vierra Care Services

The published Vierra Care Services website is hosted on **GoDaddy Node.js Hosting** at **[https://vierracare.ca](https://vierracare.ca)**. The application targets Node.js 22 and serves a pre-rendered, multi-page website with static assets.

## Website

- **Published site:** [https://vierracare.ca](https://vierracare.ca)
- **Production host:** GoDaddy Node.js Hosting
- **Runtime:** Node.js 22
- **Preview builds:** Vercel, using `vercel.json`

## Local development

```bash
npm install
npm run build
npm start
```

The server listens on `PORT` provided by the host, or port `3000` locally. Set `SITE_URL=https://vierracare.ca` when building production pages so canonical links and the sitemap use the published domain.

## GoDaddy deployment

For GoDaddy Node.js Hosting, select Node.js 22, run `npm run build` as the build command, and start the application with `npm start` (equivalent to `node server/index.js`). The server reads the generated site from `dist/` and supports clean page URLs such as `/contact`.

See [docs/deployment.md](docs/deployment.md) for deployment steps, runtime behavior, and troubleshooting.

## Pages and project structure

The build pre-renders Home, About, Services, Request Care, Careers, FAQ, Contact, Privacy, and a 404 page.

- `config/site.js` — shared business details and address
- `scripts/build.js` — generates pages and copies public assets into `dist/`
- `server/index.js` — Node.js HTTP server used by GoDaddy
- `server/render.js` — page rendering and route metadata
- `views/` — page templates and shared layout
- `public/` — CSS, JavaScript, images, fonts, and other static assets
- `vercel.json` — Vercel static preview configuration

Add a page by creating a template under `views/pages/` and registering its route in `PAGES` in `server/render.js`.

## Forms and admin

The form submissions and admin inbox API still depend on legacy Netlify Functions and Netlify Database. Those services are not part of the GoDaddy Node server; `/api/*` requests return service unavailable until a replacement backend is configured. The `/admin` page itself is static and does not provide a working inbox without that API.

## Before changing public details

Update `config/site.js` to change the phone, WhatsApp number, email, address, hours, or social links. Have the privacy policy reviewed for applicable requirements, and only publish client testimonials with permission.
