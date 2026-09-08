# ktdevelop web

Corporate portfolio and contact platform built with Next.js, MySQL, and Clean Architecture.

## Production checklist

1. Use **Node 20+** with a long-running process (`npm run build` then `npm start`, Docker, or a Node host). PHP-only shared hosting cannot run this app.
2. Create the empty MySQL database in the host panel first. Do **not** run `npm run db:create` on cPanel.
3. Set `SETUP_SECRET` (12+ chars) and `ADMIN_SESSION_SECRET` (16+ chars) in the host environment, then open `/setup`.
4. After install, sign in at `/admin/login`. Existing databases should run `npm run db:migrate`.
5. Serve the site over HTTPS so admin cookies stay `Secure`. Set `NEXT_PUBLIC_SITE_URL` to the public origin.
6. Confirm `/api/health` returns `{ "ok": true }` after deploy.
7. Optional: set `CONTACT_NOTIFY_TO` plus SMTP settings to email each contact form submission.
8. Optional: set `TRANSLATE_ENABLED=true` and `NEXT_PUBLIC_TRANSLATE_ENABLED=true` to enable the unofficial admin translate helper.

Required environment variables are listed in `.env.example`. Never commit `.env`.

### Sharehost (cPanel + Node.js)

PHP-only shared hosting cannot run this app. Use a plan with **Setup Node.js App** and Node 20+.

```bash
npm run pack:sharehost
```

Upload `dist/ktdevelop-sharehost.zip` outside `public_html`, set the startup file to `app.js`, then open `/setup`. Full Thai steps: `deploy/sharehost/DEPLOY-TH.md`.

### Docker

```bash
docker compose up --build
```

Pass `SETUP_SECRET`, `ADMIN_SESSION_SECRET`, and `DB_PASSWORD` through the environment. Compose will refuse to start if those are missing.

## Tests

```bash
npm test
npm run test:e2e
```
