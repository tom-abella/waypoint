// Verifies row level security against a Postgres database that has the Waypoint
// migrations applied and Supabase's auth.uid() / auth.jwt() functions available.
//
//   DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run check:rls
//
// Everything runs inside one transaction and is rolled back at the end.

import { Client } from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("Set DATABASE_URL to a Postgres database with the Waypoint migrations applied.");
  process.exit(2);
}

const client = new Client({ connectionString });
await client.connect();

const ids = {
  a: "00000000-0000-0000-0000-00000000000a",
  b: "00000000-0000-0000-0000-00000000000b",
  c: "00000000-0000-0000-0000-00000000000c",
  d: "00000000-0000-0000-0000-00000000000d",
  e: "00000000-0000-0000-0000-00000000000e",
  f: "00000000-0000-0000-0000-00000000000f",
  g: "00000000-0000-0000-0000-000000000010",
  s1: "10000000-0000-0000-0000-000000000001",
  s2: "10000000-0000-0000-0000-000000000002",
  s3: "10000000-0000-0000-0000-000000000003",
  p1: "20000000-0000-0000-0000-000000000001",
  p2: "20000000-0000-0000-0000-000000000002",
  pOther: "20000000-0000-0000-0000-000000000003",
  pPersonal: "20000000-0000-0000-0000-000000000004",
  v1: "30000000-0000-0000-0000-000000000001",
  v2: "30000000-0000-0000-0000-000000000002",
  vOther: "30000000-0000-0000-0000-000000000003",
  vPersonal: "30000000-0000-0000-0000-000000000004",
  t1: "40000000-0000-0000-0000-000000000001",
  tOther: "40000000-0000-0000-0000-000000000002",
  tPersonal: "40000000-0000-0000-0000-000000000003",
  vt1: "50000000-0000-0000-0000-000000000001",
  vtPersonal: "50000000-0000-0000-0000-000000000002",
  plan1: "60000000-0000-0000-0000-000000000001",
  planPersonal: "60000000-0000-0000-0000-000000000002",
  invite1: "70000000-0000-0000-0000-000000000001",
};

const users = {
  [ids.a]: { email: "ada@example.com", name: "Ada" },
  [ids.b]: { email: "bo@example.com", name: "Bo" },
  [ids.c]: { email: "cy@example.com", name: "Cy" },
  [ids.d]: { email: "di@example.com", name: "Di" },
  [ids.e]: { email: "eli@example.com", name: "Eli" },
  [ids.f]: { email: "fay@example.com", name: "Fay" },
  [ids.g]: { email: "gia@example.com", name: "Gia" },
};

let passed = 0;
let failed = 0;
let savepointCounter = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function setRole(role, userId = null) {
  await client.query("RESET ROLE");
  if (userId) {
    const user = users[userId];
    await client.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({
        sub: userId,
        email: user.email,
        role: "authenticated",
        user_metadata: { display_name: user.name },
      }),
    ]);
  } else {
    await client.query("select set_config('request.jwt.claims', '', true)");
  }
  await client.query(`set local role ${role}`);
}

/** Run queries as a signed-in member (or as anon when userId is null). */
async function as(role, userId, fn) {
  await setRole(role, userId);
  try {
    await fn();
  } finally {
    try {
      await client.query("RESET ROLE");
    } catch {
      // An unexpected SQL error may have aborted the transaction; the caller's
      // savepoint rollback restores the role.
    }
  }
}

const asUser = (userId, fn) => as("authenticated", userId, fn);

async function expectError(sql, params, expected) {
  const sp = `err_${++savepointCounter}`;
  await client.query(`SAVEPOINT ${sp}`);
  let error = null;
  try {
    await client.query(sql, params);
  } catch (caught) {
    error = caught;
  }
  await client.query(`ROLLBACK TO SAVEPOINT ${sp}`);
  await client.query(`RELEASE SAVEPOINT ${sp}`);
  assert(error, `Expected an error matching ${expected} but the query succeeded: ${sql}`);
  const haystack = `${error.code ?? ""} ${error.message}`;
  assert(expected.test(haystack), `Expected ${expected}, got: ${haystack}`);
}

async function count(sql, params = []) {
  const { rows } = await client.query(sql, params);
  return Number(rows[0].count);
}

async function runTest(name, fn) {
  const sp = `test_${++savepointCounter}`;
  await client.query("RESET ROLE");
  await client.query("select set_config('request.jwt.claims', '', true)");
  await client.query(`SAVEPOINT ${sp}`);
  try {
    await fn();
    await client.query(`ROLLBACK TO SAVEPOINT ${sp}`);
    await client.query(`RELEASE SAVEPOINT ${sp}`);
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (error) {
    await client.query(`ROLLBACK TO SAVEPOINT ${sp}`);
    await client.query(`RELEASE SAVEPOINT ${sp}`);
    failed += 1;
    console.error(`FAIL  ${name}\n      ${error.message}`);
  }
}

await client.query("BEGIN");

// --- Base fixtures: two spaces, and five people who are not in space 1. -----
for (const [id, user] of Object.entries(users)) {
  await client.query(
    "insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)",
    [id, user.email, JSON.stringify({ display_name: user.name })],
  );
}

// The signup trigger must create exactly one personal space and membership per user.
const personalSpaces = {};
for (const [id, user] of Object.entries(users)) {
  const { rows } = await client.query(
    "select id from public.spaces where created_by = $1 and kind = 'personal'",
    [id],
  );
  assert(rows.length === 1, `Expected one personal space for ${user.email}, found ${rows.length}`);
  personalSpaces[id] = rows[0].id;
  const member = await client.query(
    "select display_name from public.space_members where space_id = $1 and user_id = $2",
    [rows[0].id, id],
  );
  assert(member.rows.length === 1, `Personal membership missing for ${user.email}`);
  assert(member.rows[0].display_name === user.name, "Personal display name did not come from signup metadata");
}

await client.query("insert into public.spaces (id, name, kind, created_by) values ($1, 'Our log', 'shared', $2)", [ids.s1, ids.a]);
await client.query("insert into public.spaces (id, name, kind, created_by) values ($1, 'Cy''s log', 'shared', $2)", [ids.s2, ids.c]);
await client.query("insert into public.spaces (id, name, kind, created_by) values ($1, 'Eli''s log', 'shared', $2)", [ids.s3, ids.e]);

await client.query(
  `insert into public.space_members (space_id, user_id, display_name) values
     ($1, $2, 'Ada'), ($1, $3, 'Bo'), ($4, $5, 'Cy'), ($6, $7, 'Eli')`,
  [ids.s1, ids.a, ids.b, ids.s2, ids.c, ids.s3, ids.e],
);

await client.query(
  `insert into public.places (id, space_id, google_place_id, name, address, category, lat, lng, created_by) values
     ($1, $2, 'g-p1', 'Kettle & Co', '1 High St', 'Coffee shop', 51.5, -0.1, $3),
     ($4, $2, 'g-p2', 'The Lido', '2 Bath Rd', 'Swimming pool', 51.51, -0.11, $3),
     ($5, $6, 'g-other', 'Other Cafe', '9 Elsewhere', 'Cafe', 40.7, -74, $7)`,
  [ids.p1, ids.s1, ids.a, ids.p2, ids.pOther, ids.s2, ids.c],
);

await client.query(
  `insert into public.visits (id, space_id, place_id, visited_on, added_by) values
     ($1, $2, $3, '2026-11-02', $4),
     ($5, $2, $6, '2026-11-09', $7),
     ($8, $9, $10, '2026-11-10', $11)`,
  [ids.v1, ids.s1, ids.p1, ids.a, ids.v2, ids.p2, ids.b, ids.vOther, ids.s2, ids.pOther, ids.c],
);

await client.query("insert into public.tags (id, space_id, name, created_by) values ($1, $2, 'quiet', $3)", [
  ids.t1,
  ids.s1,
  ids.a,
]);
await client.query("insert into public.tags (id, space_id, name, created_by) values ($1, $2, 'other', $3)", [
  ids.tOther,
  ids.s2,
  ids.c,
]);
await client.query("insert into public.visit_tags (visit_id, tag_id, space_id) values ($1, $2, $3)", [
  ids.v1,
  ids.t1,
  ids.s1,
]);

// Ada rated visit 1; Bo has not. Ada rated visit 2; Bo has not.
await client.query(
  `insert into public.visit_ratings (visit_id, user_id, space_id, rating, note, would_return) values
     ($1, $2, $3, 5, 'Flat white was excellent.', 'yes'),
     ($4, $2, $3, 4, 'Good swim, busy at noon.', 'yes')`,
  [ids.v1, ids.a, ids.s1, ids.v2],
);

await client.query(
  `insert into public.plans (id, space_id, place_id, status, note, created_by)
   values ($1, $2, $3, 'idea', 'Saturday morning', $4)`,
  [ids.plan1, ids.s1, ids.p2, ids.a],
);

await client.query(
  `insert into public.space_invites (id, space_id, code, created_by)
   values ($1, $2, 'abcdefghijklmnopqrst', $3)`,
  [ids.invite1, ids.s1, ids.a],
);

// Ada's personal space has real rows so the isolation tests can prove nothing leaks.
await client.query(
  `insert into public.places (id, space_id, google_place_id, name, address, category, country_code, lat, lng, created_by)
   values ($1, $2, 'osm:n/secret-a', 'Secret Trail', 'Private ridge', 'hike', 'PH', 15.3, 120, $3)`,
  [ids.pPersonal, personalSpaces[ids.a], ids.a],
);
await client.query(
  `insert into public.visits (id, space_id, place_id, visited_on, added_by, hike_details)
   values ($1, $2, $3, '2026-11-12', $4, '{"difficulty":"hard","trail_name":"Ridge","summited":true}'::jsonb)`,
  [ids.vPersonal, personalSpaces[ids.a], ids.pPersonal, ids.a],
);
await client.query("insert into public.tags (id, space_id, name, created_by) values ($1, $2, 'secret', $3)", [
  ids.tPersonal,
  personalSpaces[ids.a],
  ids.a,
]);
await client.query("insert into public.visit_tags (visit_id, tag_id, space_id) values ($1, $2, $3)", [
  ids.vPersonal,
  ids.tPersonal,
  personalSpaces[ids.a],
]);
await client.query(
  "insert into public.visit_ratings (visit_id, user_id, space_id, rating, note, would_return) values ($1, $2, $3, 5, 'Mine only.', null)",
  [ids.vPersonal, ids.a, personalSpaces[ids.a]],
);
await client.query(
  "insert into public.plans (id, space_id, place_id, status, note, created_by) values ($1, $2, $3, 'idea', 'Solo idea', $4)",
  [ids.planPersonal, personalSpaces[ids.a], ids.pPersonal, ids.a],
);

console.log("\nNon-member and anonymous access");

await runTest("every public table has RLS enabled and anon has no table privileges", async () => {
  const { rows } = await client.query(
    `select c.relname, c.relrowsecurity,
            has_table_privilege('anon', c.oid, 'select') as anon_select
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r'
     order by c.relname`,
  );
  assert(rows.length === 9, `Expected 9 public tables, found ${rows.length}`);
  for (const row of rows) {
    assert(row.relrowsecurity, `${row.relname} does not have RLS enabled`);
    assert(!row.anon_select, `anon can select from ${row.relname}`);
  }
});

await runTest("anon cannot read any table directly or through RPCs", async () => {
  await as("anon", null, async () => {
    for (const table of [
      "spaces",
      "space_members",
      "space_invites",
      "places",
      "visits",
      "tags",
      "visit_tags",
      "visit_ratings",
      "plans",
    ]) {
      await expectError(`select * from public.${table} limit 1`, [], /42501|permission denied/);
    }
    await expectError("select public.create_space('x', 'y')", [], /42501|permission denied/);
    await expectError("select public.create_space_invite($1)", [personalSpaces[ids.a]], /42501|permission denied/);
    await expectError("select public.redeem_space_invite('abcdefghijklmnopqrst')", [], /42501|permission denied/);
    await expectError("select public.my_stats(false)", [], /42501|permission denied/);
    await expectError("select * from public.space_stats limit 1", [], /42501|permission denied/);
    await expectError("select private.is_space_member($1)", [ids.s1], /42501|permission denied/);
  });
});

await runTest("a non-member reads zero rows from every table of someone else's space", async () => {
  await asUser(ids.c, async () => {
    assert((await count("select count(*) from public.spaces where id = $1", [ids.s1])) === 0, "spaces leaked");
    assert((await count("select count(*) from public.space_members where space_id = $1", [ids.s1])) === 0, "members leaked");
    assert((await count("select count(*) from public.space_invites where space_id = $1", [ids.s1])) === 0, "invites leaked");
    assert((await count("select count(*) from public.places where space_id = $1", [ids.s1])) === 0, "places leaked");
    assert((await count("select count(*) from public.visits where space_id = $1", [ids.s1])) === 0, "visits leaked");
    assert((await count("select count(*) from public.tags where space_id = $1", [ids.s1])) === 0, "tags leaked");
    assert((await count("select count(*) from public.visit_tags where space_id = $1", [ids.s1])) === 0, "visit_tags leaked");
    assert((await count("select count(*) from public.visit_ratings where space_id = $1", [ids.s1])) === 0, "ratings leaked");
    assert((await count("select count(*) from public.plans where space_id = $1", [ids.s1])) === 0, "plans leaked");
    // Sanity check: they still see their own space.
    assert((await count("select count(*) from public.spaces where id = $1", [ids.s2])) === 1, "own space hidden");
  });
});

await runTest("a non-member reads zero rows from every table in someone else's personal space", async () => {
  const personalSpace = personalSpaces[ids.a];
  await asUser(ids.b, async () => {
    assert((await count("select count(*) from public.spaces where id = $1", [personalSpace])) === 0, "personal space leaked");
    assert((await count("select count(*) from public.space_members where space_id = $1", [personalSpace])) === 0, "personal member leaked");
    assert((await count("select count(*) from public.space_invites where space_id = $1", [personalSpace])) === 0, "personal invite leaked");
    assert((await count("select count(*) from public.places where space_id = $1", [personalSpace])) === 0, "personal place leaked");
    assert((await count("select count(*) from public.visits where space_id = $1", [personalSpace])) === 0, "personal visit leaked");
    assert((await count("select count(*) from public.tags where space_id = $1", [personalSpace])) === 0, "personal tag leaked");
    assert((await count("select count(*) from public.visit_tags where space_id = $1", [personalSpace])) === 0, "personal visit tag leaked");
    assert((await count("select count(*) from public.visit_ratings where space_id = $1", [personalSpace])) === 0, "personal rating leaked");
    assert((await count("select count(*) from public.plans where space_id = $1", [personalSpace])) === 0, "personal plan leaked");
    assert((await count("select count(*) from public.space_stats where space_id = $1", [personalSpace])) === 0, "personal stats leaked");
    const { rows } = await client.query("select public.my_stats(false) as stats, public.my_stats(true) as all_stats");
    assert(rows[0].stats.countries === 0 && rows[0].stats.hikes === 0 && rows[0].stats.mountains === 0, "personal trip leaked into my_stats(false)");
    assert(rows[0].all_stats.countries === 0 && rows[0].all_stats.hikes === 0 && rows[0].all_stats.mountains === 0, "personal trip leaked into my_stats(true)");
  });
});

await runTest("a non-member cannot insert into someone else's personal space", async () => {
  const personalSpace = personalSpaces[ids.a];
  await asUser(ids.b, async () => {
    const denied = /42501|row-level security|permission denied/;
    await expectError(
      "insert into public.places (space_id, google_place_id, name) values ($1, 'g-personal-sneak', 'Sneak')",
      [personalSpace],
      denied,
    );
    await expectError(
      "insert into public.visits (space_id, place_id) values ($1, $2)",
      [personalSpace, ids.pPersonal],
      denied,
    );
    await expectError("insert into public.tags (space_id, name) values ($1, 'sneak')", [personalSpace], denied);
    await expectError(
      "insert into public.visit_ratings (visit_id, space_id, rating) values ($1, $2, 5)",
      [ids.vPersonal, personalSpace],
      denied,
    );
    await expectError("insert into public.plans (space_id, place_id) values ($1, $2)", [personalSpace, ids.pPersonal], denied);
    await expectError(
      "insert into public.space_invites (space_id, code) values ($1, 'sneakpersonalinvite1')",
      [personalSpace],
      denied,
    );
    await expectError(
      "insert into public.space_members (space_id, user_id, display_name) values ($1, $2, 'Bo')",
      [personalSpace, ids.b],
      denied,
    );
  });
});

await runTest("personal spaces enforce one member, no invites, and one personal space per user", async () => {
  const personalSpace = personalSpaces[ids.a];
  await expectError(
    "insert into public.space_members (space_id, user_id, display_name) values ($1, $2, 'Bo')",
    [personalSpace, ids.b],
    /owner only|one member/,
  );
  await expectError(
    "insert into public.space_invites (space_id, code) values ($1, 'personalinvitecode12')",
    [personalSpace],
    /cannot be shared/,
  );
  await expectError(
    "insert into public.spaces (name, kind, created_by) values ('Me again', 'personal', $1)",
    [ids.a],
    /23505|duplicate key/,
  );
  await asUser(ids.a, async () => {
    await expectError("select public.create_space_invite($1)", [personalSpace], /shared/);
    assert((await count("select count(*) from public.space_stats where space_id = $1", [personalSpace])) === 1, "own stats hidden");
    const { rows } = await client.query("select * from public.space_stats where space_id = $1", [personalSpace]);
    const row = rows[0];
    assert(row.stops === 1 && row.places === 1 && row.countries === 1 && row.up_next === 1, "personal space stats wrong");
    assert(row.worth_returning === 0, "personal space should not have shared worth-returning count");
    const mine = await client.query("select public.my_stats(false) as stats, public.my_stats(true) as all_stats");
    assert(mine.rows[0].stats.countries === 1 && mine.rows[0].stats.mountains === 1 && mine.rows[0].stats.hikes === 1, "my_stats personal counts wrong");
    assert(mine.rows[0].all_stats.hikes === 1, "my_stats(false/true) should not double count");
  });
  await asUser(ids.g, async () => {
    await expectError("select public.create_space_invite($1)", [personalSpace], /need to be in that space/);
  });
});

await runTest("shared stats count only that space and still require would_return", async () => {
  await asUser(ids.b, async () => {
    const { rows } = await client.query("select * from public.space_stats where space_id = $1", [ids.s1]);
    assert(rows.length === 1, "shared stats missing for member");
    const row = rows[0];
    assert(row.stops === 2 && row.places === 2 && row.countries === 0 && row.up_next === 1, "shared space stats wrong");
    assert(row.worth_returning === 0, "hidden partner rating should not count yet");
    await expectError(
      "insert into public.visit_ratings (visit_id, space_id, rating, would_return) values ($1, $2, 5, null)",
      [ids.v1, ids.s1],
      /go back/,
    );
  });
});

await runTest("a non-member cannot insert rows into someone else's space", async () => {
  await asUser(ids.c, async () => {
    const denied = /42501|row-level security|permission denied/;
    await expectError("insert into public.spaces (name) values ('Sneaky')", [], denied);
    await expectError("insert into public.space_members (space_id, user_id, display_name) values ($1, $2, 'Cy')", [ids.s1, ids.c], denied);
    await expectError("insert into public.space_invites (space_id, code) values ($1, 'zzzzzzzzzzzzzzzzzzzz')", [ids.s1], denied);
    await expectError(
      "insert into public.places (space_id, google_place_id, name) values ($1, 'g-sneak', 'Sneak')",
      [ids.s1],
      denied,
    );
    await expectError("insert into public.visits (space_id, place_id) values ($1, $2)", [ids.s1, ids.p2], denied);
    await expectError("insert into public.tags (space_id, name) values ($1, 'sneaky')", [ids.s1], denied);
    await expectError("insert into public.visit_tags (visit_id, tag_id, space_id) values ($1, $2, $3)", [ids.v2, ids.t1, ids.s1], denied);
    await expectError(
      "insert into public.visit_ratings (visit_id, user_id, space_id, rating, would_return) values ($1, $2, $3, 5, 'yes')",
      [ids.v1, ids.c, ids.s1],
      denied,
    );
    await expectError("insert into public.plans (space_id, place_id) values ($1, $2)", [ids.s1, ids.p2], denied);
  });
});

await runTest("a non-member cannot update or delete someone else's rows", async () => {
  await asUser(ids.c, async () => {
    const cases = [
      ["update public.spaces set name = 'Mine now' where id = $1", [ids.s1]],
      ["update public.space_members set hide_partner_until_rated = false where space_id = $1", [ids.s1]],
      ["update public.visits set visited_on = '2020-01-01' where space_id = $1", [ids.s1]],
      ["update public.visit_ratings set rating = 1 where space_id = $1", [ids.s1]],
      ["update public.plans set status = 'done' where space_id = $1", [ids.s1]],
      ["update public.places set category = 'Sneak' where space_id = $1", [ids.s1]],
      ["delete from public.places where space_id = $1", [ids.s1]],
      ["delete from public.visits where space_id = $1", [ids.s1]],
      ["delete from public.tags where space_id = $1", [ids.s1]],
      ["delete from public.visit_tags where space_id = $1", [ids.s1]],
      ["delete from public.visit_ratings where space_id = $1", [ids.s1]],
      ["delete from public.plans where space_id = $1", [ids.s1]],
    ];
    for (const [sql, params] of cases) {
      const result = await client.query(sql, params);
      assert(result.rowCount === 0, `${sql} touched ${result.rowCount} row(s)`);
    }
    await expectError("update public.places set name = 'Mine now' where space_id = $1", [ids.s1], /42501|permission denied/);
    await expectError("update public.space_invites set used_at = now() where space_id = $1", [ids.s1], /42501|permission denied/);
    await expectError("delete from public.space_invites where space_id = $1", [ids.s1], /42501|permission denied/);
  });
  // Nothing was actually changed.
  const { rows } = await client.query("select name from public.spaces where id = $1", [ids.s1]);
  assert(rows[0].name === "Our log", "space name changed");
});

await runTest("minting invites is limited to shared spaces I belong to", async () => {
  await asUser(ids.g, async () => {
    await expectError("select public.create_space_invite($1)", [personalSpaces[ids.g]], /shared/);
    await expectError("select public.create_space_invite($1)", [ids.s1], /need to be in that space/);
  });
});

console.log("\nMembers, ratings and per-person rules");

await runTest("a member reads the shared log but not the other person's unrated verdicts", async () => {
  await asUser(ids.b, async () => {
    assert((await count("select count(*) from public.spaces where id = $1", [ids.s1])) === 1, "space hidden");
    assert((await count("select count(*) from public.places where space_id = $1", [ids.s1])) === 2, "places hidden");
    assert((await count("select count(*) from public.visits where space_id = $1", [ids.s1])) === 2, "visits hidden");
    assert((await count("select count(*) from public.tags where space_id = $1", [ids.s1])) === 1, "tags hidden");
    assert((await count("select count(*) from public.visit_tags where space_id = $1", [ids.s1])) === 1, "visit tags hidden");
    assert((await count("select count(*) from public.plans where space_id = $1", [ids.s1])) === 1, "plans hidden");
    assert((await count("select count(*) from public.visit_ratings where space_id = $1", [ids.s1])) === 0, "hidden ratings leaked");
  });
});

await runTest("the other rating appears once I submit mine, and both rows stay separate", async () => {
  await asUser(ids.b, async () => {
    await client.query(
      "insert into public.visit_ratings (visit_id, space_id, rating, note, would_return) values ($1, $2, 4, 'Cosy, slightly loud.', 'maybe')",
      [ids.v1, ids.s1],
    );
    assert((await count("select count(*) from public.visit_ratings where visit_id = $1", [ids.v1])) === 2, "expected two rows");
    assert((await count("select count(*) from public.visit_ratings where visit_id = $1 and user_id = $2", [ids.v1, ids.a])) === 1, "Ada's rating not revealed");
    // Editing my own row works.
    const updated = await client.query(
      "update public.visit_ratings set rating = 5, note = 'Changed my mind.', would_return = 'yes' where visit_id = $1 and user_id = $2",
      [ids.v1, ids.b],
    );
    assert(updated.rowCount === 1, "could not update own rating");
  });
  // Ada's rating was untouched by Bo's edits.
  const { rows } = await client.query(
    "select rating, note, would_return from public.visit_ratings where visit_id = $1 and user_id = $2",
    [ids.v1, ids.a],
  );
  assert(rows[0].rating === 5 && rows[0].note === "Flat white was excellent." && rows[0].would_return === "yes", "Ada's rating changed");
});

await runTest("a member cannot edit, delete or forge the other person's rating", async () => {
  await asUser(ids.b, async () => {
    const update = await client.query("update public.visit_ratings set rating = 1 where visit_id = $1 and user_id = $2", [ids.v1, ids.a]);
    assert(update.rowCount === 0, "edited Ada's rating");
    const remove = await client.query("delete from public.visit_ratings where visit_id = $1 and user_id = $2", [ids.v1, ids.a]);
    assert(remove.rowCount === 0, "deleted Ada's rating");
    await expectError(
      "insert into public.visit_ratings (visit_id, user_id, space_id, rating, would_return) values ($1, $2, $3, 1, 'no')",
      [ids.v2, ids.a, ids.s1],
      /row-level security/,
    );
    await expectError("update public.visit_ratings set user_id = $1 where visit_id = $2 and user_id = $3", [ids.a, ids.v2, ids.b], /42501|permission denied/);
    await expectError("update public.visit_ratings set space_id = $1 where user_id = $2", [ids.s2, ids.b], /42501|permission denied/);
    await expectError("update public.visit_ratings set updated_at = now() where user_id = $1", [ids.b], /42501|permission denied/);
  });
});

await runTest("the reveal setting only hides while it is on, and only affects my own membership", async () => {
  await asUser(ids.b, async () => {
    assert((await count("select count(*) from public.visit_ratings where visit_id = $1", [ids.v2])) === 0, "v2 rating visible before rating");
    const toggled = await client.query(
      "update public.space_members set hide_partner_until_rated = false where space_id = $1 and user_id = $2",
      [ids.s1, ids.b],
    );
    assert(toggled.rowCount === 1, "could not turn off reveal setting");
    assert((await count("select count(*) from public.visit_ratings where visit_id = $1", [ids.v2])) === 1, "v2 rating not visible with setting off");
    await client.query("update public.space_members set hide_partner_until_rated = true where space_id = $1 and user_id = $2", [ids.s1, ids.b]);
    assert((await count("select count(*) from public.visit_ratings where visit_id = $1", [ids.v2])) === 0, "v2 rating visible after setting back on");

    const other = await client.query("update public.space_members set hide_partner_until_rated = false where space_id = $1 and user_id = $2", [ids.s1, ids.a]);
    assert(other.rowCount === 0, "changed Ada's setting");
    await expectError("update public.space_members set space_id = $1 where user_id = $2", [ids.s2, ids.b], /42501|permission denied/);
    await expectError("update public.space_members set user_id = $1 where user_id = $2", [ids.c, ids.b], /42501|permission denied/);
    const name = await client.query("update public.space_members set display_name = 'Bo B' where space_id = $1 and user_id = $2", [ids.s1, ids.b]);
    assert(name.rowCount === 1, "could not update own display name");
  });
});

console.log("\nData integrity and shared-log behaviour");

await runTest("no duplicate places in a space (unique on space + google_place_id)", async () => {
  await asUser(ids.b, async () => {
    await expectError(
      "insert into public.places (space_id, google_place_id, name) values ($1, 'g-p1', 'Kettle Again')",
      [ids.s1],
      /23505|duplicate key/,
    );
  });
});

await runTest("who-added and who-created fields cannot be forged on insert", async () => {
  await asUser(ids.b, async () => {
    await expectError("insert into public.visits (space_id, place_id, added_by) values ($1, $2, $3)", [ids.s1, ids.p2, ids.a], /row-level security/);
    await expectError(
      "insert into public.places (space_id, google_place_id, name, created_by) values ($1, 'g-x', 'X', $2)",
      [ids.s1, ids.a],
      /row-level security/,
    );
    const created = await client.query(
      "insert into public.places (space_id, google_place_id, name) values ($1, 'g-b', 'Bo''s find') returning created_by",
      [ids.s1],
    );
    assert(created.rows[0].created_by === ids.b, "created_by default did not use auth.uid()");
    await expectError("insert into public.visits (space_id, place_id) values ($1, $2) returning id", [ids.s2, ids.pOther], /row-level security/);
  });
});

await runTest("logging a stop crosses it off Up next; removing an unvisited plan cleans up its place", async () => {
  await asUser(ids.b, async () => {
    const place = await client.query(
      "insert into public.places (space_id, google_place_id, name) values ($1, 'g-new', 'New Spot') returning id",
      [ids.s1],
    );
    const placeId = place.rows[0].id;
    const plan = await client.query(
      "insert into public.plans (space_id, place_id, status, note) values ($1, $2, 'planned', 'Sunday') returning id, created_by",
      [ids.s1, placeId],
    );
    assert(plan.rows[0].created_by === ids.b, "plan created_by default did not use auth.uid()");
    await expectError(
      "insert into public.plans (space_id, place_id, status) values ($1, $2, 'idea')",
      [ids.s1, placeId],
      /23505|duplicate key/,
    );

    // Ada logs the visit; the trigger moves Bo's plan to done.
    await setRole("authenticated", ids.a);
    const visit = await client.query(
      "insert into public.visits (space_id, place_id) values ($1, $2) returning id",
      [ids.s1, placeId],
    );
    const visitId = visit.rows[0].id;
    const done = await client.query("select status from public.plans where space_id = $1 and place_id = $2", [ids.s1, placeId]);
    assert(done.rows.length === 1 && done.rows[0].status === "done", "plan was not marked done");

    // Removing the finished plan keeps the place because it now has a visit.
    await setRole("authenticated", ids.b);
    const removed = await client.query("delete from public.plans where space_id = $1 and place_id = $2", [ids.s1, placeId]);
    assert(removed.rowCount === 1, "could not remove finished plan");
    assert((await count("select count(*) from public.places where id = $1", [placeId])) === 1, "visited place was deleted");

    // A place that only ever lived in Up next disappears when its plan is removed.
    const second = await client.query(
      "insert into public.places (space_id, google_place_id, name) values ($1, 'g-second', 'Second Spot') returning id",
      [ids.s1],
    );
    const secondId = second.rows[0].id;
    await client.query("insert into public.plans (space_id, place_id) values ($1, $2)", [ids.s1, secondId]);
    await client.query("delete from public.plans where space_id = $1 and place_id = $2", [ids.s1, secondId]);
    assert((await count("select count(*) from public.places where id = $1", [secondId])) === 0, "orphan place left behind");
    assert((await count("select count(*) from public.visits where id = $1", [visitId])) === 1, "visit disappeared");
  });
});

await runTest("members can fix a visit date or a plan note, but cannot rewrite owners or move rows", async () => {
  await asUser(ids.b, async () => {
    const updated = await client.query("update public.visits set visited_on = '2026-11-03' where id = $1", [ids.v1]);
    assert(updated.rowCount === 1, "shared visit date could not be updated");
    const recategorised = await client.query("update public.places set category = 'hike' where id = $1", [ids.p2]);
    assert(recategorised.rowCount === 1, "member could not update a place's category");
    await expectError("update public.visits set added_by = $1 where id = $2", [ids.b, ids.v1], /42501|permission denied/);
    await expectError("update public.visits set place_id = $1 where id = $2", [ids.p2, ids.v1], /42501|permission denied/);

    const plan = await client.query("update public.plans set note = 'Sunday, early' where id = $1", [ids.plan1]);
    assert(plan.rowCount === 1, "shared plan note could not be updated");
    await expectError("update public.plans set created_by = $1 where id = $2", [ids.b, ids.plan1], /42501|permission denied/);
    await expectError("update public.plans set space_id = $1 where id = $2", [ids.s2, ids.plan1], /42501|permission denied/);

    const space = await client.query("update public.spaces set name = 'Our log, renamed' where id = $1", [ids.s1]);
    assert(space.rowCount === 1, "shared space name could not be updated");
    await expectError("update public.spaces set created_by = $1 where id = $2", [ids.b, ids.s1], /42501|permission denied/);
    await expectError("update public.spaces set id = $1 where id = $2", [ids.s2, ids.s1], /42501|permission denied/);
  });
});

await runTest("database constraints enforce ratings, tags and normalised tag names", async () => {
  await asUser(ids.a, async () => {
    await expectError(
      "insert into public.tags (space_id, name) values ($1, 'Quiet')",
      [ids.s1],
      /23514|check constraint/,
    );
    await expectError(
      "insert into public.tags (space_id, name) values ($1, ' quiet ')",
      [ids.s1],
      /23514|check constraint/,
    );
    await expectError(
      "update public.visit_ratings set rating = 6 where visit_id = $1 and user_id = $2",
      [ids.v1, ids.a],
      /23514|check constraint/,
    );
    const tag = await client.query("insert into public.tags (space_id, name) values ($1, 'cheap') returning id", [ids.s1]);
    const link = await client.query("insert into public.visit_tags (visit_id, tag_id, space_id) values ($1, $2, $3)", [ids.v2, tag.rows[0].id, ids.s1]);
    assert(link.rowCount === 1, "could not tag a visit");
    // A tag from another space cannot be attached by claiming a different space in visit_tags.
    await expectError("insert into public.visit_tags (visit_id, tag_id, space_id) values ($1, $2, $3)", [ids.v2, ids.tOther, ids.s1], /23503|foreign key/);
  });
});

console.log("\nSpaces and invites");

await runTest("only a member can create an invite, and only when the space has room", async () => {
  await asUser(ids.a, async () => {
    await expectError("select public.create_space_invite($1)", [ids.s1], /already has two people/);
    await expectError("insert into public.space_invites (space_id, code) values ($1, 'directinsertdirectin')", [ids.s1], /42501|permission denied/);
  });
  let code;
  await asUser(ids.e, async () => {
    const result = await client.query("select public.create_space_invite($1) as code", [ids.s3]);
    code = result.rows[0].code;
    assert(/^[a-z0-9]{20}$/.test(code), `unexpected invite code: ${code}`);
    const again = await client.query("select public.create_space_invite($1) as code", [ids.s3]);
    assert(again.rows[0].code === code, "active invite should be reused");
  });
  for (const outsider of [ids.c, ids.d, ids.f]) {
    await asUser(outsider, async () => {
      assert((await count("select count(*) from public.space_invites where code = $1", [code])) === 0, "invite readable by non-member");
      assert((await count("select count(*) from public.spaces where id = $1", [ids.s3])) === 0, "invited space readable before joining");
    });
  }
  // Make the code available to the next test through a temp table would be
  // overkill; instead this test does the redemption after the leak checks.
  await asUser(ids.d, async () => {
    const redeemed = await client.query("select public.redeem_space_invite($1) as space_id", [`  ${code.toUpperCase()}  `]);
    assert(redeemed.rows[0].space_id === ids.s3, "redeem returned wrong space");
    assert((await count("select count(*) from public.spaces where id = $1", [ids.s3])) === 1, "joined space still hidden");
    assert((await count("select count(*) from public.space_members where space_id = $1", [ids.s3])) === 2, "membership not visible");
  });
  await asUser(ids.d, async () => {
    await expectError("select public.create_space_invite($1)", [ids.s3], /already has two people/);
  });
  await asUser(ids.f, async () => {
    await expectError("select public.redeem_space_invite($1)", [code], /invalid or has expired/);
    assert((await count("select count(*) from public.spaces where id = $1", [ids.s3])) === 0, "space leaked after failed redeem");
  });
});

await runTest("expired and unknown invite codes do not work", async () => {
  await client.query(
    "insert into public.space_invites (space_id, code, expires_at) values ($1, 'expiredcode1234567890', now() - interval '1 minute')",
    [ids.s3],
  );
  await asUser(ids.f, async () => {
    await expectError("select public.redeem_space_invite('expiredcode1234567890')", [], /invalid or has expired/);
    await expectError("select public.redeem_space_invite('nope')", [], /invalid or has expired/);
  });
});

await runTest("create_space makes shared spaces for its creator, and no one else can see them", async () => {
  let newSpaceId;
  await asUser(ids.g, async () => {
    const result = await client.query("select public.create_space('  Gia''s list  ', '  Gia  ') as id");
    newSpaceId = result.rows[0].id;
    const { rows } = await client.query("select name, kind from public.spaces where id = $1", [newSpaceId]);
    assert(rows[0].name === "Gia's list", "space name was not trimmed");
    assert(rows[0].kind === "shared", "create_space should create a shared space");
    const member = await client.query("select display_name, hide_partner_until_rated from public.space_members where space_id = $1 and user_id = $2", [newSpaceId, ids.g]);
    assert(member.rows[0].display_name === "Gia", "display name was not trimmed");
    assert(member.rows[0].hide_partner_until_rated === true, "hide setting should default to true");
    assert((await count("select count(*) from public.space_members where user_id = $1", [ids.g])) === 2, "should keep personal space plus the shared space");
    const second = await client.query("select public.create_space('Second list', 'Gia') as id");
    assert(second.rows[0].id !== newSpaceId, "more than one shared space should be allowed");
    assert((await count("select count(*) from public.space_members where user_id = $1", [ids.g])) === 3, "should allow multiple shared spaces plus personal");
    assert((await count("select count(*) from public.spaces where created_by = $1 and kind = 'personal'", [ids.g])) === 1, "should still have one personal space");
    await expectError("insert into public.spaces (name) values ('Direct')", [], /42501|permission denied/);
    await expectError("insert into public.space_members (space_id, user_id, display_name) values ($1, $2, 'Gia')", [newSpaceId, ids.a], /42501|permission denied/);
  });
  await asUser(ids.a, async () => {
    assert((await count("select count(*) from public.spaces where id = $1", [newSpaceId])) === 0, "new space visible to non-member");
  });
});

await client.query("ROLLBACK");
await client.end();

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
