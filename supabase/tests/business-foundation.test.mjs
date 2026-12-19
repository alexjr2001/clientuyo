import { after, afterEach, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const ids = {
  operator: '00000000-0000-0000-0000-000000000001',
  adminA: '00000000-0000-0000-0000-000000000002',
  employeeA: '00000000-0000-0000-0000-000000000003',
  adminB: '00000000-0000-0000-0000-000000000004',
  outsider: '00000000-0000-0000-0000-000000000005',
  businessA: '10000000-0000-0000-0000-000000000001',
  businessB: '10000000-0000-0000-0000-000000000002',
  branchA: '20000000-0000-0000-0000-000000000001',
  branchB: '20000000-0000-0000-0000-000000000002',
}

let db

async function authenticate(userId) {
  await db.exec('set local role authenticated')
  await db.query("select set_config('request.jwt.claim.sub', $1, true)", [userId])
}

before(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `)
  const migration = await readFile(new URL('../migrations/20261219191500_create_business_foundation.sql', import.meta.url), 'utf8')
  await db.exec(migration)
  const platformMigration = await readFile(new URL('../migrations/20261219203000_real_platform_access.sql', import.meta.url), 'utf8')
  await db.exec(platformMigration)
  const testDataMigration = await readFile(new URL('../migrations/20261219220000_test_business_data.sql', import.meta.url), 'utf8')
  await db.exec(testDataMigration)
  await db.exec(`
    insert into auth.users (id) values
      ('${ids.operator}'), ('${ids.adminA}'), ('${ids.employeeA}'),
      ('${ids.adminB}'), ('${ids.outsider}');
    insert into clientuyo_private.platform_operators (user_id) values ('${ids.operator}');
    insert into public.businesses (id, name, created_by) values
      ('${ids.businessA}', 'Business A', '${ids.operator}'),
      ('${ids.businessB}', 'Business B', '${ids.operator}');
    insert into public.branches (id, business_id, name) values
      ('${ids.branchA}', '${ids.businessA}', 'A branch'),
      ('${ids.branchB}', '${ids.businessB}', 'B branch');
    insert into public.business_memberships (business_id, user_id, role) values
      ('${ids.businessA}', '${ids.adminA}', 'admin'),
      ('${ids.businessA}', '${ids.employeeA}', 'employee'),
      ('${ids.businessB}', '${ids.adminB}', 'admin');
  `)
})

beforeEach(async () => { await db.exec('begin') })
afterEach(async () => { await db.exec('rollback') })
after(async () => { await db?.close() })

test('anonymous users cannot read businesses', async () => {
  await db.exec('set local role anon')
  await assert.rejects(db.query('select * from public.businesses'), { code: '42501' })
})

test('employees see only their own business, branches and membership', async () => {
  await authenticate(ids.employeeA)
  assert.deepEqual((await db.query('select id from public.businesses')).rows, [{ id: ids.businessA }])
  assert.deepEqual((await db.query('select id from public.branches')).rows, [{ id: ids.branchA }])
  assert.deepEqual((await db.query('select user_id from public.business_memberships')).rows, [{ user_id: ids.employeeA }])
})

test('employees cannot create a branch', async () => {
  await authenticate(ids.employeeA)
  await assert.rejects(
    db.query('insert into public.branches (business_id, name) values ($1, $2)', [ids.businessA, 'Not allowed']),
    { code: '42501' },
  )
})

test('employees cannot change or remove their own membership', async () => {
  await authenticate(ids.employeeA)
  const updated = await db.query("update public.business_memberships set role = 'admin' where user_id = $1 returning user_id", [ids.employeeA])
  const deleted = await db.query('delete from public.business_memberships where user_id = $1 returning user_id', [ids.employeeA])
  assert.equal(updated.rows.length, 0)
  assert.equal(deleted.rows.length, 0)
  assert.equal((await db.query('select role from public.business_memberships')).rows[0].role, 'employee')
})

test('business administrators can update their business and add branches, but not another business', async () => {
  await authenticate(ids.adminA)
  const own = await db.query("update public.businesses set card_color = '#654321' where id = $1 returning id", [ids.businessA])
  assert.equal(own.rows.length, 1)
  const other = await db.query("update public.businesses set name = 'Changed' where id = $1 returning id", [ids.businessB])
  assert.equal(other.rows.length, 0)
  const branch = await db.query('insert into public.branches (business_id, name) values ($1, $2) returning business_id', [ids.businessA, 'New branch'])
  assert.equal(branch.rows[0].business_id, ids.businessA)
  assert.equal((await db.query('select user_id from public.business_memberships')).rows.length, 2)
})

test('business administrators cannot change the language', async () => {
  await authenticate(ids.adminA)
  await assert.rejects(db.query("update public.businesses set language = 'de' where id = $1", [ids.businessA]), { code: '42501' })
})

test('business administrators cannot assign themselves another business', async () => {
  await authenticate(ids.adminA)
  await assert.rejects(
    db.query('insert into public.business_memberships (business_id, user_id, role) values ($1, $2, $3)', [ids.businessB, ids.adminA, 'admin']),
    { code: '42501' },
  )
})

test('business administrators cannot create a branch in another business', async () => {
  await authenticate(ids.adminA)
  await assert.rejects(
    db.query('insert into public.branches (business_id, name) values ($1, $2)', [ids.businessB, 'Not allowed']),
    { code: '42501' },
  )
})

test('unassigned users cannot see businesses or create one', async () => {
  await authenticate(ids.outsider)
  assert.equal((await db.query('select * from public.businesses')).rows.length, 0)
  assert.equal((await db.query('select * from public.branches')).rows.length, 0)
  await assert.rejects(db.query("insert into public.businesses (name) values ('Not allowed')"), { code: '42501' })
})

test('platform operators can manage all businesses and memberships', async () => {
  await authenticate(ids.operator)
  assert.equal((await db.query('select id from public.businesses')).rows.length, 2)
  assert.equal((await db.query('select user_id from public.business_memberships')).rows.length, 3)
  assert.equal((await db.query("update public.businesses set language = 'de' where id = $1 returning id", [ids.businessA])).rows.length, 1)
  const business = await db.query("insert into public.businesses (name, language) values ('Business C', 'es') returning id, created_by")
  assert.equal(business.rows[0].created_by, ids.operator)
  await db.query('insert into public.business_memberships (business_id, user_id, role) values ($1, $2, $3)', [business.rows[0].id, ids.outsider, 'admin'])
  assert.equal((await db.query('select user_id from public.business_memberships where business_id = $1', [business.rows[0].id])).rows.length, 1)
})

test('even a platform operator cannot edit operator assignments through the client', async () => {
  await authenticate(ids.operator)
  await assert.rejects(
    db.query('insert into clientuyo_private.platform_operators (user_id) values ($1)', [ids.outsider]),
    { code: '42501' },
  )
})

test('business and branch identifiers cannot be reassigned through the client', async () => {
  await authenticate(ids.operator)
  await assert.rejects(db.query('update public.branches set business_id = $1 where id = $2', [ids.businessB, ids.branchA]), { code: '42501' })
})

test('invalid card colors are rejected', async () => {
  await authenticate(ids.operator)
  await assert.rejects(db.query("insert into public.businesses (name, card_color) values ('Invalid', 'green')"), { code: '23514' })
})

test('duplicate branch names within a business are rejected', async () => {
  await authenticate(ids.adminA)
  await assert.rejects(
    db.query('insert into public.branches (business_id, name) values ($1, $2)', [ids.businessA, ' a BRANCH ']),
    { code: '23505' },
  )
})

test('only platform operators are recognized as operators', async () => {
  await authenticate(ids.adminA)
  assert.equal((await db.query('select public.current_user_is_operator() as result')).rows[0].result, false)
  await db.exec('reset role')
  await authenticate(ids.operator)
  assert.equal((await db.query('select public.current_user_is_operator() as result')).rows[0].result, true)
})

test('anonymous users cannot call the platform access function', async () => {
  await db.exec('set local role anon')
  await assert.rejects(db.query('select public.current_user_is_operator()'), { code: '42501' })
})

test('operator creates a business and its first branch atomically', async () => {
  await authenticate(ids.operator)
  const result = await db.query("select public.create_business_with_branch(' New business ', 'de', '#123456', ' Hauptfiliale ') as id")
  const businessId = result.rows[0].id
  assert.deepEqual((await db.query('select name, language from public.businesses where id = $1', [businessId])).rows, [{ name: 'New business', language: 'de' }])
  assert.deepEqual((await db.query('select name from public.branches where business_id = $1', [businessId])).rows, [{ name: 'Hauptfiliale' }])
})

test('a failed branch insert rolls back business creation', async () => {
  await authenticate(ids.operator)
  await db.exec('savepoint before_creation')
  await assert.rejects(
    db.query("select public.create_business_with_branch('Invalid branch test', 'es', '#123456', '   ')"),
    { code: '23514' },
  )
  await db.exec('rollback to savepoint before_creation')
  assert.equal((await db.query("select id from public.businesses where name = 'Invalid branch test'")).rows.length, 0)
})

test('business administrators cannot create businesses through the function', async () => {
  await authenticate(ids.adminA)
  await assert.rejects(
    db.query("select public.create_business_with_branch('No permission', 'es', '#123456', 'Principal')"),
    { code: '42501' },
  )
})

test('test fixtures are persistent, repeatable and use the agreed points formula', async () => {
  await db.query('insert into public.businesses (name, created_by) values ($1, $2)', ['PruebaNegocio', ids.operator])
  const script = (await readFile(new URL('../test-data/pruebanegocio.sql', import.meta.url), 'utf8'))
    .replace(/^begin;\s*/i, '').replace(/\s*commit;\s*$/i, '')
  await db.exec(script)
  await db.exec(script)
  assert.equal((await db.query('select * from public.test_customers')).rows.length, 3)
  assert.equal((await db.query('select * from public.test_visits')).rows.length, 4)
  assert.equal((await db.query('select * from public.test_rewards')).rows.length, 1)
  assert.equal((await db.query('select * from public.test_campaigns')).rows.length, 1)
  assert.deepEqual((await db.query("select spend::text, points from public.test_visits where fixture_key = 'luis-1'")).rows, [{ spend: '15.00', points: 8 }])
})

test('test fixture script refuses ambiguous business names', async () => {
  await db.query('insert into public.businesses (name, created_by) values ($1, $2), ($1, $2)', ['PruebaNegocio', ids.operator])
  const script = (await readFile(new URL('../test-data/pruebanegocio.sql', import.meta.url), 'utf8'))
    .replace(/^begin;\s*/i, '').replace(/\s*commit;\s*$/i, '')
  await assert.rejects(db.exec(script), /exactamente un negocio/)
})

test('test data is isolated by business and campaigns are restricted to administrators', async () => {
  await db.query("insert into public.test_customers (business_id, fixture_key, name) values ($1, 'a', 'A'), ($2, 'b', 'B')", [ids.businessA, ids.businessB])
  await db.query("insert into public.test_visits (business_id, customer_id, fixture_key, visit_date, spend) select business_id, id, fixture_key, current_date, 10 from public.test_customers")
  await db.query("insert into public.test_rewards (business_id, fixture_key, name, points_required) values ($1, 'a', 'A', 10), ($2, 'b', 'B', 10)", [ids.businessA, ids.businessB])
  await db.query("insert into public.test_campaigns (business_id, fixture_key, name, description) values ($1, 'a', 'A', 'draft'), ($2, 'b', 'B', 'draft')", [ids.businessA, ids.businessB])
  await authenticate(ids.employeeA)
  assert.deepEqual((await db.query('select name from public.test_customers')).rows, [{ name: 'A' }])
  assert.deepEqual((await db.query('select business_id from public.test_visits')).rows, [{ business_id: ids.businessA }])
  assert.deepEqual((await db.query('select name from public.test_rewards')).rows, [{ name: 'A' }])
  assert.equal((await db.query('select * from public.test_campaigns')).rows.length, 0)
  await db.exec('reset role')
  await authenticate(ids.adminA)
  assert.deepEqual((await db.query('select name from public.test_campaigns')).rows, [{ name: 'A' }])
  await db.exec('reset role')
  await authenticate(ids.operator)
  assert.equal((await db.query('select * from public.test_customers')).rows.length, 2)
})

test('test data is read-only for authenticated users and inaccessible anonymously', async () => {
  await authenticate(ids.operator)
  await db.exec('savepoint before_denied_insert')
  await assert.rejects(db.query("insert into public.test_rewards (business_id, fixture_key, name, points_required) values ($1, 'x', 'X', 1)", [ids.businessA]), { code: '42501' })
  await db.exec('rollback to savepoint before_denied_insert')
  await db.exec('reset role')
  await db.exec('set local role anon')
  await assert.rejects(db.query('select * from public.test_customers'), { code: '42501' })
})

test('test visits cannot reference a customer from another business or repeat a day', async () => {
  const customer = await db.query("insert into public.test_customers (business_id, fixture_key, name) values ($1, 'a', 'A') returning id", [ids.businessA])
  await db.exec('savepoint cross_business')
  await assert.rejects(db.query("insert into public.test_visits (business_id, customer_id, fixture_key, visit_date, spend) values ($1, $2, 'x', current_date, 1)", [ids.businessB, customer.rows[0].id]), { code: '23503' })
  await db.exec('rollback to savepoint cross_business')
  await db.query("insert into public.test_visits (business_id, customer_id, fixture_key, visit_date, spend) values ($1, $2, 'x', current_date, 1)", [ids.businessA, customer.rows[0].id])
  await assert.rejects(db.query("insert into public.test_visits (business_id, customer_id, fixture_key, visit_date, spend) values ($1, $2, 'y', current_date, 1)", [ids.businessA, customer.rows[0].id]), { code: '23505' })
})
