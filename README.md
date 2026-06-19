# Beacon

The to-do list that knows where you're headed.

Beacon sorts your tasks on an urgent/important matrix, ties each one to a longer-term
vision, and tracks your progress towards those visions. Data is saved in each visitor's
own browser (localStorage) — no account, no backend, no sign-up.

## Run locally
```bash
npm install
npm run dev
```
Then open the printed http://localhost URL.

## Build
```bash
npm run build      # outputs static files to dist/
```

## Deploy to Vercel

### Option A — GitHub (recommended)
1. Push this folder to a new GitHub repository.
2. Go to vercel.com → Add New… → Project → import the repo.
3. Vercel auto-detects Vite (Build Command `npm run build`, Output Directory `dist`).
   Leave the defaults and click Deploy.
4. Every future `git push` redeploys automatically.

### Option B — Vercel CLI
```bash
npm i -g vercel
vercel          # first run links/creates the project
vercel --prod   # deploy to production
```

No environment variables or configuration are needed — it is a fully static site.
