import { after, afterEach, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const ids = {
  user: '00000000-0000-0000-0000-000000000001',
  unverified: '00000000-0000-0000-0000-000000000002',
  other: '00000000-0000-0000-0000-000000000003',
  business: '10000000-0000-0000-0000-000000000001',
  second: '10000000-0000-0000-0000-000000000002',
  duplicate: '10000000-0000-0000-0000-000000000003',
  customer: '30000000-0000-0000-0000-000000000001',
}
let db

async function authenticate(user) {
  await db.exec('set local role authenticated')
  await db.query("select set_config('request.jwt.claim.sub', $1, true)", [user])
}

before(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `)
  for (const file of ['20261219191500_create_business_foundation.sql', '20261219233000_business_activity.sql', '20261220010000_visit_rewards.sql', '20261220030000_manage_loyalty_rewards.sql', '20261220040000_point_reward_redemptions.sql']) {
    await db.exec(await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8'))
  }
  await db.exec(`
    insert into auth.users (id, email, email_confirmed_at) values
      ('${ids.user}', 'PERSON@example.test', now()),
      ('${ids.unverified}', 'pending@example.test', null),
      ('${ids.other}', 'other@example.test', now());
    insert into public.businesses (id, name, language, created_by) values
      ('${ids.business}', 'Uno', 'es', '${ids.user}'),
      ('${ids.second}', 'Dos', 'de', '${ids.user}'),
      ('${ids.duplicate}', 'Duplicado', 'es', '${ids.user}');
    insert into public.customers (id, business_id, name, email, phone) values
      ('${ids.customer}', '${ids.business}', 'Persona', 'person@example.test', '456'),
      (gen_random_uuid(), '${ids.duplicate}', 'Duplicado 1', 'person@example.test', null),
      (gen_random_uuid(), '${ids.duplicate}', 'Duplicado 2', 'PERSON@example.test', null);
  `)
  await db.exec(await readFile(new URL('../migrations/20261220050000_customer_accounts.sql', import.meta.url), 'utf8'))
})
beforeEach(async () => { await db.exec('begin') })
afterEach(async () => { await db.exec('rollback') })
after(async () => { await db?.close() })

test('verified account sees only unambiguous cards and is warned of duplicate records', async () => {
  await authenticate(ids.user)
  const cards = (await db.query('select * from public.get_my_customer_cards()')).rows
  assert.equal(cards.length, 1)
  assert.equal(cards[0].customer_id, ids.customer)
  const account = (await db.query('select * from public.get_customer_account()')).rows[0]
  assert.equal(Number(account.ambiguous_businesses), 1)
  assert.equal(account.name, 'Persona')
  assert.equal(account.phone, '456')
  await db.exec('reset role')
  await authenticate(ids.other)
  assert.equal((await db.query('select * from public.get_my_customer_cards()')).rows.length, 0)
  await db.exec('savepoint foreign_history')
  await assert.rejects(db.query('select * from public.get_my_customer_point_history($1)', [ids.customer]), { code: '42501' })
  await db.exec('rollback to savepoint foreign_history')
  await db.exec('reset role')
  await authenticate(ids.unverified)
  await db.exec('savepoint unverified_profile')
  await assert.rejects(db.query('select * from public.get_customer_account()'), { code: '42501' })
  await db.exec('rollback to savepoint unverified_profile')
  await assert.rejects(db.query('select * from public.get_my_customer_cards()'), { code: '42501' })
})

test('profile is reused for a second business, consent stays per business and duplicate registration is idempotent', async () => {
  await authenticate(ids.user)
  await db.query("select public.save_customer_profile('Persona', '123', '2000-01-01')")
  const customer = (await db.query('select public.register_customer_for_business($1, $2) as id', [ids.second, false])).rows[0].id
  assert.equal((await db.query('select public.register_customer_for_business($1, $2) as id', [ids.second, true])).rows[0].id, customer)
  assert.equal((await db.query('select * from public.get_my_customer_cards()')).rows.length, 2)
  await db.exec('reset role')
  const record = (await db.query('select name, email, phone, marketing_consent from public.customers where id = $1', [customer])).rows[0]
  assert.deepEqual(record, { name: 'Persona', email: 'person@example.test', phone: '123', marketing_consent: false })
})

test('existing ambiguous records need review and new duplicate emails are rejected', async () => {
  await authenticate(ids.user)
  await db.query("select public.save_customer_profile('Persona', null, null)")
  await db.exec('savepoint ambiguous')
  await assert.rejects(db.query('select public.register_customer_for_business($1, false)', [ids.duplicate]), { code: 'P0001' })
  await db.exec('rollback to savepoint ambiguous')
  await db.exec('reset role')
  await assert.rejects(db.query("insert into public.customers (business_id, name, email) values ($1, 'Otro', 'PERSON@example.test')", [ids.business]), { code: '23505' })
})
