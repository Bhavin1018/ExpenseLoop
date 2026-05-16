# ExpenseLoop — PRD

## Vision
A modern, AI-native expense-splitting mobile app. Premium feel, calm fintech aesthetic, fast.

## Scope of v1 (this iteration)
- JWT email/password auth (register, login, /me)
- Multi-currency support (13 currencies preset)
- Groups: create, list, detail, invite by email, types (trip/home/couple/office/friends/other)
- Expenses: create with split methods (equal, exact, percentage), delete (long-press)
- Balance engine: per-group net balances + greedy simplified-debt minimization
- Settlements: record payments, reflected in balances + activity feed
- Dashboard aggregate: you owe / you are owed / net / monthly spend / per-group / activity
- AI (Claude Sonnet 4.5 via Emergent LLM key):
  - Expense auto-categorization (POST /api/ai/categorize)
  - Personalized monthly insights (GET /api/ai/insights) with category & group breakdowns
- Activity log per group

## Stack
- Frontend: Expo SDK 54 + expo-router (file-based tabs+stack), TypeScript, Feather icons
- Backend: FastAPI + Motor (MongoDB) + JWT (PyJWT) + bcrypt
- AI: emergentintegrations (Anthropic Claude Sonnet 4.5)

## Routes
- (auth) login / signup
- (tabs) Home / Groups / Insights / You (Profile)
- groups/new, groups/[id], expense/new

## Design tokens
- Deep Forest Green primary (#1E3A2B), warm Ochre AI accent (#D4A373)
- Material-3 inspired: pill radii on CTAs, 24–32px card radii, generous whitespace
- Typography: Outfit / DM Sans (intent; falls back to system)

## Smart business enhancement
- AI categorization both shortens UX and seeds high-fidelity insight reports — driving stickiness
  and creating an upsell path for AI Pro insights / monthly digest emails in v2.

## Deferred (post-v1)
- OCR receipt scan, push notifications, admin panel, web/desktop, CI/CD pipeline,
  multi-currency exchange-rate conversion (per-expense currency stored, no FX yet).
