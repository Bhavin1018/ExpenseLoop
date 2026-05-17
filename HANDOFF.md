# ExpenseLoop — Agent Handoff Document

This document hands off ExpenseLoop to the next engineer (human or AI agent) with everything needed to continue. Read end-to-end before making changes.

---

## 1. What is ExpenseLoop?

A premium, AI-native mobile expense-splitting app built with:

- **Frontend**: Expo SDK 54 (React Native + expo-router file-based routing), TypeScript
- **Backend**: FastAPI + Motor (async MongoDB), JWT email/password auth, bcrypt
- **AI**: Claude Sonnet 4.5 via Emergent Universal LLM Key (`emergentintegrations`)
- **FX**: open.er-api.com (no API key, 166 currencies, 6h cache)
- **Push**: expo-notifications + Expo Push API (best-effort, gracefully no-ops on web/Expo Go)

The app is **functionally complete for an MVP** with auth, multi-currency groups, expenses (4 split methods), simplified-debt balances, settlements, dashboard, AI insights & categorization, notifications inbox, push registration, pending-invite flow, animated splash, 3-step onboarding, and a static admin web panel.

---

## 2. Repo layout

```
/app
├── backend/
│   ├── server.py                # Single-file FastAPI app (~1k lines). Routers are in-file. TODO: split.
│   ├── admin.html               # Static admin panel served at /api/admin
│   ├── .env                     # MONGO_URL, DB_NAME, JWT_SECRET, EMERGENT_LLM_KEY
│   ├── requirements.txt
│   └── tests/test_iteration2.py # Pytest suite (regression + new features)
├── frontend/
│   ├── app/                     # expo-router file-based screens
│   │   ├── _layout.tsx          # Root: GestureHandlerRootView + SafeAreaProvider + AuthProvider
│   │   ├── index.tsx            # Splash → onboarding / tabs / login
│   │   ├── onboarding.tsx       # 3-slide tour
│   │   ├── inbox.tsx            # Notifications inbox
│   │   ├── (auth)/
│   │   │   ├── _layout.tsx
│   │   │   ├── login.tsx
│   │   │   └── signup.tsx
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx      # Bottom tabs (Home, Groups, Insights, You)
│   │   │   ├── index.tsx        # Home dashboard
│   │   │   ├── groups.tsx
│   │   │   ├── insights.tsx
│   │   │   └── profile.tsx
│   │   ├── groups/
│   │   │   ├── new.tsx
│   │   │   └── [id].tsx
│   │   └── expense/
│   │       └── new.tsx
│   ├── src/
│   │   ├── api.ts               # Typed fetch client (uses EXPO_PUBLIC_BACKEND_URL + /api)
│   │   ├── auth.tsx             # React Context for auth (login/register/logout/refresh)
│   │   ├── push.ts              # registerForPush() — POSTs token to /api/push/register-token
│   │   ├── theme.ts             # Design tokens, CURRENCIES, CATEGORY_META, fmtMoney
│   │   ├── components/          # Txt, Button, Card, Input, Avatar, CurrencyPicker, AnimatedSplash
│   │   └── utils/storage/       # Pre-shipped secure storage (DO NOT swap to AsyncStorage directly)
│   ├── app.json                 # Publish-ready (icons, permissions, bundle IDs)
│   ├── eas.json                 # development / preview / production profiles
│   └── package.json
├── memory/
│   ├── PRD.md
│   └── test_credentials.md      # Seeded users (incl. admin)
├── design_guidelines.json       # Design tokens & screen direction
├── test_reports/                # Latest JSON outputs from testing agent
└── .github/workflows/ci.yml     # GitHub Actions CI
```

---

## 3. Running locally (Emergent container)

Services are managed by supervisor:

```bash
sudo supervisorctl status            # backend / expo / code-server
sudo supervisorctl restart expo
sudo supervisorctl restart backend
tail -n 100 /var/log/supervisor/backend.err.log
```

- Backend listens on `localhost:8001`, all routes prefixed `/api`.
- Frontend Metro serves on `localhost:3000` (mapped to the preview URL).
- MongoDB is local; URL is in `backend/.env` (do not modify).

Sanity:

```bash
curl http://localhost:8001/api/                       # → {"app":"ExpenseLoop","status":"ok"}
curl http://localhost:8001/api/fx/rates?base=USD      # → 166 rates
curl http://localhost:8001/api/admin                  # → HTML of admin panel
```

---

## 4. Auth & seeded accounts

See `/app/memory/test_credentials.md`. Quick list:

| Role     | Email                       | Password       |
|----------|----------------------------|----------------|
| User     | alex@example.com           | password123    |
| User     | sam@example.com            | password123    |
| User     | priya@example.com          | password123    |
| Admin    | admin@expenseloop.app      | AdminPass123!  |

Admin user is seeded automatically on backend startup (`on_startup` event).

---

## 5. Important conventions

- **MongoDB**: Always exclude `_id` via projection (`{"_id": 0}`); always pop it from the dict before returning if you reuse an insert dict. `_log_activity` mutates `doc` — never reuse it after `.insert_one` without popping `_id` first.
- **Routes**: Every backend route must be prefixed with `/api/...` (K8s ingress only routes `/api/*` to FastAPI). Even the admin HTML lives at `/api/admin`.
- **Frontend storage**: ONLY use `@/src/utils/storage`. Don't import `@react-native-async-storage/async-storage` directly.
- **Env**: `EXPO_PUBLIC_BACKEND_URL` is auto-mapped at runtime. Backend `.env` has `MONGO_URL`, `JWT_SECRET`, `EMERGENT_LLM_KEY`.
- **Currencies**: Each expense stores its OWN currency. Cross-currency conversion is done on the fly via `/api/fx/convert` — there is no implicit conversion at write time.

---

## 6. API surface (current)

All under `/api`. Bearer JWT in `Authorization` header.

| Group        | Endpoint                                         | Notes                                                |
|--------------|--------------------------------------------------|------------------------------------------------------|
| Auth         | `POST /auth/register`, `POST /auth/login`        | Returns `{token, user}`. Auto-claims pending invites |
|              | `GET /auth/me`, `PATCH /auth/me`                 |                                                      |
| Groups       | `POST /groups`, `GET /groups`, `GET /groups/{id}`|                                                      |
|              | `POST /groups/{id}/members`                      | Pending-invite if email isn't registered             |
|              | `GET /groups/{id}/invites`, `DELETE …/{id}`      | List + cancel pending invites                        |
|              | `DELETE /groups/{id}`                            | Owner only                                           |
|              | `GET /groups/{id}/balances`                      | Returns `{balances, simplified, profiles, currency}` |
| Expenses     | `POST /expenses`, `GET /expenses?group_id=…`     | 4 split methods: equal/exact/percentage/shares       |
|              | `GET /expenses/{id}`, `DELETE …/{id}`            |                                                      |
| Settlements  | `POST /settlements`, `GET /settlements?group_id=`|                                                      |
| Dashboard    | `GET /dashboard`                                 | Aggregates net, you-owe, you-are-owed, monthly_spend |
| Activity     | `GET /activity`                                  |                                                      |
| AI           | `POST /ai/categorize`, `GET /ai/insights`        | Claude Sonnet 4.5; falls back to defaults on failure |
| Notifications| `GET /notifications`, `POST …/{id}/read`         | + `POST /notifications/read-all`                     |
| Push         | `POST /push/register-token`, `POST …/unregister` |                                                      |
| FX           | `GET /fx/rates?base=USD`, `GET /fx/convert`      | open.er-api.com, 6h cache                            |
| Admin        | `GET /admin` (HTML), `GET /admin/overview`, `GET /admin/users` | admin role only                       |

---

## 7. Testing

- **Backend**: `pytest -q` from `/app/backend` (CI runs same).
- **Frontend e2e**: use the `testing_agent_v3_expo` subagent — it runs Playwright against the preview URL with mobile viewport.
- Use `/app/test_reports/iteration_*.json` for the latest run.

Current state: **56/57 backend tests passing** (the one historical failure — `/admin` returning 404 — has been fixed by moving the admin HTML under `/api/admin`).

---

## 8. Publish workflow

### Mobile (Android + iOS)

1. **One-time setup**:
   - Run `eas init` inside `/app/frontend` to bind to an Expo account; the resulting `projectId` should replace the placeholder in `app.json → extra.eas.projectId`.
   - For Android: create a Play Console service account JSON, drop it at `frontend/secrets/google-play.json`.
   - For iOS: get an App Store Connect API key.

2. **Build & ship**:
   ```bash
   cd frontend
   eas build --profile preview --platform android        # APK for internal testing
   eas build --profile production --platform android     # AAB for Play Store
   eas build --profile production --platform ios
   eas submit --profile production --platform android
   eas submit --profile production --platform ios
   ```

3. **OTA updates**: configure `expo-updates` per profile channel (`development`, `preview`, `production`).

### Backend

- Deploy `/app/backend` (FastAPI) to any container host (Fly.io, Render, AWS Fargate). Make sure `EXPO_PUBLIC_BACKEND_URL` in `eas.json` (and any prod build env) points at the deployed URL.
- MongoDB: provision Atlas or self-hosted; update `MONGO_URL` and `DB_NAME` env vars.
- Set `JWT_SECRET` to a 32+ char random string. Set `EMERGENT_LLM_KEY` (or replace with Anthropic + OpenAI keys + re-wire `_llm_chat`).

### Admin panel

- Reachable at `<backend-url>/api/admin` once backend is deployed. Login uses the same `/api/auth/login` endpoint. Restrict via `_is_admin()` (currently checks `role: "admin"` or `email in ADMIN_EMAILS`).

---

## 9. Known caveats & follow-ups

1. **Push delivery only works in dev/EAS builds.** Expo SDK 54 removed remote pushes from Expo Go. Endpoint + UI are fully wired and gracefully no-op on web/Go.
2. **Background tasks**: `_notify_user` calls Expo Push synchronously in the request path. A future improvement is to schedule via `BackgroundTasks` to keep API latency tight.
3. **server.py is ~1k lines.** Future improvement: split into `routers/` (auth, groups, expenses, ai, notifications, admin) + `services/` (balance, fx, push).
4. **FX rates** are 24h granularity (open.er-api.com free tier). Cached 6h in-process; not persisted.
5. **`/admin` (no /api prefix) returns 404** in production behind K8s ingress; this is expected — use `/api/admin`.
6. **Audit logging**: `_log_activity` covers user-facing events; consider a separate immutable audit log for compliance (PII access, admin actions).
7. **Multi-currency display**: balances within a group are kept in the group's currency. Per-expense currency is stored but cross-currency conversion within a group's balance computation isn't implemented (each expense's amount is summed verbatim). Future: convert each expense to the group's currency at write/read time using the cached FX rates.

---

## 10. Suggested next features (in priority order)

1. **OCR receipt scan** (Google ML Kit or Gemini Vision) → auto-fill description, amount, merchant.
2. **Recurring expenses** (cron in backend + UI for "repeat monthly").
3. **CSV / PDF export** of group expenses.
4. **Apple Sign-In + Emergent Google OAuth** alongside JWT email/password.
5. **WhatsApp/SMS share-link invites** (generate a one-time link that pre-fills pending invite).
6. **AI chat assistant** (existing Claude wiring + `LlmChat` session per conversation; surface as a floating button).
7. **Web app** companion (re-use the same `/api`; Next.js or static Expo Web export).

---

## 11. Quick troubleshooting

| Symptom                                          | Likely cause / fix                                              |
|--------------------------------------------------|-----------------------------------------------------------------|
| `Module not found: @/src/...`                    | `app.json → experiments.tsconfigPaths` must be `true`           |
| Splash hangs forever                              | `storage.secureGet` rejecting; check `@/src/utils/storage` setup|
| AI insights endless retry / 502                   | Emergent LLM key balance low → top up in Profile → Universal Key|
| `/admin` 404                                      | Use `/api/admin` (K8s ingress only routes `/api/*`)             |
| MongoDB ObjectId leaked in JSON                   | Always `{"_id": 0}` projection or `.pop("_id", None)`           |
| Push token registration fails                     | Expo Go on SDK 54 doesn't support remote pushes — expected      |

---

## 12. Contact / context

- **Design guidelines**: `/app/design_guidelines.json` (regenerated by the design agent each iteration).
- **PRD**: `/app/memory/PRD.md`.
- **Test credentials**: `/app/memory/test_credentials.md`.
- **Logs**: `/var/log/supervisor/{backend,expo}.{out,err}.log`.

If you're an AI agent continuing this work: use `testing_agent_v3_expo` after each significant feature, keep MongoDB hygiene strict, and never modify protected env vars (`EXPO_PACKAGER_PROXY_URL`, `EXPO_PACKAGER_HOSTNAME`, `MONGO_URL`).

Welcome aboard. ✦
