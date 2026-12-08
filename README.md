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
- The Gemini key and Firebase service account are only read by the backend from environment variables. Inputs are validated with Zod; requests are rate-limited.

## Accounts and authorization

- **Real accounts** use **Firebase Authentication** (email + password). The browser sends a Firebase ID token; the API verifies it with the Firebase Admin SDK on every request and uses `fb_<uid>` as the owner of reports, claims, notifications and handovers.
- **Authorization is enforced on the server**: only a report's owner sees its private details or can close it; only the lost-item owner can claim a lead; only the finder can approve; only the two people in a match can see or confirm it. Public report responses never include owner ids, exact locations or private answers.
- **Demo people** (Aanya, Ravi, Meera) are shared, labelled demo sessions, never real accounts; their reports are never matched with real people's reports. Anonymous **guests can browse but not write**.

## Help assistant

"Ask TRACE" answers questions about the platform and current reports. It is grounded, not free-form:
1. Platform answers come only from the maintained guide in `server/src/help/faq.ts`; anything else is answered as "not documented".
2. Report questions ("Are any laptops reported lost?") run a deterministic, public-safe search by category and type. Only category, title, a short public summary, approximate area and date reach Gemini, never whole documents, private details or identities.
3. Gemini replies as JSON; only report ids the backend itself returned are shown. User text is wrapped as untrusted input.
4. If Gemini is unavailable or replies badly, the guide answer and search results are returned directly. Input length, turn count and rate (10/min) are limited; message content is never logged.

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

Server tests cover scoring, the pre-filter, verification safety rules, a full API journey with privacy assertions, Firebase token verification (with an injected verifier), cross-account authorization, demo/real separation, public-safe search, and the assistant's grounding, injection handling and fallback. Web tests cover the evidence UI, sign-up/sign-in validation and errors, safe redirects, and the help chat.

## Deploy

**API on Render**: New → Blueprint → this repo (uses `render.yaml`). Set `GEMINI_API_KEY`, `FIREBASE_SERVICE_ACCOUNT` (service-account JSON, raw or base64) and `CORS_ORIGINS` (your Vercel URL). `SESSION_SECRET` is generated.

**Web on Vercel**: New Project → this repo → Root Directory `web` → set `VITE_API_URL` to the Render URL, plus `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID` and `VITE_FIREBASE_APP_ID` from Firebase Console → Project settings → Your apps → Web app. These are public identifiers, not secrets.

**Firebase Authentication**: Firebase Console → Build → Authentication → Get started → Sign-in method → Email/Password → Enable. Then Settings → Authorized domains → add your Vercel domain. The API verifies tokens with the same `FIREBASE_SERVICE_ACCOUNT` it uses for Firestore, so it must belong to the same Firebase project.

## Demo path

Open the site and press **Try the demo**. You become *Aanya S.* with a lead waiting for her lost AirPods. Claim it, answer the three private questions (hints are shown for sample data only), switch to *Ravi K.* from the avatar menu to approve, arrange the handover, and confirm from both sides. Sample reports are fictional and labelled "Sample".
