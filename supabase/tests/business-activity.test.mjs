import { after, afterEach, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const ids = {
  operator: '00000000-0000-0000-0000-000000000001',
  employee: '00000000-0000-0000-0000-000000000002',
  outsider: '00000000-0000-0000-0000-000000000003',
  admin: '00000000-0000-0000-0000-000000000004',
  business: '10000000-0000-0000-0000-000000000001',
  other: '10000000-0000-0000-0000-000000000002',
  branch: '20000000-0000-0000-0000-000000000001',
  branch2: '20000000-0000-0000-0000-000000000002',
  otherBranch: '20000000-0000-0000-0000-000000000003',
}
let db

async function authenticate(userId) {
  await db.exec('set local role authenticated')
  await db.query("select set_config('request.jwt.claim.sub', $1, true)", [userId])
  await db.query("select set_config('request.jwt.claim.role', 'authenticated', true)")
}

function shiftDate(date, days) {
  const shifted = new Date(`${date}T00:00:00Z`)
  shifted.setUTCDate(shifted.getUTCDate() + days)
  return shifted.toISOString().slice(0, 10)
}

before(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function auth.role() returns text language sql stable
      as $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'authenticated') $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    grant execute on function auth.role() to anon, authenticated, service_role;
  `)
  for (const file of ['20261219191500_create_business_foundation.sql', '20261219203000_real_platform_access.sql', '20261219220000_test_business_data.sql']) {
    await db.exec(await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8'))
  }
  await db.exec(`
    insert into auth.users (id) values ('${ids.operator}'), ('${ids.employee}'), ('${ids.outsider}'), ('${ids.admin}');
    insert into clientuyo_private.platform_operators (user_id) values ('${ids.operator}');
    insert into public.businesses (id, name, language, created_by) values
      ('${ids.business}', 'PruebaNegocio', 'es', '${ids.operator}'),
      ('${ids.other}', 'Other', 'de', '${ids.operator}');
    insert into public.branches (id, business_id, name) values
      ('${ids.branch}', '${ids.business}', 'One'), ('${ids.branch2}', '${ids.business}', 'Two'),
      ('${ids.otherBranch}', '${ids.other}', 'Other');
    insert into public.business_memberships (business_id, user_id, role) values
      ('${ids.business}', '${ids.employee}', 'employee'), ('${ids.business}', '${ids.admin}', 'admin');
  `)
  await db.exec(await readFile(new URL('../test-data/pruebanegocio.sql', import.meta.url), 'utf8'))
  await db.exec(await readFile(new URL('../migrations/20261219233000_business_activity.sql', import.meta.url), 'utf8'))
  await db.exec(await readFile(new URL('../migrations/20261220010000_visit_rewards.sql', import.meta.url), 'utf8'))
  await db.exec(await readFile(new URL('../migrations/20261220020000_campaign_operator_only.sql', import.meta.url), 'utf8'))
  await db.exec(await readFile(new URL('../migrations/20261220030000_manage_loyalty_rewards.sql', import.meta.url), 'utf8'))
  await db.exec(await readFile(new URL('../migrations/20261222000000_fixed_business_campaigns.sql', import.meta.url), 'utf8'))
  await db.exec(await readFile(new URL('../migrations/20261222100000_campaign_rewards_and_redemption.sql', import.meta.url), 'utf8'))
})
beforeEach(async () => { await db.exec('begin') })
afterEach(async () => { await db.exec('rollback') })
after(async () => { await db?.close() })

test('existing example records are preserved during migration', async () => {
  assert.equal((await db.query('select * from public.customers')).rows.length, 3)
  assert.equal((await db.query('select * from public.visits')).rows.length, 4)
  assert.equal((await db.query('select * from public.rewards')).rows.length, 1)
  assert.equal((await db.query('select * from public.campaigns')).rows.length, 1)
  assert.equal((await db.query('select * from public.test_customers')).rows.length, 3)
})

test('employee creates customers only within their business and cannot see another business', async () => {
  await db.query("insert into public.customers (business_id, name) values ($1, 'Other customer')", [ids.other])
  await authenticate(ids.employee)
  const created = await db.query("insert into public.customers (business_id, name, email, marketing_consent) values ($1, 'New customer', 'new@example.test', true) returning created_by, marketing_consent_at is not null as consent_recorded", [ids.business])
  assert.equal(created.rows[0].created_by, ids.employee)
  assert.equal(created.rows[0].consent_recorded, true)
  assert.equal((await db.query("select id from public.customers where name = 'Other customer'")).rows.length, 0)
  await assert.rejects(db.query("insert into public.customers (business_id, name) values ($1, 'Not allowed')", [ids.other]), { code: '42501' })
})

test('employee records a visit with points and the business local date, only once across branches', async () => {
  await authenticate(ids.employee)
  const customer = await db.query("insert into public.customers (business_id, name) values ($1, 'Visitor') returning id", [ids.business])
  const result = await db.query('select * from public.register_visit($1, $2, $3, 15.01)', [ids.business, customer.rows[0].id, ids.branch])
  assert.equal(result.rows[0].points, 8)
  const saved = await db.query("select recorded_by, branch_id, visit_date = (now() at time zone 'America/Bogota')::date as correct_date from public.visits where id = $1", [result.rows[0].visit_id])
  assert.deepEqual(saved.rows, [{ recorded_by: ids.employee, branch_id: ids.branch, correct_date: true }])
  await assert.rejects(db.query('select * from public.register_visit($1, $2, $3, 2)', [ids.business, customer.rows[0].id, ids.branch2]), { code: '23505' })
})

test('operator records a German business visit in Berlin time', async () => {
  await authenticate(ids.operator)
  const customer = await db.query("insert into public.customers (business_id, name) values ($1, 'Visitor') returning id", [ids.other])
  const result = await db.query('select * from public.register_visit($1, $2, $3, 12)', [ids.other, customer.rows[0].id, ids.otherBranch])
  const saved = await db.query("select visit_date = (now() at time zone 'Europe/Berlin')::date as correct_date from public.visits where id = $1", [result.rows[0].visit_id])
  assert.equal(saved.rows[0].correct_date, true)
})

test('daily cutoffs use Bogota and Berlin time, including Berlin summer time', async () => {
  const dates = await db.query(`
    select clientuyo_private.business_local_date('es', '2026-01-01 02:00:00+00')::text as bogota,
      clientuyo_private.business_local_date('de', '2026-01-01 02:00:00+00')::text as berlin_winter,
      clientuyo_private.business_local_date('de', '2026-06-01 22:30:00+00')::text as berlin_summer
  `)
  assert.deepEqual(dates.rows[0], { bogota: '2025-12-31', berlin_winter: '2026-01-01', berlin_summer: '2026-06-02' })
})

test('visit registration rejects an unauthorized user, foreign branch and invalid amount', async () => {
  const customer = await db.query("insert into public.customers (business_id, name) values ($1, 'Visitor') returning id", [ids.business])
  await authenticate(ids.outsider)
  await db.exec('savepoint unauthorized')
  await assert.rejects(db.query('select * from public.register_visit($1, $2, $3, 2)', [ids.business, customer.rows[0].id, ids.branch]), { code: '42501' })
  await db.exec('rollback to savepoint unauthorized')
  await db.exec('reset role')
  await authenticate(ids.employee)
  await db.exec('savepoint foreign_branch')
  await assert.rejects(db.query('select * from public.register_visit($1, $2, $3, 2)', [ids.business, customer.rows[0].id, ids.otherBranch]), { code: '22023' })
  await db.exec('rollback to savepoint foreign_branch')
  await db.exec('savepoint invalid_amount')
  await assert.rejects(db.query('select * from public.register_visit($1, $2, $3, 0.001)', [ids.business, customer.rows[0].id, ids.branch]), { code: '22023' })
  await db.exec('rollback to savepoint invalid_amount')
  assert.equal((await db.query('select id from public.visits where customer_id = $1', [customer.rows[0].id])).rows.length, 0)
})

test('direct visit writes and anonymous access are denied', async () => {
  await authenticate(ids.operator)
  await db.exec('savepoint denied')
  await assert.rejects(db.query('delete from public.visits'), { code: '42501' })
  await db.exec('rollback to savepoint denied')
  await db.exec('reset role')
  await db.exec('set local role anon')
  await assert.rejects(db.query('select * from public.customers'), { code: '42501' })
})

test('only business administrators can create rewards, and only operators can create campaigns', async () => {
  await authenticate(ids.employee)
  await db.exec('savepoint employee_denied')
  await assert.rejects(db.query("insert into public.rewards (business_id, name, points_required) values ($1, 'Reward', 10)", [ids.business]), { code: '42501' })
  await db.exec('rollback to savepoint employee_denied')
  assert.equal((await db.query('select * from public.campaigns')).rows.length, 0)
  await db.exec('savepoint employee_campaign_denied')
  await assert.rejects(db.query("insert into public.campaigns (business_id, name, description) values ($1, 'Campaign', 'Draft')", [ids.business]), { code: '42501' })
  await db.exec('rollback to savepoint employee_campaign_denied')
  await db.exec('reset role')
  await authenticate(ids.admin)
  const reward = await db.query("insert into public.rewards (business_id, name, points_required) values ($1, 'Reward', 10) returning created_by", [ids.business])
  assert.equal(reward.rows[0].created_by, ids.admin)
  await db.exec('savepoint admin_campaign_denied')
  await assert.rejects(db.query("insert into public.campaigns (business_id, name, description) values ($1, 'Campaign', 'Draft')", [ids.business]), { code: '42501' })
  await db.exec('rollback to savepoint admin_campaign_denied')
  await db.exec('reset role')
  await authenticate(ids.operator)
  const campaign = await db.query("insert into public.campaigns (business_id, name, description) values ($1, 'Campaign', 'Draft') returning created_by", [ids.business])
  assert.equal(campaign.rows[0].created_by, ids.operator)
  await db.exec('savepoint invalid_description')
  await assert.rejects(db.query("insert into public.campaigns (business_id, name, description) values ($1, 'Empty', '  ')", [ids.business]), { code: '23514' })
  await db.exec('rollback to savepoint invalid_description')
})

test('new businesses receive the default visit reward', async () => {
  await authenticate(ids.operator)
  const created = await db.query("select public.create_business_with_branch('New shop', 'es', '#28362d', 'Main') as id")
  const reward = await db.query('select name, visits_required from public.visit_reward_programs where business_id = $1', [created.rows[0].id])
  assert.deepEqual(reward.rows, [{ name: 'Café gratis', visits_required: 10 }])
  const campaigns = await db.query('select campaign_type from public.business_campaign_settings where business_id = $1 order by campaign_type', [created.rows[0].id])
  assert.deepEqual(campaigns.rows.map((row) => row.campaign_type), ['birthday', 'inactivity'])
})

test('each business receives the two fixed localized campaigns', async () => {
  await authenticate(ids.operator)
  const settings = await db.query(
    'select campaign_type, is_active, delay_days, email_subject from public.business_campaign_settings where business_id = $1 order by campaign_type',
    [ids.business],
  )
  assert.deepEqual(settings.rows.map(({ campaign_type, is_active, delay_days }) => ({ campaign_type, is_active, delay_days })), [
    { campaign_type: 'birthday', is_active: false, delay_days: 0 },
    { campaign_type: 'inactivity', is_active: false, delay_days: 30 },
  ])
  const german = await db.query(
    "select email_subject from public.business_campaign_settings where business_id = $1 and campaign_type = 'birthday'",
    [ids.other],
  )
  assert.equal(german.rows[0].email_subject, 'Alles Gute zum Geburtstag, {{nombre}}!')
})

test('business admins can edit only predefined campaign settings for their business', async () => {
  await authenticate(ids.admin)
  const updated = await db.query(
    "update public.business_campaign_settings set is_active = true, delay_days = 45, reward_description = '10% de descuento', valid_for_days = 14, email_subject = 'Te extrañamos' where business_id = $1 and campaign_type = 'inactivity' returning is_active, delay_days, reward_description, valid_for_days, email_subject",
    [ids.business],
  )
  assert.deepEqual(updated.rows, [{ is_active: true, delay_days: 45, reward_description: '10% de descuento', valid_for_days: 14, email_subject: 'Te extrañamos' }])
  assert.equal((await db.query('select * from public.business_campaign_settings where business_id = $1', [ids.other])).rows.length, 0)
  assert.equal((await db.query("update public.business_campaign_settings set is_active = true where business_id = $1 returning id", [ids.other])).rows.length, 0)
  await db.exec('savepoint campaign_insert_denied')
  await assert.rejects(
    db.query("insert into public.business_campaign_settings (business_id, campaign_type, delay_days, email_subject, email_body) values ($1, 'custom', 1, 'Custom', 'Custom')", [ids.business]),
    { code: '42501' },
  )
  await db.exec('rollback to savepoint campaign_insert_denied')
  await db.exec('savepoint campaign_type_immutable')
  await assert.rejects(
    db.query("update public.business_campaign_settings set campaign_type = 'custom' where business_id = $1", [ids.business]),
    { code: '42501' },
  )
  await db.exec('rollback to savepoint campaign_type_immutable')
  await db.exec('savepoint campaign_delete_denied')
  await assert.rejects(
    db.query('delete from public.business_campaign_settings where business_id = $1', [ids.business]),
    { code: '42501' },
  )
  await db.exec('rollback to savepoint campaign_delete_denied')
  await db.exec('reset role')
  await authenticate(ids.employee)
  assert.equal((await db.query('select * from public.business_campaign_settings')).rows.length, 0)
})

test('inactivity coupons require consent, an eligible return visit and can be redeemed once', async () => {
  const localToday = (await db.query("select clientuyo_private.business_local_date('es', now())::text as today")).rows[0].today
  const customer = await db.query(
    "insert into public.customers (business_id, name, email, marketing_consent) values ($1, 'Returning customer', 'returning@example.test', true) returning id",
    [ids.business],
  )
  await db.query(
    'insert into public.visits (business_id, customer_id, branch_id, visit_date, spend) values ($1, $2, $3, $4, 10)',
    [ids.business, customer.rows[0].id, ids.branch, shiftDate(localToday, -31)],
  )
  await db.query(
    "update public.business_campaign_settings set is_active = true, reward_description = '10% de descuento' where business_id = $1 and campaign_type = 'inactivity'",
    [ids.business],
  )

  await authenticate(ids.operator)
  const issued = await db.query(
    "select * from public.issue_campaign_coupon($1, $2, 'inactivity')",
    [ids.business, customer.rows[0].id],
  )
  assert.equal(issued.rows[0].created, true)
  assert.equal(issued.rows[0].reward_description, '10% de descuento')
  assert.equal(issued.rows[0].valid_from.toISOString().slice(0, 10), localToday)
  const retry = await db.query(
    "select * from public.issue_campaign_coupon($1, $2, 'inactivity')",
    [ids.business, customer.rows[0].id],
  )
  assert.equal(retry.rows[0].created, false)
  assert.equal(retry.rows[0].coupon_id, issued.rows[0].coupon_id)
  await db.query(
    "update public.business_campaign_settings set reward_description = '20% de descuento' where business_id = $1 and campaign_type = 'inactivity'",
    [ids.business],
  )

  await db.exec('reset role')
  await authenticate(ids.employee)
  const available = await db.query(
    'select * from public.get_customer_campaign_coupons($1, $2)',
    [ids.business, customer.rows[0].id],
  )
  assert.deepEqual(available.rows.map((row) => row.reward_description), ['10% de descuento'])
  await db.exec('savepoint employee_cannot_issue_campaign_coupon')
  await assert.rejects(
    db.query("select * from public.issue_campaign_coupon($1, $2, 'inactivity')", [ids.business, customer.rows[0].id]),
    { code: '42501' },
  )
  await db.exec('rollback to savepoint employee_cannot_issue_campaign_coupon')
  await db.exec('savepoint employee_cannot_read_coupon_table')
  await assert.rejects(db.query('select * from public.campaign_coupons'), { code: '42501' })
  await db.exec('rollback to savepoint employee_cannot_read_coupon_table')

  const visit = await db.query(
    'select * from public.register_visit($1, $2, $3, 20, $4)',
    [ids.business, customer.rows[0].id, ids.branch, issued.rows[0].coupon_id],
  )
  assert.equal(visit.rows[0].campaign_reward_description, '10% de descuento')
  assert.equal((await db.query('select * from public.get_customer_campaign_coupons($1, $2)', [ids.business, customer.rows[0].id])).rows.length, 0)
  await db.exec('reset role')
  const redeemed = await db.query(
    'select redeemed_at is not null as redeemed, redeemed_by, redeemed_branch_id, visit_id from public.campaign_coupons where id = $1',
    [issued.rows[0].coupon_id],
  )
  assert.deepEqual(redeemed.rows, [{
    redeemed: true,
    redeemed_by: ids.employee,
    redeemed_branch_id: ids.branch,
    visit_id: visit.rows[0].visit_id,
  }])
})

test('birthday coupons are issued only on their configured birthday schedule', async () => {
  const localToday = (await db.query("select clientuyo_private.business_local_date('es', now())::text as today")).rows[0].today
  const birthdayCustomer = await db.query(
    "insert into public.customers (business_id, name, email, birth_date, marketing_consent) values ($1, 'Birthday customer', 'birthday@example.test', $2, true) returning id",
    [ids.business, `2000-${localToday.slice(5)}`],
  )
  const otherBirthdayCustomer = await db.query(
    "insert into public.customers (business_id, name, email, birth_date, marketing_consent) values ($1, 'Other birthday', 'other-birthday@example.test', $2, true) returning id",
    [ids.business, `2000-${shiftDate(localToday, -1).slice(5)}`],
  )
  await db.query(
    "update public.business_campaign_settings set is_active = true, delay_days = 0, reward_description = 'Postre gratis', valid_for_days = 7 where business_id = $1 and campaign_type = 'birthday'",
    [ids.business],
  )
  await authenticate(ids.operator)
  const issued = await db.query(
    "select * from public.issue_campaign_coupon($1, $2, 'birthday')",
    [ids.business, birthdayCustomer.rows[0].id],
  )
  assert.equal(issued.rows[0].created, true)
  assert.equal(issued.rows[0].valid_from.toISOString().slice(0, 10), localToday)
  await db.exec('reset role')
  await db.exec('set local role service_role')
  await db.query("select set_config('request.jwt.claim.role', 'service_role', true)")
  const retry = await db.query(
    "select * from public.issue_campaign_coupon($1, $2, 'birthday')",
    [ids.business, birthdayCustomer.rows[0].id],
  )
  assert.equal(retry.rows[0].created, false)
  await db.exec('savepoint birthday_not_due')
  await assert.rejects(
    db.query("select * from public.issue_campaign_coupon($1, $2, 'birthday')", [ids.business, otherBirthdayCustomer.rows[0].id]),
    { code: 'P0001' },
  )
  await db.exec('rollback to savepoint birthday_not_due')

  await db.exec('reset role')
  await authenticate(ids.employee)
  const visit = await db.query(
    'select * from public.register_visit($1, $2, $3, 15, $4)',
    [ids.business, birthdayCustomer.rows[0].id, ids.branch, issued.rows[0].coupon_id],
  )
  assert.equal(visit.rows[0].campaign_reward_description, 'Postre gratis')
})

test('expired campaign coupons are hidden and cannot record a visit', async () => {
  const localToday = (await db.query("select clientuyo_private.business_local_date('es', now())::text as today")).rows[0].today
  const customer = await db.query(
    "insert into public.customers (business_id, name, email, marketing_consent) values ($1, 'Expired offer customer', 'expired@example.test', true) returning id",
    [ids.business],
  )
  await db.query(
    'insert into public.visits (business_id, customer_id, branch_id, visit_date, spend) values ($1, $2, $3, $4, 10)',
    [ids.business, customer.rows[0].id, ids.branch, shiftDate(localToday, -31)],
  )
  await db.query(
    "update public.business_campaign_settings set is_active = true where business_id = $1 and campaign_type = 'inactivity'",
    [ids.business],
  )
  await authenticate(ids.operator)
  const issued = await db.query(
    "select * from public.issue_campaign_coupon($1, $2, 'inactivity')",
    [ids.business, customer.rows[0].id],
  )
  await db.exec('reset role')
  await db.query(
    'update public.campaign_coupons set valid_from = $2, expires_at = $3 where id = $1',
    [issued.rows[0].coupon_id, shiftDate(localToday, -2), shiftDate(localToday, -1)],
  )
  await authenticate(ids.employee)
  assert.equal((await db.query('select * from public.get_customer_campaign_coupons($1, $2)', [ids.business, customer.rows[0].id])).rows.length, 0)
  await db.exec('savepoint expired_campaign_coupon')
  await assert.rejects(
    db.query('select * from public.register_visit($1, $2, $3, 20, $4)', [ids.business, customer.rows[0].id, ids.branch, issued.rows[0].coupon_id]),
    { code: 'P0001' },
  )
  await db.exec('rollback to savepoint expired_campaign_coupon')
  assert.equal((await db.query('select id from public.visits where customer_id = $1 and visit_date = $2', [customer.rows[0].id, localToday])).rows.length, 0)
})

test('activity schema also installs without the earlier sample tables', async () => {
  const clean = new PGlite()
  try {
    await clean.exec(`
      create role anon nologin;
      create role authenticated nologin;
      create role service_role nologin;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
      create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
      grant usage on schema auth to anon, authenticated;
      grant execute on function auth.uid() to anon, authenticated;
      grant execute on function auth.role() to anon, authenticated, service_role;
    `)
    await clean.exec(await readFile(new URL('../migrations/20261219191500_create_business_foundation.sql', import.meta.url), 'utf8'))
    await clean.exec(await readFile(new URL('../migrations/20261219233000_business_activity.sql', import.meta.url), 'utf8'))
    await clean.exec(await readFile(new URL('../migrations/20261222000000_fixed_business_campaigns.sql', import.meta.url), 'utf8'))
    await clean.exec(await readFile(new URL('../migrations/20261222100000_campaign_rewards_and_redemption.sql', import.meta.url), 'utf8'))
    assert.equal((await clean.query('select * from public.customers')).rows.length, 0)
    assert.equal((await clean.query('select * from public.business_campaign_settings')).rows.length, 0)
  } finally {
    await clean.close()
  }
})
