# Deployment

## Production on GoDaddy

The published site is **https://vierracare.ca**, hosted on GoDaddy Node.js Hosting.

### Application settings

- **Node.js version:** 22
- **Build command:** `npm run build`
- **Start command:** `npm start`
- **Startup file (if the panel asks for one):** `server/index.js`
- **Production site URL during build:** `SITE_URL=https://vierracare.ca`

`npm start` runs the Node HTTP server. It listens on the `PORT` environment variable supplied by GoDaddy (falling back to `3000` for local use) and serves the files generated in `dist/`. Run the build before starting the server.

### Deployment checklist

1. Deploy the intended GitHub branch or commit to GoDaddy.
2. Set Node.js to version 22.
3. Configure the build command as `npm run build`.
4. Configure the start command as `npm start`, or the startup file as `server/index.js`.
5. Set `SITE_URL` to `https://vierracare.ca` for the build environment.
6. Rebuild and restart the Node application.
7. Check the home page and clean routes such as `/about`, `/contact`, and `/privacy`.

### Troubleshooting

- **Gateway error or unreachable preview:** confirm GoDaddy is using `npm start` or `server/index.js`, the install/build completed, and the application starts listening on GoDaddy's assigned `PORT`.
- **Missing or stale pages:** rebuild after deployment so `dist/` matches the checked-out source.
- **Wrong canonical links or sitemap host:** set `SITE_URL=https://vierracare.ca` in the build environment and rebuild.
- **Form or admin API unavailable:** this server only hosts the pages and static files. `/api/*` remains dependent on the legacy Netlify Functions/Database backend and responds with service unavailable on GoDaddy.

## Vercel previews

Vercel is retained for preview/testing and is configured in the repository's `vercel.json` to run `npm run build` and publish `dist/`. This configuration is separate from the GoDaddy production deployment.

## Local verification

```bash
npm install
SITE_URL=https://vierracare.ca npm run build
npm start
```

The build output is written to `dist/`. The Node server uses the runtime `PORT` value supplied by the environment.
