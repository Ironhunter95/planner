# My 2027 planner

A private web app for one person. Next.js, TypeScript, Postgres. Installs on a phone or computer and works offline.

## Put it on Vercel

1. **Push this folder to a private GitHub repository**, then import it in Vercel (Add New, Project). Or run `npx vercel` in this folder.
2. **Add a database.** In the Vercel project, open Storage, create a Neon Postgres database and connect it to the project. That sets `DATABASE_URL`. The tables are created by the app the first time you sign in.
3. **Add two environment variables** under Settings, Environment Variables:
   - `APP_PASSWORD`: the password you will type to open the planner, at least 12 characters.
   - `SESSION_SECRET`: a long random value. Make one with `openssl rand -hex 32`.
4. **Redeploy**, so the new variables take effect.
5. Open the address, sign in, and choose `my-plan.json`.

Keep `my-plan.json` out of the repository. `.gitignore` already skips it.

## Install it

- iPhone: open the address in Safari, Share, Add to Home Screen.
- Android: open it in Chrome, menu, Add to Home screen or Install app.
- Computer: Chrome and Edge show an install button in the address bar.

## Run it locally

Copy `.env.example` to `.env.local`, fill it in, then:

    npm install
    npm run dev

## How it is put together

| Path | What it does |
| --- | --- |
| `src/planner/engine.js` | The planner itself: scheduling, views, animations. Plain JavaScript that draws inside an empty shell. |
| `src/planner/store.ts` | Data on the device: local copy, outbox for unsent edits, sync with the server. |
| `src/planner/Planner.tsx` | The shell, first-run import, backup, restore and sign out. |
| `src/app/api/sync` | Reads changes since a revision, writes edits. |
| `src/app/api/login` | Password check, limited to 8 wrong tries per address in 15 minutes. |
| `src/lib/db.ts` | The Postgres connection and tables. |
| `public/sw.js` | Keeps the app's own files on the device for offline use. |

Calendar events live in the `events` collection. They happen on their date; Life items stay due until ticked.

Each item is one row in `planner_docs`: a collection, an id and its fields as JSON.
If two devices change the same field, the last change to reach the server wins.

## Good to know

- Your plan is also stored on each signed-in device. Signing out removes it.
- To sign out every device, change `SESSION_SECRET` and redeploy.
- Backups: Week, "Backup and sign out", Download a backup.
