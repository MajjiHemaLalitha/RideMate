# CampusLift — real, self-hosted student ride sharing

A complete working website and web app: real accounts, real trips, seat requests, live chat, ride codes (driver types the passenger’s code to accept),
live location in the ride window, SOS, trip-share links, cash-only fare records (₹3/km), ratings, support cases,
driver document review and a staff console. **No demo data, no fake numbers.**

## Run it (2 minutes)

You need **Node.js 22.5 or newer** (https://nodejs.org). There is nothing to install — no npm packages.

```bash
cd campuslift
node --no-warnings server.js        # or: npm start
```

Open **http://localhost:3000**. **The first account you create becomes the admin** (staff console at `#/admin`).
Everything is stored in `./data/campuslift.db` (SQLite) and `./data/uploads` (driver documents). Back up that folder.

## First-time setup (as admin)

1. Sign up → you are the admin. Open **Staff console → Operations & settings**:
   campus name, allowed college email domains (e.g. `alc.edu.in`), fare cap, emergency / campus-security numbers.
2. **Pickup zones**: 8 Vijayawada points are pre-loaded — edit, add or block them (add lat/lng to show them on maps).
3. Students sign up → drivers upload licence, RC, insurance → you approve them in **Driver reviews**.
4. The **Pause all ride operations** switch stops new trips and bookings instantly (rides in progress can finish).

## Put it on the internet

Any host that runs Node 22 with a persistent disk works:

- **Render / Railway / Fly.io**: new web service from this folder, start command `node --no-warnings server.js`,
  add a persistent volume mounted at `/data` and set `DATA_DIR=/data`. Set `PUBLIC_URL` to your https address.
- **VPS (any Linux)**: `node --no-warnings server.js` behind Nginx/Caddy for HTTPS; keep it alive with `pm2` or systemd.
- **Docker**: `docker build -t campuslift . && docker run -p 3000:3000 -v campuslift-data:/data campuslift`

> On Vercel, connect a Neon Postgres database (see "Deploy on Vercel" below). Plain static hosting (e.g. Netlify static) is not enough: CampusLift needs its server for accounts, data and live updates.

HTTPS matters: browsers only share live location on `https://` (or `localhost`).

## Email (optional but recommended)

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (see `.env.example`). With SMTP on, new accounts must
enter a 6-digit code from their college email, and "Forgot password" works by email. Without SMTP, accounts are active
immediately and admins reset passwords from **Users → Reset password** (a temporary password is shown).

## What works

| Area | What it does |
|---|---|
| Accounts | Sign up (Find a seat / Offer a ride), log in, email verification + reset (SMTP), change password, download my data, delete account |
| Drivers | Vehicle details, document upload (PDF/JPG/PNG/WebP, private), admin review with reasons, re-review when a document changes |
| Trips | Publish with approved pickup points, fare cap, weekly repeat, cancel (passengers notified) |
| Find & book | Search by place / date / time / pickup point, request a seat at a chosen point, one booking per trip, seat-filled handling |
| Ride | Accept/decline → chat opens → driver "arrived" → passenger reads 4-digit code → driver confirms code + helmet → ride → complete |
| Live | Server-sent events: requests, acceptances, chat and safety updates appear instantly; location every ~15 s only inside the ride window |
| Safety | Press-and-hold SOS (case + location to staff, call 112, WhatsApp/SMS your contact), share live trip link, report, block, emergency contacts |
| Payments | Cash by hand only, ₹3 per km (est. straight-line × 1.3 road factor, rounded up), locked at booking → passenger marks paid → driver confirms → receipt; double payments blocked; disputes open a case. No online payments |
| Commute | Save days + time window; get notified when a matching trip is posted |
| Support | Cases with threaded replies from staff (incl. lost & found) |
| Staff console | Overview, driver reviews, SOS & safety queue, support replies, users (suspend, verify, reset password, make admin), rides & CSV export, pickup zones, settings, broadcast, audit log |

## Edit the site

Source is in `src/`. After editing, rebuild the bundled page: `python3 build.py` → writes `web/index.html`.
The homepage film assets are in `web/assets/` (your two motorcycle clips are `web/assets/clips/a` and `b`).
`tools/film-renderer.html` re-renders the 3D dawn film if you want to change it.

## Before you launch publicly

CampusLift is a platform that connects students; drivers are responsible for their licence, registration and insurance.
Shared rides on private two-wheelers for a fee can be regulated by state transport rules — confirm the position for your
state/college, and publish your grievance officer contact on the Policies page.

## Owner and staff access

- **One owner.** The first account that signs up becomes the owner (full control). To lock ownership to your own email, set `ADMIN_EMAIL=your@email` on the server (in `.env` or Railway → Variables). When that account exists, it is always the owner, even if someone else signed up first.
- **Staff only by the owner.** Only the owner can give or remove staff access: Staff console → Users → *Staff access* (type their account email), or the *Make staff* button on a user row.
- **Staff can:** review drivers, handle SOS/safety and support cases, manage users (not other staff or the owner), routes and pickup zones, and export rides.
- **Owner only:** settings (₹/km fare, road factor, map key, destination), pausing rides, broadcasts, staff access and the audit log.
- Students never see the Staff console link. Nobody can suspend, demote or delete the owner account from the website.

## Deploy on Vercel

The site runs on Vercel with a free **Neon Postgres** database (Vercel's disk is wiped between requests, so the database stores everything, including uploaded driver documents).

1. `npm i -g vercel` then, in this folder, `vercel login` and `vercel` (accept the defaults; `vercel.json` already has the settings).
2. Vercel dashboard → your project → **Storage** → **Create Database** → **Neon** → region **Singapore** → connect it to the project (all environments).
3. **Settings → Environment Variables:** add `ADMIN_EMAIL` = your email (you become the owner).
4. `vercel --prod` to redeploy with the database connected.
5. MapTiler → your key → **Allowed HTTP origins**: add your `https://<project>.vercel.app` address.
6. Open the site and sign up with the `ADMIN_EMAIL` account.

Notes: on Vercel, live updates refresh every ~3 seconds (instead of an open stream), photos are resized before upload and PDFs can be up to 3 MB. Locally, `node server.js` still uses the built-in SQLite file in `data/`. Set `DATABASE_URL` to use Postgres anywhere.
