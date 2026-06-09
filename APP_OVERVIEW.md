# ExpenseLoop — App Overview

ExpenseLoop is a shared expense tracking app for groups (trips, roommates, couples, offices). Users create groups, add expenses with flexible split methods, and track who owes what. An AI layer (Claude) handles auto-categorization, receipt OCR, and monthly spending insights.

---

## Architecture

| Layer | Technology |
|-------|-----------|
| Mobile app | React Native 0.81.5 / Expo 54 / Expo Router v3 |
| State / routing | Expo Router file-based routing, React Context for auth |
| Backend | FastAPI (Python) + Motor (async MongoDB driver) |
| AI | Claude via Anthropic API (`chat_send` helper) |
| Auth | JWT HS256, bcrypt password hashing |
| Push notifications | Expo Push (FCM/APNs) |
| Currency | Built-in FX rate endpoint, 13 currencies |
| Storage | MongoDB (Motor); SecureStore + AsyncStorage on device |

```
ExpenseLoop/
├── backend/
│   └── server.py          # Single-file FastAPI app (~2500 lines)
├── frontend/
│   ├── app/               # Expo Router screens
│   │   ├── (auth)/        # Login, Signup, Forgot/Reset password
│   │   ├── (tabs)/        # Bottom-tab screens (Home, Groups, Insights, Profile)
│   │   ├── groups/        # Group detail ([id].tsx) + New group
│   │   ├── expense/       # Expense create/edit (new.tsx)
│   │   ├── legal/         # Terms & Privacy
│   │   ├── inbox.tsx      # Notifications + invite inbox
│   │   ├── join.tsx       # Deep-link invite acceptor
│   │   └── onboarding.tsx # First-launch onboarding slides
│   └── src/
│       ├── api.ts          # Typed fetch client (all API methods)
│       ├── auth.tsx        # Auth context (JWT, user state)
│       ├── theme.ts        # Design tokens, helpers, GROUP_COVERS
│       ├── push.ts         # Expo push token registration
│       ├── utils/storage.ts
│       └── components/     # Shared UI components
└── design_guidelines.json  # Source-of-truth design tokens
```

---

## Backend — API Reference

All routes are prefixed by the server base URL. Auth routes are open; all others require `Authorization: Bearer <jwt>`.

### Authentication

| Method | Path | Description |
|--------|------|-------------|
| POST | `/auth/register` | Create account (name, email, password) |
| POST | `/auth/login` | Returns JWT (rate-limited 10/min) |
| GET | `/auth/me` | Current user profile |
| PATCH | `/auth/me` | Update name / default currency |
| DELETE | `/auth/me` | Delete account and all data |
| POST | `/auth/forgot-password` | Send password reset email (5/min) |
| POST | `/auth/reset-password` | Complete reset with token |

### Groups

| Method | Path | Description |
|--------|------|-------------|
| POST | `/groups` | Create group (name, currency, cover, members) |
| GET | `/groups` | List current user's groups |
| GET | `/groups/{id}` | Group detail + members + balances |
| DELETE | `/groups/{id}` | Delete group (creator only) |
| POST | `/groups/{id}/members` | Add member by email |
| DELETE | `/groups/{id}/members/me` | Leave group |
| GET | `/groups/{id}/invites` | Pending invites for group |
| DELETE | `/groups/{id}/invites/{invite_id}` | Cancel invite |
| POST | `/groups/{id}/invite-link` | Generate/return shareable invite code |
| POST | `/groups/{id}/settle-all` | Auto-create settlements for all current-user debts |

### Invite Management

| Method | Path | Description |
|--------|------|-------------|
| POST | `/groups/join` | Join a group by invite code (`{code}`) |
| GET | `/invites/pending` | Pending invites addressed to current user |
| POST | `/invites/{id}/accept` | Accept an invite → joins group |
| POST | `/invites/{id}/decline` | Decline an invite |

### Expenses

| Method | Path | Description |
|--------|------|-------------|
| POST | `/expenses` | Create expense (see split methods below) |
| GET | `/expenses` | List expenses; optionally filter `?group_id=` |
| GET | `/expenses/{id}` | Single expense detail with splits |
| PATCH | `/expenses/{id}` | Update expense fields |
| DELETE | `/expenses/{id}` | Delete expense + its comments |
| GET | `/expenses/by-category` | Expenses filtered by `?category=&days=` (drill-down) |

**Split methods:** `equal` · `exact` (per-person amounts) · `percentage` · `shares` (weighted)

### Expense Comments

| Method | Path | Description |
|--------|------|-------------|
| GET | `/expenses/{id}/comments` | List comments on an expense |
| POST | `/expenses/{id}/comments` | Add a comment (`{body}`) |

### Recurring Expenses

| Method | Path | Description |
|--------|------|-------------|
| POST | `/recurring` | Create a recurring template (weekly/monthly) |
| GET | `/recurring` | List templates; optionally `?group_id=` |
| DELETE | `/recurring/{id}` | Delete a template |

Recurring expenses are **lazily materialized** — when a user loads the dashboard or a group, `_materialize_due_recurring()` creates any overdue expense copies and advances `next_run`. No cron needed.

### Settlements

| Method | Path | Description |
|--------|------|-------------|
| POST | `/settlements` | Record a settlement between two users |
| GET | `/settlements` | List settlements for a group (`?group_id=`) |

### Dashboard & Activity

| Method | Path | Description |
|--------|------|-------------|
| GET | `/dashboard` | Net balance, you-owe/you-are-owed, monthly spend, groups, recent activity. Also materializes recurring expenses and creates lazy settle-up reminders (7-day dedup). |
| GET | `/activity` | Full user activity log |
| GET | `/groups/{id}/balances` | Simplified debt list for a group |

### AI Features

| Method | Path | Description |
|--------|------|-------------|
| POST | `/ai/categorize` | Categorize an expense description → `{category}` |
| POST | `/ai/ocr-receipt` | Extract expense data from a receipt image |
| GET | `/ai/insights` | Narrative spending insights (v1) |
| GET | `/ai/insights/v2` | Month-over-month deltas, 6-month trend, forecast, per-category breakdown + narrative |

### Notifications

| Method | Path | Description |
|--------|------|-------------|
| GET | `/notifications` | List notifications + unread count |
| POST | `/notifications/{id}/read` | Mark one as read |
| POST | `/notifications/read-all` | Mark all as read |
| POST | `/push/register-token` | Register Expo push token |
| POST | `/push/unregister-token` | Unregister token |

### Currency (FX)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/fx/rates` | Exchange rates relative to a base |
| GET | `/fx/convert` | Convert between two currencies |

### Admin

| Method | Path | Description |
|--------|------|-------------|
| GET | `/admin/overview` | Aggregate stats (users, groups, expenses) |
| GET | `/admin/users` | All users |
| GET | `/admin` | HTML admin dashboard UI |

---

## Frontend — Screens

### Tab Navigation

#### Home (`(tabs)/index.tsx`)
The main dashboard. Shows:
- Net balance hero card (you-owe vs you-are-owed)
- Quick action buttons: Add expense, New group, Insights
- Monthly spend card
- AI insights horizontal carousel (up to 3)
- Empty state CTA if user has no groups
- Recent activity feed (up to 8 items)
- Skeleton loaders while fetching; `ErrorState` with retry on failure

#### Groups (`(tabs)/groups.tsx`)
Lists all groups the user belongs to with a gradient cover swatch, member count, currency, and personal balance. Header has:
- **"+" button** → create new group
- **"Join" button** → modal to paste an invite code

#### Insights (`(tabs)/insights.tsx`)
Full spending analytics powered by `/ai/insights/v2`:
- Hero: this-month total + MoM delta chip (▲/▼) + run-rate forecast subtitle
- 6-month trend bar chart (pure View-based, no SVG lib)
- Category rows with proportional bars, icons, and delta chips
- Tap a category → drill-down modal lists individual expenses
- AI narrative insight cards at the bottom

#### Profile (`(tabs)/profile.tsx`)
- User name and email display
- Default currency picker (13 currencies)
- Links to Terms and Privacy
- Logout / delete account

---

### Group Detail (`groups/[id].tsx`)
Two-tab layout:

**Expenses tab**
- Chronological list of expenses with category icon, paid-by, and your share
- Filter by date / category
- Tap expense → opens edit mode in `expense/new.tsx`

**Balances tab**
- Simplified debt list (who owes whom)
- **Settle all** button → confirms and auto-creates settlements for all debts involving current user
- Pending invite management

**Header**
- `LinearGradient` cover banner with group name and type icon
- Member avatars row
- "Invite" modal: add by email, generate shareable link, show QR code (via `api.qrserver.com`), copy code, Share sheet

---

### Expense Create/Edit (`expense/new.tsx`)
Full-featured form:
- Group picker
- Amount + currency
- Description with **AI auto-categorize** button
- Category picker (16 categories with icons)
- "Paid by" member selector
- Split method: Equal · Exact · Percentage · Shares
- Participant selection with per-person input fields
- **Receipt OCR**: pick a photo → `/ai/ocr-receipt` prefills the form
- **Make recurring** toggle (create mode): choose weekly or monthly cadence
- **Comments thread** (edit mode): view and add comments on existing expenses

---

### Inbox (`inbox.tsx`)
- Pending group invites section at top with **Accept** / **Decline** buttons
- Notification feed: group invites, expense added, settled up, settle reminders
- Tap a notification → marks it read and navigates to the relevant group
- Mark-all-read button in header

---

### Auth Screens (`(auth)/`)
- **Login** — email + password, link to forgot password
- **Signup** — name, email, password with validation
- **Forgot Password** — sends reset email
- **Reset Password** — accepts token from email link, new password input

---

### Onboarding (`onboarding.tsx`)
Three-slide horizontal pager on first launch:
1. "Group anything" — use cases
2. "Add an expense in seconds" — split methods
3. "Get AI insights you'll actually use" — Claude insights

On completion: marks `onboarding_done`, triggers Expo push permission request (once, with `push_optin_asked` dedup flag), then navigates to tabs.

---

### Join (`join.tsx`)
Deep-link handler for `expenseloop://join?code=XXXX`. If the user is authenticated, calls `api.joinGroup(code)` and routes to the group. If not authenticated, redirects to login.

---

## Shared Components

| Component | Purpose |
|-----------|---------|
| `Txt` | Typography with 10 variants (h1–h4, bodyLg/Md/Sm, overline) |
| `Button` | 4 variants (primary/secondary/ghost/danger), loading state, haptics |
| `Input` | TextInput with label, error, focus ring |
| `Card` | Container: `default` / `elevated` / `ai` (warm tint) |
| `Avatar` | Initials badge, configurable size and color |
| `Skeleton` | Reanimated shimmer placeholders — `SkeletonCard` and `SkeletonList` |
| `ErrorState` | Wifi-off icon + message + retry button for failed loads |
| `CurrencyPicker` | Modal picker for 13 currencies |
| `AnimatedSplash` | Splash screen animation |

---

## Design System (`theme.ts`)

### Colors

| Token | Value | Usage |
|-------|-------|-------|
| `primary` | `#1E3A2B` | Buttons, accents, active states |
| `primarySoft` | `#E8ECEA` | Icon backgrounds, subtle fills |
| `owe` | `#C84C31` | Amounts you owe (debt) |
| `owed` | `#287554` | Amounts owed to you (credit) |
| `aiAccent` | `#D4A373` | AI insight cards and icons |
| `bg` | `#F7F9F8` | Screen background |
| `paper` | `#FFFFFF` | Card backgrounds |
| `border` | `#E3E8E5` | Dividers, card borders |
| `textPrimary` | `#111812` | Main text |
| `textSecondary` | `#5C6861` | Supporting text |
| `textTertiary` | `#8A9990` | Timestamps, hints |

### Spacing
`xxs` (4) → `xs` (8) → `sm` (12) → `md` (16) → `lg` (24) → `xl` (32) → `xxl` (48) → `xxxl` (64)

### Border Radii
`sm` (8) · `md` (12) · `lg` (16) · `xl` (24) · `xxl` (32) · `pill` (9999)

### Group Cover Gradients
6 presets available via `GROUP_COVERS` / `coverById(id)`:

| ID | Colors |
|----|--------|
| `forest` | `#1E3A2B` → `#287554` |
| `sunset` | `#C84C31` → `#E9C46A` |
| `ocean` | `#457B9D` → `#1E3A2B` |
| `sand` | `#D4A373` → `#8B5E3C` |
| `plum` | `#5C3A6B` → `#C84C31` |
| `slate` | `#5C6861` → `#111812` |

### Categories
16 categories with Feather icons: food, groceries, transport, health, shopping, travel, rent, utilities, entertainment, subscriptions, drinks, sports, education, fees, pets, general.

---

## Key Backend Patterns

**Helpers:**
- `new_id()` — generates MongoDB-safe string IDs
- `now_utc()` — current UTC timestamp as ISO string
- `_log_activity(uid, action, meta)` — writes to `activity` collection
- `_notify_user(uid, type, title, body, data)` — writes to `notifications` collection
- `_compute_group_balances(expenses, settlements)` — net balance per member pair
- `_simplify_debts(balances)` — minimum-transaction debt simplification
- `_build_splits(body, group)` — validates and builds split documents
- `_hydrate_group(g)` — enriches a group doc with member profiles and computed balances
- `_build_expense_doc(body, group, created_by, date)` — shared between `create_expense` and `_materialize_due_recurring`
- `_accept_invite(user_id, invite, via)` — shared between pending-claim and explicit accept
- `_materialize_due_recurring(user_id)` — lazy recurring expense creation
- `_maybe_remind_settle(uid, ...)` — lazy 7-day settle-up reminders
- `chat_send(messages)` / `_parse_insights(text)` — Claude API integration

**MongoDB Collections:**
`users` · `groups` · `group_members` · `invites` · `expenses` · `expense_comments` · `settlements` · `activity` · `notifications` · `push_tokens` · `recurring_expenses`

**Indexes:** `users.email` (unique), `groups.invite_code`, `expense_comments.(expense_id + created_at)`, `recurring_expenses.group_id`, `recurring_expenses.next_run`

---

## Push Notifications

`src/push.ts` handles registration:
1. Checks platform (web/simulator → skip)
2. Sets Android notification channel
3. Requests permission
4. Gets Expo push token via `Notifications.getExpoPushTokenAsync()`
5. Caches token in SecureStore; only calls `/push/register-token` if token changed

Triggered once after onboarding completes (guarded by `push_optin_asked` flag in AsyncStorage).

---

## Deep Links

Scheme: `expenseloop://`

| URL | Handler |
|-----|---------|
| `expenseloop://join?code=XXXX` | `app/join.tsx` |

Configure in `app.json` under `expo.scheme`.

---

## Supported Currencies

USD · EUR · GBP · INR · JPY · CAD · AUD · CHF · CNY · SGD · AED · BRL · MXN
