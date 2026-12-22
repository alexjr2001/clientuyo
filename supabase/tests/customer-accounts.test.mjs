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
    create role service_role nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function auth.role() returns text language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    grant execute on function auth.role() to anon, authenticated, service_role;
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
  for (const file of ['20261222000000_fixed_business_campaigns.sql', '20261222100000_campaign_rewards_and_redemption.sql', '20261222110000_customer_campaign_coupons.sql', '20261222120000_campaign_email_delivery.sql']) {
    await db.exec(await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8'))
  }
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
  assert.equal((await db.query('select birth_date::text from public.customers where id = $1', [ids.customer])).rows[0].birth_date, null)
  assert.deepEqual((await db.query('select distinct birth_date from public.customers where business_id = $1', [ids.duplicate])).rows, [{ birth_date: null }])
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

test('customers see only their own unambiguous currently valid campaign coupons', async () => {
  const other = (await db.query("insert into public.customers (business_id, name, email) values ($1, 'Otro', 'other@example.test') returning id", [ids.business])).rows[0].id
  const duplicate = (await db.query('select id from public.customers where business_id = $1 limit 1', [ids.duplicate])).rows[0].id
  await db.query(`
    insert into public.campaign_coupons
      (business_id, customer_id, campaign_type, cycle_date, reward_description, valid_from, expires_at)
    values
      ($1, $2, 'inactivity', '2020-01-01', 'Premio vigente', current_date - 1, current_date + 1),
      ($1, $2, 'inactivity', '2020-01-02', 'Vencido', current_date - 3, current_date - 2),
      ($1, $2, 'birthday', '2020-01-03', 'Futuro', current_date + 2, current_date + 3),
      ($1, $3, 'birthday', '2020-01-04', 'Otro cliente', current_date - 1, current_date + 1)
  `, [ids.business, ids.customer, other])
  await db.query(`
    insert into public.campaign_coupons
      (business_id, customer_id, campaign_type, cycle_date, reward_description, valid_from, expires_at)
    values ($1, $2, 'birthday', '2020-01-05', 'Registro ambiguo', current_date - 1, current_date + 1)
  `, [ids.duplicate, duplicate])
  await authenticate(ids.user)
  const coupons = (await db.query('select reward_description from public.get_my_campaign_coupons()')).rows
  assert.deepEqual(coupons, [{ reward_description: 'Premio vigente' }])
  await db.exec('reset role')
  await authenticate(ids.other)
  assert.deepEqual((await db.query('select reward_description from public.get_my_campaign_coupons()')).rows, [{ reward_description: 'Otro cliente' }])
  await db.exec('reset role')
  await authenticate(ids.unverified)
  await db.exec('savepoint unverified_coupons')
  await assert.rejects(db.query('select * from public.get_my_campaign_coupons()'), { code: '42501' })
  await db.exec('rollback to savepoint unverified_coupons')
  await db.exec('reset role')
  await db.exec('set local role anon')
  await assert.rejects(db.query('select * from public.get_my_campaign_coupons()'), { code: '42501' })
})

test('campaign delivery queues once, repeats after 15 days, renews an expired coupon and stops after a visit', async () => {
  await db.query("update public.customers set marketing_consent = true where id = $1", [ids.customer])
  await db.query("update public.business_campaign_settings set is_active = true, delay_days = 30, valid_for_days = 7 where business_id = $1 and campaign_type = 'inactivity'", [ids.business])
  await db.query(`
    insert into public.visits (business_id, customer_id, visit_date, spend)
    values ($1, $2, clientuyo_private.business_local_date('es', now()) - 31, 10)
  `, [ids.business, ids.customer])
  await db.query("select set_config('request.jwt.claim.role', 'service_role', true)")
  await db.exec('set local role service_role')
  assert.equal((await db.query('select public.prepare_campaign_email_deliveries() as count')).rows[0].count, 1)
  assert.equal((await db.query('select public.prepare_campaign_email_deliveries() as count')).rows[0].count, 0)
  const first = (await db.query('select * from public.claim_campaign_email_delivery()')).rows[0]
  assert.equal(first.recipient, 'person@example.test')
  assert.equal(first.payload.campaign_type, 'inactivity')
  await db.query("select public.complete_campaign_email_delivery($1, 'provider-1', null)", [first.delivery_id])
  assert.equal((await db.query('select public.prepare_campaign_email_deliveries() as count')).rows[0].count, 0)
  await db.exec('reset role')
  await db.query("update clientuyo_private.campaign_email_deliveries set sent_at = now() - interval '16 days' where id = $1", [first.delivery_id])
  await db.query("update public.campaign_coupons set valid_from = current_date - 20, expires_at = current_date - 2 where customer_id = $1", [ids.customer])
  await db.exec('set local role service_role')
  assert.equal((await db.query('select public.prepare_campaign_email_deliveries() as count')).rows[0].count, 1)
  const reminder = (await db.query('select * from public.claim_campaign_email_delivery()')).rows[0]
  assert.equal(reminder.payload.reward_description, first.payload.reward_description)
  await db.exec('reset role')
  await authenticate(ids.user)
  assert.equal((await db.query('select * from public.get_my_campaign_coupons()')).rows.length, 0)
  await db.exec('reset role')
  await db.exec('set local role service_role')
  await db.query("select public.complete_campaign_email_delivery($1, 'provider-2', null)", [reminder.delivery_id])
  await db.exec('reset role')
  await db.query("update clientuyo_private.campaign_email_deliveries set sent_at = now() - interval '16 days' where id = $1", [reminder.delivery_id])
  await db.query("insert into public.visits (business_id, customer_id, visit_date, spend) values ($1, $2, clientuyo_private.business_local_date('es', now()), 10)", [ids.business, ids.customer])
  await db.exec('set local role service_role')
  assert.equal((await db.query('select public.prepare_campaign_email_deliveries() as count')).rows[0].count, 0)
})

test('birthday emails produce an immediately valid coupon once per birthday and unsubscribe prevents delivery', async () => {
  await db.query("update public.customers set marketing_consent = true, birth_date = (clientuyo_private.business_local_date('es', now()) + 3) where id = $1", [ids.customer])
  await db.query("update public.business_campaign_settings set is_active = true, delay_days = 3, valid_for_days = 7 where business_id = $1 and campaign_type = 'birthday'", [ids.business])
  await db.query("select set_config('request.jwt.claim.role', 'service_role', true)")
  await db.exec('set local role service_role')
  assert.equal((await db.query('select public.prepare_campaign_email_deliveries() as count')).rows[0].count, 1)
  const first = (await db.query('select * from public.claim_campaign_email_delivery()')).rows[0]
  assert.equal(first.payload.campaign_type, 'birthday')
  await db.exec('reset role')
  assert.equal((await db.query("select valid_from = clientuyo_private.business_local_date('es', now()) as valid from public.campaign_coupons where customer_id = $1", [ids.customer])).rows[0].valid, true)
  await db.exec('savepoint unsent_redemption')
  await assert.rejects(db.query('update public.campaign_coupons set redeemed_at = now() where customer_id = $1', [ids.customer]), { code: 'P0001' })
  await db.exec('rollback to savepoint unsent_redemption')
  await authenticate(ids.user)
  assert.equal((await db.query('select * from public.get_my_campaign_coupons()')).rows.length, 0)
  await db.exec('reset role')
  await db.exec('set local role service_role')
  await db.query("select public.complete_campaign_email_delivery($1, 'provider-3', null)", [first.delivery_id])
  assert.equal((await db.query('select public.prepare_campaign_email_deliveries() as count')).rows[0].count, 0)
  await db.query('select public.unsubscribe_campaign_email($1)', [first.payload.unsubscribe_token])
  await db.exec('reset role')
  assert.equal((await db.query('select marketing_consent from public.customers where id = $1', [ids.customer])).rows[0].marketing_consent, false)
  await authenticate(ids.user)
  assert.equal((await db.query('select * from public.get_my_campaign_coupons()')).rows.length, 1)
  await assert.rejects(db.query('select public.prepare_campaign_email_deliveries()'), { code: '42501' })
})

test('queued emails recheck consent and uncertain sends cannot be duplicated', async () => {
  await db.query("update public.customers set marketing_consent = true, birth_date = clientuyo_private.business_local_date('es', now()) where id = $1", [ids.customer])
  await db.query("update public.business_campaign_settings set is_active = true, delay_days = 0 where business_id = $1 and campaign_type = 'birthday'", [ids.business])
  await db.query("select set_config('request.jwt.claim.role', 'service_role', true)")
  await db.exec('set local role service_role')
  assert.equal((await db.query('select public.prepare_campaign_email_deliveries() as count')).rows[0].count, 1)
  await db.exec('reset role')
  await db.query('update public.customers set marketing_consent = false where id = $1', [ids.customer])
  await db.exec('set local role service_role')
  assert.equal((await db.query('select * from public.claim_campaign_email_delivery()')).rows.length, 0)
  await db.exec('reset role')
  assert.equal((await db.query('select status from clientuyo_private.campaign_email_deliveries')).rows[0].status, 'cancelled')
  await db.query('update public.customers set marketing_consent = true where id = $1', [ids.customer])
  await db.exec('set local role service_role')
  assert.equal((await db.query('select public.prepare_campaign_email_deliveries() as count')).rows[0].count, 1)
  const claimed = (await db.query('select * from public.claim_campaign_email_delivery()')).rows[0]
  assert.equal((await db.query('select * from public.claim_campaign_email_delivery()')).rows.length, 0)
  await db.exec('reset role')
  await db.query("update clientuyo_private.campaign_email_deliveries set claimed_at = now() - interval '11 minutes' where id = $1", [claimed.delivery_id])
  await db.exec('set local role service_role')
  const retry = (await db.query('select * from public.claim_campaign_email_delivery()')).rows[0]
  assert.equal(retry.delivery_id, claimed.delivery_id)
  assert.deepEqual(retry.payload, claimed.payload)
  await db.exec('reset role')
  await db.query("update clientuyo_private.campaign_email_deliveries set claimed_at = now() - interval '24 hours', first_attempt_at = now() - interval '24 hours' where id = $1", [claimed.delivery_id])
  await db.exec('set local role service_role')
  assert.equal((await db.query('select * from public.claim_campaign_email_delivery()')).rows.length, 0)
  assert.equal((await db.query('select public.prepare_campaign_email_deliveries() as count')).rows[0].count, 0)
  await db.exec('reset role')
  assert.equal((await db.query('select status from clientuyo_private.campaign_email_deliveries where id = $1', [claimed.delivery_id])).rows[0].status, 'attention')
})

test('a February 29 birthday is due on February 28 in a non-leap year', async () => {
  await db.exec(`
    create or replace function clientuyo_private.business_local_date(business_language text, event_time timestamptz)
    returns date language sql immutable set search_path = ''
    as $$ select '2027-02-28'::date $$;
  `)
  await db.query("update public.customers set marketing_consent = true, birth_date = '2000-02-29' where id = $1", [ids.customer])
  await db.query("update public.business_campaign_settings set is_active = true, delay_days = 0 where business_id = $1 and campaign_type = 'birthday'", [ids.business])
  await db.query("select set_config('request.jwt.claim.role', 'service_role', true)")
  await db.exec('set local role service_role')
  assert.equal((await db.query('select public.prepare_campaign_email_deliveries() as count')).rows[0].count, 1)
  const delivery = (await db.query('select * from public.claim_campaign_email_delivery()')).rows[0]
  assert.equal(delivery.payload.campaign_type, 'birthday')
  await db.exec('reset role')
  assert.equal((await db.query('select cycle_date::text from public.campaign_coupons where customer_id = $1', [ids.customer])).rows[0].cycle_date, '2027-02-28')
})

test('duplicate customer emails are not queued for marketing', async () => {
  await db.query("update public.customers set marketing_consent = true, birth_date = clientuyo_private.business_local_date('es', now()) where business_id = $1", [ids.duplicate])
  await db.query("update public.business_campaign_settings set is_active = true, delay_days = 0 where business_id = $1 and campaign_type = 'birthday'", [ids.duplicate])
  await db.query("select set_config('request.jwt.claim.role', 'service_role', true)")
  await db.exec('set local role service_role')
  assert.equal((await db.query('select public.prepare_campaign_email_deliveries() as count')).rows[0].count, 0)
})

test('birthday campaigns use the date stored when the customer registered', async () => {
  await db.query("update public.customers set marketing_consent = true, birth_date = clientuyo_private.business_local_date('es', now()) where id = $1", [ids.customer])
  await db.query("update public.business_campaign_settings set is_active = true, delay_days = 0 where business_id = $1 and campaign_type = 'birthday'", [ids.business])
  await authenticate(ids.user)
  await db.query("select public.save_customer_profile('Persona', null, null)")
  await db.exec('reset role')
  await db.query("select set_config('request.jwt.claim.role', 'service_role', true)")
  await db.exec('set local role service_role')
  assert.equal((await db.query('select public.prepare_campaign_email_deliveries() as count')).rows[0].count, 1)
  assert.equal((await db.query('select * from public.claim_campaign_email_delivery()')).rows[0].payload.campaign_type, 'birthday')
})

test('queued emails recheck birthday and inactivity settings before sending', async () => {
  await db.query("update public.customers set marketing_consent = true, birth_date = clientuyo_private.business_local_date('es', now()) where id = $1", [ids.customer])
  await db.query("update public.business_campaign_settings set is_active = true, delay_days = 0 where business_id = $1 and campaign_type = 'birthday'", [ids.business])
  await db.query("update public.business_campaign_settings set is_active = true, delay_days = 30 where business_id = $1 and campaign_type = 'inactivity'", [ids.business])
  await db.query("insert into public.visits (business_id, customer_id, visit_date, spend) values ($1, $2, clientuyo_private.business_local_date('es', now()) - 31, 10)", [ids.business, ids.customer])
  await db.query("select set_config('request.jwt.claim.role', 'service_role', true)")
  await db.exec('set local role service_role')
  assert.equal((await db.query('select public.prepare_campaign_email_deliveries() as count')).rows[0].count, 2)
  await db.exec('reset role')
  await db.query("update public.customers set birth_date = birth_date + 1 where id = $1", [ids.customer])
  await db.query("update public.business_campaign_settings set delay_days = 60 where business_id = $1 and campaign_type = 'inactivity'", [ids.business])
  await db.exec('set local role service_role')
  assert.equal((await db.query('select * from public.claim_campaign_email_delivery()')).rows.length, 0)
  await db.exec('reset role')
  const statuses = (await db.query('select status from clientuyo_private.campaign_email_deliveries')).rows
  assert.deepEqual(statuses, [{ status: 'cancelled' }, { status: 'cancelled' }])
})
