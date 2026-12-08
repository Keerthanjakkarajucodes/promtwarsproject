# TRACE · Every lost item has a way home

TRACE is an agentic lost-and-found platform for campuses, built for **PromptWars × NIAT_KKH, PS 01: The Lost & Found Detective**.
People report lost or found items; a small team of AI agents matches reports using **images, descriptions, timestamps and locations**, explains every match, verifies ownership through **private, category-specific questions**, notifies the right people, and coordinates the handover until both sides confirm recovery.

> AI suggests, people decide. TRACE never treats AI confidence as proof of ownership.

## The agent workflow

| Agent | What it does | If Gemini is unavailable |
| --- | --- | --- |
| **Intake** | Reads the photo and text and proposes attributes (colour, brand, material, marks) that the reporter confirms | Extracts colour and brand from the text |
| **Matcher** | Stage 1: deterministic pre-filter on category, time window and campus zone (max 5 candidates). Stage 2: Gemini compares photos and descriptions of each candidate pair. Time and place evidence are scored in code. | Keyword overlap for the description; photos marked "unknown" |
| **Verifier** | Picks category templates the finder answered privately, then grades the claimant's answers as consistent / partly / not consistent | Text-overlap grading |
| **Coordinator** | Moves the case through `Open → Possible match → Verification requested → Handoff arranged → Recovered`, sends notifications, and logs every step to the case timeline | Deterministic |

Every lead shows four evidence rows (Photo, Description, Time, Place), a band (Strong / Possible / Weak lead) with a 0 to 100 score, and a "What's uncertain" line.

## Privacy and safety

- Exact locations and the finder's verification answers live in a separate server-only record and are never returned to anyone else.
- Claimants never see the finder's notes or the grading; finders see the answers and the agent's reasons, then decide.
- Questions never ask for passwords, PINs, OTPs, unlock codes or ID numbers, and answers that look like secrets are rejected.
- Uncertain verification goes to the finder for manual review; nobody is rejected automatically. Max 2 attempts.
- Photos are resized and re-encoded in the browser (strips EXIF location) and validated by type and size on the server.
- The Gemini key is only read by the backend from environment variables. Inputs are validated with Zod; requests are rate-limited; sessions are HMAC-signed.

## Stack

- **Web** (`web/`): React + TypeScript + Vite, React Router, GSAP (lazy-loaded, reduced-motion aware), Lucide icons, Google Fonts. Deployed on **Vercel**.
- **API** (`server/`): Node + Express + TypeScript, Zod, Helmet. Deployed on **Render**.
- **Google services**: **Gemini API** (vision + structured JSON) for the Intake, Matcher and Verifier agents; **Cloud Firestore** (Firebase) for reports, matches, verifications, notifications, agent events and images.
- Without Firestore credentials the API runs on an in-memory store seeded with fictional demo data, so the demo never depends on a database.

## Run locally

```bash
npm run install:all
cp server/.env.example server/.env   # add GEMINI_API_KEY (optional) and SESSION_SECRET
npm run dev:api                      # http://localhost:8787
npm run dev:web                      # http://localhost:5173 (proxies /api)
```

## Checks

```bash
npm run check   # typecheck server + web, then all tests
```

Server tests cover scoring, the pre-filter, verification safety rules and a full API journey (report → match → claim → answers → approval → handover → recovered) including privacy assertions. Web tests cover the evidence UI's accessible labelling.

## Deploy

**API on Render**: New → Blueprint → this repo (uses `render.yaml`). Set `GEMINI_API_KEY`, `FIREBASE_SERVICE_ACCOUNT` (service-account JSON, raw or base64) and `CORS_ORIGINS` (your Vercel URL). `SESSION_SECRET` is generated.

**Web on Vercel**: New Project → this repo → Root Directory `web` → set `VITE_API_URL` to the Render URL (e.g. `https://trace-api.onrender.com`).

## Demo path

Open the site and press **Try the demo**. You become *Aanya S.* with a lead waiting for her lost AirPods. Claim it, answer the three private questions (hints are shown for sample data only), switch to *Ravi K.* from the avatar menu to approve, arrange the handover, and confirm from both sides. Sample reports are fictional and labelled "Sample".
