# Waypoint

A shared place log for two people. Log where you went, rate each stop on your own, say whether you'd go back, keep an Up next list, and get suggestions for somewhere new.

- **Stop** = a visit to a place (the app says "stop", not "visit").
- **Up next** = the wishlist / planned list.
- **Worth returning to** = you both said you'd go back. Computed when displaying, never stored.
- **Suggested waypoints** = places from OpenStreetMap, minus anywhere already in your log.

## Stack

- Next.js 16 (App Router) + React 19 + strict TypeScript
- Tailwind CSS v4
- Supabase: Auth (email + password), Postgres with RLS, Realtime
- TanStack Query for fetching, mutations and cache invalidation
- OpenStreetMap place search via the public [Photon](https://photon.komoot.io/) API — free, no API key, called server-side only
- Vercel for hosting

## Run it locally

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Create a Supabase project** and copy `.env.example` to `.env.local`:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<your-key>
   ```

   Use the **publishable key** from Supabase's API Keys page; the legacy anon key also works via `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Never use a secret or service-role key here. Place search needs no key at all.

   The service role is not used anywhere in this app.

3. **Push the database migration**

   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```

   Or paste [`supabase/migrations/20261217000000_waypoint_schema.sql`](supabase/migrations/20261217000000_waypoint_schema.sql) into the Supabase SQL editor. It creates the tables, RPCs, triggers, RLS policies, grants, and adds the realtime publication tables.

4. **Auth settings** (Supabase dashboard → Authentication → URL Configuration)

   - Site URL: `http://localhost:3000` for local dev, your production URL when deployed.
   - Redirect URLs: add `http://localhost:3000/auth/callback` and `https://<your-domain>/auth/callback`.
   - Email provider: enable it. With "Confirm email" on, sign-up sends a confirmation link that lands on `/auth/callback`; with it off, people go straight into the app.

5. **Place search (nothing to sign up for)**

   - Search and suggestions use free OpenStreetMap data through Photon's public API. There is no key, no billing account and no Google Cloud project involved.
   - The public Photon service is fair-use. The app only calls it on submit, never per keystroke, and makes at most three small requests when loading suggestions.
   - If you later outgrow the public endpoint, self-host Photon and point `PHOTON_ENDPOINT` in [`src/lib/osm-places.ts`](src/lib/osm-places.ts) at your instance. No UI or database changes are needed.
   - OpenStreetMap attribution is shown anywhere search results appear.

6. **Run**

   ```bash
   npm run dev
   ```

   Open http://localhost:3000, start a log, then invite your person from **Us**.

## Deploying to Vercel

- Import the repo into Vercel and add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY` if you're using the legacy anon key) to the project's environment variables. There is no places API key to add.
- Add the production `/auth/callback` URL (and domain) in Supabase Auth URL Configuration.
- Run `npx supabase db push` as part of your release step; Vercel builds do not apply migrations.
- The app is installable as a PWA (manifest, icons, standalone display). The service worker only caches an `/offline` fallback page; it never caches log data or API responses, so you won't see stale entries from the other phone.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Next dev server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test` | Vitest unit tests (verdict, recommendation seeds, OpenStreetMap/Photon parsing) |
| `npm run check` | lint + typecheck + unit tests |
| `npm run gen:types` | Regenerate `src/lib/supabase/database.types.ts` from the linked Supabase project |
| `npm run check:rls` | RLS regression suite against a Postgres DB with the migrations applied |

`src/lib/supabase/database.types.ts` is generated with `supabase gen types`, not written by hand. Regenerate it after any schema migration and commit the result.

## Checking RLS

`npm run check:rls` runs 18 SQL-level checks inside one transaction and rolls everything back. It needs a direct Postgres connection to a database that has the migrations applied and Supabase's `auth.uid()` / `auth.jwt()` available.

With the Supabase CLI's local stack (Docker):

```bash
supabase start
supabase db reset
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run check:rls
```

The suite creates two spaces and several users, then verifies:

- RLS is enabled on all nine public tables and `anon` has no table or RPC access.
- A signed-in non-member reads **zero rows** from `spaces`, `space_members`, `space_invites`, `places`, `visits`, `tags`, `visit_tags`, `visit_ratings` and `plans`, and cannot insert, update or delete rows in someone else's space.
- A member cannot see the other person's rating until they've submitted their own (when the setting is on), cannot edit/delete/forge the other person's rating, and cannot change their own `user_id`, `space_id` or `updated_at`.
- The reveal setting only affects the person toggling it.
- Duplicate `(space_id, google_place_id)` places are rejected; `added_by` / `created_by` can't be spoofed.
- Logging a stop marks the matching Up next plan `done`; removing an unvisited plan cleans up the orphan place.
- Invite codes can't be read by non-members, work once, expire, and are capped at two people per space via row locks.
- `create_space` creates exactly one space per person; direct inserts into `spaces`, `space_members` and `space_invites` are denied.

## How it fits together

### Data model

| Table | Purpose |
| --- | --- |
| `spaces` | One shared log. Name, creator. |
| `space_members` | Two rows per full space. Display name, `hide_partner_until_rated` (default `true`), join date. `unique(user_id)` keeps one space per person. |
| `space_invites` | Single-use invite codes, 14-day expiry, created/redeemed only through RPCs. |
| `places` | One row per place per space: `unique(space_id, google_place_id)`. The column names are kept from the original schema; they now hold the OpenStreetMap id (`osm:n/…`) and OpenStreetMap map link. Places can exist in Up next before any visit. |
| `visits` | A stop: place, date, who added it. Multiple stops per place are allowed. |
| `tags` / `visit_tags` | Shared, lowercased, space-scoped tags on stops ("quiet", "cheap"). |
| `visit_ratings` | One row per person per stop: rating 1–5, optional note, `would_return` (`yes` / `maybe` / `no`). Never merged across people. |
| `plans` | Up next: `idea`, `planned`, or `done`. Partial unique index allows one open plan per place; finished plans stay as history. |

### Rules that live in the database

- **Membership is the only key.** Every policy checks `private.is_space_member(space_id)`; nothing is readable just because you created it.
- **Ratings are per person and private until earned.** The `visit_ratings` SELECT policy hides the other person's row while `hide_partner_until_rated` is on and you haven't rated that stop. This is enforced in Postgres, not just hidden in the UI, so a hidden rating isn't sent to the browser at all.
- **Own-row writes only.** Insert/update/delete policies on `visit_ratings` require `user_id = auth.uid()`; column-level grants stop anyone from moving a rating, changing its owner, or editing another person's row.
- **No direct membership or invite writes.** `create_space(text, text)`, `create_space_invite()` and `redeem_space_invite(text)` are `security definer` RPCs with `search_path = ''`. Row locks serialise invite creation/redemption so a space can't get a third member.
- **Triggers:** inserting a visit marks an open plan for that place `done`; deleting a plan removes its place only if it has no visits and no other plans.
- **Grants:** `anon` has no table or function privileges; `authenticated` gets only the verbs and columns the UI needs.
- **Realtime:** the migration sets `replica identity full` and adds the seven log tables to `supabase_realtime` so refresh events can be filtered by `space_id` and checked against RLS. The client subscribes and invalidates the TanStack Query cache; `refetchOnWindowFocus` covers reconnects.

### Suggestions

`POST /api/suggestions` (authenticated members only):

1. Loads the caller's space data through the RLS-scoped server client. Hidden partner ratings are therefore not part of the calculation until the caller has rated.
2. Picks up to three seeds: places where both people rated a stop 4+ or both said they'd go back, excluding any stop where both said no. Seeds are ranked by qualifying visits, then recency.
3. Turns each seed's category into a keyword and an OpenStreetMap tag filter (e.g. `Cafe` → `cafe` + `amenity:cafe`, `Swimming Pool` → `leisure:swimming_pool` or `leisure:sports_centre`). Unknown categories stay as a plain keyword. Subjective tags like `quiet` or `cheap` aren't searchable in OpenStreetMap, so they're only used as the fallback keyword when a place has no useful category, and in the card's reason line.
4. Searches Photon biased to the seed's coordinates, then keeps only results within 5 km, dedupes them, and removes everything already in the log. Each card carries its reason ("Because you both liked Kettle & Co · quiet, cheap"). Nothing is saved until you tap **Add to Up next**.

`POST /api/places/search`:

- Keyword search anywhere: `{ query }`.
- Near a stop or near me: `{ query, near: { lat, lng, radius, label } }` — radius is clamped to 100 m–50 km. Photon only biases by location, so the server asks for a larger page and then trims strictly to the radius (default 5 km).
- Results rank real places (cafés, museums, shops) ahead of streets or buildings that happen to share the name.
- Near me: the browser's geolocation is used for that request only; it is not stored.
- Log-a-stop passes `includeLogged: true` so revisits reuse the existing place row; suggestion and Up-next searches leave it false so already-logged places are skipped.
- Every API route requires a signed-in member, takes the space from the session rather than the request body, and validates inputs. No API key is used anywhere: place search runs server-side against Photon/OpenStreetMap, with a 10-second timeout and fair-use concurrency (at most three seed searches on the Suggest page). LLM suggestions are not implemented; if added later, every place returned must be checked against OpenStreetMap first.

The public Photon endpoint is fine for two people, but it is a shared free service. It can rate-limit or change its terms. `PHOTON_ENDPOINT` can point at a self-hosted Photon instance without touching anything else.

### UI and states

- Phone-first layout with bottom navigation on mobile and a top nav on desktop; max-width single column for reading.
- Every list has loading, empty and error states: Log, stop detail, Up next, Suggest (both tabs), Us, place search and tag editing.
- Ratings are shown as stars + a clear `Yes / Maybe / No` label. The partner card stays locked until you've saved your own take (unless the setting is off). The verdict banner is computed from visible ratings via `verdictFor` and reads **Worth returning to**, **Mixed**, or **Not for us**.
- Styling is intentional rather than templated: Fraunces + Karla + DM Mono, warm paper, ink borders, solid offset shadows, tape/stamp bits, no component library.

## Project layout

```
src/
  app/
    page.tsx                 landing page (static)
    (auth)/login, signup     auth pages
    join/[code]              invite landing + one-tap join
    auth/callback            code / OTP exchange
    app/                     authenticated shell
      page.tsx               the log
      log/new                search + add a stop
      log/[visitId]          stop detail: verdict, tags, ratings
      up-next, up-next/new   Up next
      suggest                Suggested waypoints (similar + keyword/near)
      us                     members, invite, settings, sign out
    api/places/search        server-side OpenStreetMap keyword / nearby search
    api/suggestions          server-side similar-place suggestions
  components/                UI pieces, icons, rating form, stop detail, etc.
  lib/
    supabase/                browser/server clients, proxy session refresh, generated types
    space.ts                 pure rules: verdict, seed picking, dates, tags
    queries.ts               TanStack Query hooks + realtime invalidation
    mutations.ts             browser mutations (all protected by RLS)
    osm-places.ts            server-only Photon / OpenStreetMap search client
    types.ts                 app types derived from the generated DB types
supabase/migrations/         schema + RLS + RPCs
scripts/check-rls.mjs        RLS regression suite
```

## Known limits (deliberate for this version)

- One space per person. There is no space switcher or "leave space" flow; accounts and logs are kept for two people.
- No native app, background location, push notifications, public spaces, or LLM suggestions (as scoped out).
- Stops can be edited via their tags and your own rating, and a stop's date can be corrected in the database/API, but there's no delete-stop button in the UI yet. Up next plans can be removed.
- OpenStreetMap place details are snapshotted when a place is saved; they are not re-fetched later.
- OpenStreetMap coverage varies by area. It's excellent for parks, museums, pools, cafés and pubs in most towns, but a small private business may be missing or have an outdated name. Searches by generic keyword work best in **Near me** / **Near a stop** mode; **Anywhere** is better for a specific place name.
- Public Photon is fair-use and can rate-limit; self-host it for heavier use. The provider lives in one file (`src/lib/osm-places.ts`), so switching later only means changing that file and the `PlaceCandidate` shape.
- Sign-up is open by default, as Supabase Auth provides it. For a private two-person deployment, turn off public sign-ups in Supabase Auth once both accounts exist.
