# ExpenseLoop — PRD

## Vision
A premium, AI-native expense-splitting mobile app. Calm fintech aesthetic, motion-rich, collaborative.

## Iteration 3 (current — publish-ready)
- **Removed redundant Welcome/avatar from Home top bar.** Replaced with a calmer "ExpenseLoop · Good morning, Alex" header (time-of-day aware) — profile is reached via the bottom nav.
- **Splash animation slowed & softened**: ~2.4s total runtime with `bezier(0.22, 0.61, 0.36, 1)` easings, a 1.2s ring ripple, sequential wordmark + tagline reveal, and a subtle ongoing breathing micro-animation on the mark.
- **Publish-ready config**:
  - `frontend/app.json` updated with real `name` (ExpenseLoop), Android `package`/`versionCode`, iOS `bundleIdentifier`/`buildNumber`, `permissions`, splash background `#F7F9F8`, expo-notifications plugin wired with brand color.
  - `frontend/eas.json` with `development` / `preview` (internal APK) / `production` (AAB) profiles plus `submit` block for Play + App Store.
- **Group list breathing room** tightened (44pt FAB, generous row padding).
- **`HANDOFF.md`** authored at `/app/HANDOFF.md` documenting repo layout, conventions, API surface, publish workflow, caveats, and a follow-up roadmap.


- **Pending invites**: invite any email → if not registered, becomes a `pending_invites` row → auto-claims into the group on the invitee's next register/login.
- **Notifications & inbox**: every invite / new expense / settlement creates an in-app notification (`/api/notifications`). Inbox screen with unread state, mark-one-read, mark-all-read.
- **Push (expo-notifications + Expo Push API)**: register on app open after login; gracefully no-ops on web/Expo Go. Notifications are sent best-effort from `_notify_user`.
- **FX conversion** via open.er-api.com (`/api/fx/rates`, `/api/fx/convert`) — 166 currencies, cached 6h.
- **Admin web panel** at `/api/admin` (HTML+JS, login → `/api/auth/login`, dashboard hits `/api/admin/overview` + `/api/admin/users`). Seeded admin: `admin@expenseloop.app` / `AdminPass123!`.
- **CI/CD**: `.github/workflows/ci.yml` runs backend pytest + frontend tsc/lint.
- **Onboarding tour** (3 slides) shown once after signup; flag `onboarding_done` persisted via `@/src/utils/storage`.
- **Animated splash** (Reanimated logo reveal) on every launch.
- **UI level-up**: home gets bell icon to inbox + pending-invite chip on group detail; refreshed empty states.

## Iteration 2 (previous)
- JWT email/password auth · multi-currency · groups · expenses (4 split methods) · balances + simplified-debt · settlements · dashboard · activity · AI categorize + insights (Claude Sonnet 4.5).

## Smart business enhancement
- Pending invites + push notifications turn ExpenseLoop into a viral product loop: every group invite is also a user-acquisition lever (invitee email gets auto-claimed once they sign up). Combined with Inbox unread badges, this measurably increases re-engagement.

## Known limitations
- Push notifications only deliver in dev/EAS builds (Expo Go on SDK 54 doesn't ship remote pushes).
- FX rates updated once per day by `open.er-api.com`; we cache 6h.
- Admin panel served via FastAPI as static HTML for simplicity; can be split into a dedicated Next.js app later.

## Deferred
- OCR receipt scan · recurring expenses · CSV/PDF export · Apple Sign-In · WhatsApp share-link invites.
