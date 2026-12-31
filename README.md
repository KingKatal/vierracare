# Vierra Care Services

### Care that feels like home.

Vierra Care Services provides compassionate in-home support for individuals and families in Red Deer, Alberta, and surrounding communities. Our approach is built around dignity, independence, and peace of mind.

**[Visit Vierra Care Services](https://vierracare.ca)** | **[Request Care](https://vierracare.ca/request)** | **[Contact Us](https://vierracare.ca/contact)**

## Personalized support, where it matters

Every care journey is different. Vierra Care Services makes it easy for families to start a conversation about the support they need and find services that fit their situation.

- Compassionate, person-centred care
- Support designed around individual routines and preferences
- Clear contact and request-care options
- Service delivered across the city and surrounding areas

## Start the conversation

Call **[+1 (403) 877-9886](tel:+14038779886)** or email **[info@vierracare.ca](mailto:info@vierracare.ca)**.

- **Website:** [vierracare.ca](https://vierracare.ca)
- **Address:** 131 Inglewood Drive, Red Deer, AB T4R 0A5
- **WhatsApp:** [Message Vierra Care](https://wa.me/14038779886)

## About this website

This repository contains the source code and content for the Vierra Care Services website. The site is built with Node.js and MySQL, provides pre-rendered public pages, and includes validated enquiry forms and a private administrative inbox.

### Main capabilities

- Public pages for services, care requests, careers, FAQs, contact information, and privacy
- Secure administrator sign-in and enquiry management
- Form validation and MySQL persistence
- Search, filtering, status notes, CSV export, and optional SMTP notifications
- Optional Telegram and browser push alerts with direct links to the protected inbox
- Responsive navigation and mobile-friendly layouts
- Production deployment for GoDaddy Node.js Hosting

### Technology

- Node.js 22
- JavaScript
- MySQL
- Nodemailer
- GoDaddy Node.js Hosting
- Vercel previews

## Development

```bash
npm install
npm run build
npm test
npm start
```

Set environment values according to `.env.example`. Keep database credentials, administrator credentials, session secrets, and SMTP passwords in private environment variables rather than source control.

The server uses `PORT` when provided and defaults to port `3000`. Set `SITE_URL=https://vierracare.ca` for production builds.

## Deployment

The production site is hosted on **GoDaddy Node.js Hosting** and uses a GoDaddy MySQL database. Database TLS certificate verification is enabled by default.

See [docs/deployment.md](docs/deployment.md) for setup and troubleshooting.

## Project structure

- `config/site.js` — shared business details
- `scripts/build.js` — builds public pages and copies static assets
- `server/index.js` — Node.js HTTP server
- `server/api.js` — form and administrator API routes
- `server/store.js` — MySQL persistence
- `server/render.js` — page rendering and route metadata
- `views/` — page templates and shared layout
- `public/` — CSS, JavaScript, images, and fonts
- `test/` — automated tests
- `vercel.json` — preview build configuration

## Updating public information

Update `config/site.js` to change the business phone, WhatsApp number, email, address, hours, or social links. Content in the page templates under `views/pages/` should be reviewed before publication.

## Copyright and usage

Copyright © 2026 Vierra Care Services. All rights reserved.

This repository is public for transparency and collaboration contact, but **no licence to copy, modify, distribute, reuse, or create derivative works is granted**. Access to the source or content does not permit commercial or personal reuse without prior written approval.

See [LICENSE](LICENSE) for the complete terms.
