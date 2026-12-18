<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project guide

Waypoint is a shared/personal place log. Next.js 16 App Router + React 19 + strict TypeScript, Tailwind v4, Supabase Auth/Postgres/RLS/Realtime, TanStack Query, and server-side OpenStreetMap/Photon place search.

### Commands

- `npm run dev` — local dev server
- `npm run check` — lint + typecheck + unit tests (run before finishing)
- `npm run build` — production build
- `npm run check:rls` — SQL/RLS regression suite; requires `DATABASE_URL` to a Postgres DB with migrations and Supabase auth functions
- `npx supabase db push` — apply migrations to the linked project (do not run against production without approval)

### Architecture

- `src/lib/space.ts` — pure domain rules (verdict, seeds, categories/hike details, dates, tags); no React/Supabase imports
- `src/lib/queries.ts` / `mutations.ts` — browser data access, cache invalidation, realtime
- `src/app/api/**` — authenticated, space-scoped route handlers; validate `spaceId` and verify membership
- `src/lib/osm-places.ts` — the only place-provider integration (Photon/OSM)
- `src/app/app/layout.tsx` — resolves the user's spaces and selected space (`wp_space` cookie)
- `src/components/stats-header.tsx` — per-space stats; user selection/hidden state is browser-local (`localStorage`)
- `supabase/migrations/` — append a new migration for schema changes; keep RLS in the DB
- `scripts/check-rls.mjs` — RLS regression coverage; extend it for any new table/RPC/space rule

### Domain rules

- `spaces.kind` is `personal` or `shared`. New accounts get a personal space from the signup trigger in Postgres, not client code.
- Personal spaces have exactly one owner/member and never have invites. Shared spaces are joinable by invite (currently capped at two members); users may have multiple shared spaces.
- Access is membership-only through RLS. Never add per-row visibility flags or use the service role key for app data/stats.
- `places` are scoped per space with `unique (space_id, google_place_id)`; the same real place in Me and Us is two separate rows. `places.country_code` drives country stats.
- `visits.hike_details` is optional jsonb for hikes. A hike place has category `hike`; `summited: false` still counts as a hike but not a mountain.
- In personal spaces, ratings are just your own rating (no partner reveal/verdict, `would_return` may be null). Reveal/verdict rules apply only to shared spaces.
- Suggestions run per space. Shared suggestions require both members' ratings and must exclude hike history; personal suggestions use only the owner's ratings.
- Stats are computed on read through RLS (`space_stats` view / `my_stats` RPC), never stored in a table. `my_stats` only counts visits added by the caller; the shared-trips toggle stays private to that caller.

### Database conventions

- Every policy gates on `private.is_space_member(space_id)` (or own-row rules); keep `security definer` RPCs with `set search_path = ''`.
- Triggers enforce invariants: one personal member, no personal invites, shared-space `would_return` required, visit marks matching plan done, orphan place cleanup.
- Explicitly grant only the columns/verbs authenticated needs; keep `anon` with no table/RPC access.
- Update `src/lib/supabase/database.types.ts` after schema changes (regenerate with `npm run gen:types` when linked, otherwise maintain manually).
- UI conventions: phone-first, warm paper/ink design, existing `ui.tsx` primitives, no component library. Keep copy explicit about Me vs Us and avoid leaking personal data into shared views.
