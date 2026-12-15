# CLAUDE.md

> **This repo: Trackbud-admin (on GitHub: `WedingCard-admin`) — the admin app (Vite + React SPA on Cloudflare Workers).** Its siblings are `../Wedding-Card` (the website) and `../Wedding-card-backend` (the API).

Guidance for Claude Code in this repo. **Starting a new chat? Read [HANDOFF.md](HANDOFF.md) first**, then [PLAN.md](PLAN.md). Both are copied, identical, in all three repos: change all three copies together. The website's and the API's CLAUDE.md hold the product's full rules (security, payments, designs); this file covers what's specific to the admin app.

## What this is

The back office, moved out of the website in Phase 11 (2026-12-11): overview, orders and refunds, customers (filters, CSV, suspend/reactivate, sign out everywhere, emails, roles, deletion), designs (catalog fields, HTML page, files), invitation links (take offline / put back online) and the activity log. Admins are accounts with the `ADMIN` role; the API checks the role on every `/v1/admin/*` request.

**No server rendering.** A static SPA: `vite build` → `dist/`, served by Workers Static Assets. The only server code is `worker/index.ts`, which proxies `/api/*` to the API.

## Stack

- Vite **8** (Rolldown), React **19.3**, TypeScript 5.9 strict, React Router **7** (data router, `createBrowserRouter`, lazy page chunks), TanStack Query 5 (suspense queries).
- Tailwind CSS **4** + shadcn/ui `base-nova` (Base UI, not Radix: use the `render` prop, not `asChild`). The theme tokens in `src/index.css` are a copy of the website's `globals.css`; keep them in step.
- Cloudflare Workers + Static Assets (`wrangler.jsonc`), wrangler 4.
- Playwright for browser tests (`e2e/`), against the real API and website.
- pnpm 11 (approve build scripts under `allowBuilds:` in `pnpm-workspace.yaml`). Node ≥ 20.19.

## Commands

| Task | Command |
|---|---|
| Install | `pnpm install` |
| Dev server (http://localhost:5173, `/api` proxied to `API_URL`, default http://localhost:4000) | `pnpm dev` |
| Type check / lint / format | `pnpm typecheck` / `pnpm lint` / `pnpm format` |
| Build | `pnpm build` |
| The real Worker locally (http://localhost:8787, needs `.dev.vars`) | `pnpm preview` |
| Deploy (needs `wrangler login`) | `pnpm deploy` |
| Worker types after changing `wrangler.jsonc` | `pnpm cf-typegen` |
| Browser tests | `pnpm test:e2e`: starts the API, the website and this app if needed, creates and deletes `@e2e.test` accounts through the backend's `pnpm e2e-users`. The API allows 10 sign-ins a minute per IP |

Before presenting work: `pnpm typecheck && pnpm lint && pnpm build`, plus `pnpm test:e2e` when the API and database are available. Don't run this repo's and the website's browser tests at the same time: both delete every `@e2e.test` account when they finish.

## How the code is laid out

- `src/routes.tsx`: every page. Paths are the website's old `/admin/*` paths without the prefix (`/users/:id`, …); the website redirects old links here. Pages are lazy chunks.
- `src/components/admin-shell.tsx`: everything behind sign-in. Signed out → `/login?next=…`; signed in without `ADMIN` → the sign-in page with an explanation. Each page renders inside an error boundary (keyed by path) and `<Suspense>`.
- `src/pages/*`: one file per page. **Data:** `useApi<T>(path)` / `useApiOrNull<T>(path)` (null on 404 → render `<NotFound what="…" />`), or `useSuspenseQueries` with `apiQuery` / `apiQueryOrNull` to load two reads in parallel (`@/lib/api/query`). Paths are API paths (`/admin/orders?…`), called as `/api/v1<path>`.
- `src/pages/account.tsx` (`/account`, the admin's name in the header): the admin's **own** email and password, through the API's `/users/me/email` and `/users/me/password` (the same endpoints as the website's dashboard). Customers' accounts are changed only from their pages, and a customer's password only through a reset email: the admin never sees or sets one.
- `src/components/*`: the admin components (`admin-ui.tsx` has the shared header, tiles, tables, filters, pagination). `src/components/ui/*` are shadcn components.
- After a change, call `useRouter().refresh()` (`@/lib/router`): it re-fetches every loaded read (all query keys start with `"api"`). `push(href)` navigates.
- Links inside the app: `<Link href>` from `@/components/link` (React Router underneath). Links to the website or invitations: a plain `<a>` with `siteUrl(path)` / `inviteUrl(slug)` (`@/lib/invite-url`).
- Filters and searches live in the URL: `useQueryParams()` to read; `<Form action>` from React Router (GET) or links to change them. Uncontrolled inputs that show a URL value need `key={value}` so they reset when it changes.
- Tab titles: `AdminHeader` sets them (`<PageTitle>`, React 19 hoists `<title>`).
- Every API call goes through `apiFetch()` / the query hooks (`@/lib/api/client`): same-origin, refreshes an expired session once and retries (also for `/auth/me`). A 401 anywhere re-checks the session, which sends the admin to sign in.
- **Changing who is signed in** (sign in, sign out) is a full page load (`window.location.assign`), so nothing of the previous session stays in memory.
- Settings: `@/lib/config` (`VITE_SITE_URL`, `VITE_SITE_NAME`, `VITE_INVITE_HOST`, and `REFUND_WINDOW_DAYS`, which mirrors the website's `legalConfig.refundWindowDays`). `VITE_*` values are public: never put a secret in one.

## Rules carried over from the website (non-negotiable)

- Destructive actions need a confirmation dialog that states the consequences (see `user-actions.tsx`).
- Every price shown goes through `money()` (`@/lib/format`); never round a price. Dates are shown in IST.
- Discounts (Phase 12): the API decides what customers pay (`effectivePrice()` in the backend). `@/lib/discount` mirrors its rounding only for the form's "customers pay" preview; never send a computed sale price to the API. Discount dates are typed in India time (`toIstInput` / `fromIstInput`), and `saveTemplate` sends discount fields only when they changed (the API refuses an end date in the past).
- Design previews are `srcdoc` iframes with `PAGE_SANDBOX` (`@/lib/page-sandbox`): never add `allow-same-origin`, and don't add a CSP to the app (previews inherit it, see `public/_headers`).
- The catalog cache on the website is expired by the API after design changes (`CatalogCacheService`); the admin app doesn't need to do anything.
- A new admin action on the API needs its activity-log label in `src/components/activity-list.tsx` (the API's `AdminActionType`).
- Types in `src/lib/api/types.ts` mirror the API's admin responses. When the API changes, update them.
- Never commit `.env*` or `.dev.vars` (only the `.example` files).

## Commits

Commit each repo separately; end commit messages with the attribution line given in the session. Don't merge or push to `main` without the owner's explicit yes.
