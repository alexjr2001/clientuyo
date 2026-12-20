import { after, afterEach, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const ids = {
  admin: '00000000-0000-0000-0000-000000000001',
  employee: '00000000-0000-0000-0000-000000000002',
  outsider: '00000000-0000-0000-0000-000000000003',
  operator: '00000000-0000-0000-0000-000000000004',
  business: '10000000-0000-0000-0000-000000000001',
  other: '10000000-0000-0000-0000-000000000002',
  branch: '20000000-0000-0000-0000-000000000001',
  otherBranch: '20000000-0000-0000-0000-000000000002',
  customer: '30000000-0000-0000-0000-000000000001',
  otherCustomer: '30000000-0000-0000-0000-000000000002',
  request: '40000000-0000-0000-0000-000000000001',
  request2: '40000000-0000-0000-0000-000000000002',
}
let db

async function authenticate(userId) {
  await db.exec('set local role authenticated')
  await db.query("select set_config('request.jwt.claim.sub', $1, true)", [userId])
}

async function addVisits(first, last) {
  await db.query(`insert into public.visits (business_id, customer_id, branch_id, visit_date, spend)
    select $1, $2, $3, date '2026-01-01' + n, 10 from generate_series($4::int, $5::int) n`,
  [ids.business, ids.customer, ids.branch, first, last])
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
  for (const file of ['20261219191500_create_business_foundation.sql', '20261219233000_business_activity.sql', '20261220010000_visit_rewards.sql', '20261220030000_manage_loyalty_rewards.sql', '20261220040000_point_reward_redemptions.sql']) {
    await db.exec(await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8'))
  }
  await db.exec(`
    insert into auth.users (id) values ('${ids.admin}'), ('${ids.employee}'), ('${ids.outsider}'), ('${ids.operator}');
    insert into clientuyo_private.platform_operators (user_id) values ('${ids.operator}');
    insert into public.businesses (id, name, language, created_by) values ('${ids.business}', 'Negocio', 'es', '${ids.admin}'), ('${ids.other}', 'Other', 'de', '${ids.admin}');
    insert into public.branches (id, business_id, name) values ('${ids.branch}', '${ids.business}', 'Principal'), ('${ids.otherBranch}', '${ids.other}', 'Other');
    insert into public.business_memberships (business_id, user_id, role) values
      ('${ids.business}', '${ids.admin}', 'admin'), ('${ids.business}', '${ids.employee}', 'employee');
    insert into public.customers (id, business_id, name, email, phone, birth_date) values
      ('${ids.customer}', '${ids.business}', 'Cliente', 'private@example.test', '123456', '2000-01-01'),
      ('${ids.otherCustomer}', '${ids.other}', 'Other', null, null, null);
  `)
})
beforeEach(async () => { await db.exec('begin') })
afterEach(async () => { await db.exec('rollback') })
after(async () => { await db?.close() })

test('only the platform operator can edit one visit reward; business admins can edit point rewards', async () => {
  await db.query("insert into public.rewards (business_id, name, points_required) values ($1, 'Point reward', 30)", [ids.business])
  await authenticate(ids.employee)
  await db.exec('savepoint denied')
  await assert.rejects(db.query("insert into public.visit_reward_programs (business_id, name, visits_required) values ($1, 'Cafe', 10)", [ids.business]), { code: '42501' })
  await db.exec('rollback to savepoint denied')
  await db.query("update public.rewards set points_required = 20 where business_id = $1", [ids.business])
  await db.exec('reset role')
  assert.deepEqual((await db.query('select name, points_required from public.rewards where business_id = $1', [ids.business])).rows, [{ name: 'Point reward', points_required: 30 }])
  await authenticate(ids.admin)
  await db.query("update public.rewards set name = 'Updated reward', points_required = 40 where business_id = $1", [ids.business])
  await db.exec('savepoint admin_visit_reward_denied')
  await assert.rejects(db.query("insert into public.visit_reward_programs (business_id, name, visits_required) values ($1, 'Cafe', 10)", [ids.business]), { code: '42501' })
  await db.exec('rollback to savepoint admin_visit_reward_denied')
  await db.query("update public.visit_reward_programs set visits_required = 8 where business_id = $1", [ids.business])
  await db.exec('reset role')
  assert.deepEqual((await db.query('select name, visits_required from public.visit_reward_programs where business_id = $1', [ids.business])).rows, [{ name: 'Café gratis', visits_required: 10 }])
  await authenticate(ids.operator)
  await db.query("update public.visit_reward_programs set name = 'Té gratis', visits_required = 8 where business_id = $1", [ids.business])
  await db.exec('savepoint duplicate')
  await assert.rejects(db.query("insert into public.visit_reward_programs (business_id, name, visits_required) values ($1, 'Second', 5)", [ids.business]), { code: '23505' })
  await db.exec('rollback to savepoint duplicate')
  assert.equal((await db.query('select * from public.rewards')).rows.length, 1)
  assert.deepEqual((await db.query('select name, visits_required from public.visit_reward_programs where business_id = $1', [ids.business])).rows, [{ name: 'Té gratis', visits_required: 8 }])
  assert.deepEqual((await db.query('select name, points_required from public.rewards where business_id = $1', [ids.business])).rows, [{ name: 'Updated reward', points_required: 40 }])
})

test('redemption consumes one earned visit reward once and leaves visits and points intact', async () => {
  await addVisits(0, 8)
  await authenticate(ids.employee)
  let progress = (await db.query('select * from public.get_visit_reward_progress($1, $2)', [ids.business, ids.customer])).rows[0]
  assert.equal(Number(progress.visits_total), 9)
  assert.equal(Number(progress.available), 0)
  await db.exec('savepoint too_early')
  await assert.rejects(db.query('select * from public.redeem_visit_reward($1, $2, $3, $4)', [ids.business, ids.customer, ids.branch, ids.request]), { code: 'P0001' })
  await db.exec('rollback to savepoint too_early')
  await db.exec('reset role')
  await addVisits(9, 9)
  await authenticate(ids.employee)
  const first = (await db.query('select * from public.redeem_visit_reward($1, $2, $3, $4)', [ids.business, ids.customer, ids.branch, ids.request])).rows[0]
  const retry = (await db.query('select * from public.redeem_visit_reward($1, $2, $3, $4)', [ids.business, ids.customer, ids.branch, ids.request])).rows[0]
  assert.deepEqual(retry, first)
  progress = (await db.query('select * from public.get_visit_reward_progress($1, $2)', [ids.business, ids.customer])).rows[0]
  assert.equal(Number(progress.visits_total), 10)
  assert.equal(Number(progress.available), 0)
  const history = (await db.query('select recorded_by, branch_id from public.visit_reward_redemptions')).rows
  assert.deepEqual(history, [{ recorded_by: ids.employee, branch_id: ids.branch }])
  const totals = (await db.query('select count(*) as visits, sum(points) as points from public.visits where customer_id = $1', [ids.customer])).rows[0]
  assert.equal(Number(totals.visits), 10)
  assert.equal(Number(totals.points), 50)
  await db.exec('savepoint duplicate_reward')
  await assert.rejects(db.query('select * from public.redeem_visit_reward($1, $2, $3, $4)', [ids.business, ids.customer, ids.branch, ids.request2]), { code: 'P0001' })
  await db.exec('rollback to savepoint duplicate_reward')
  await db.exec('reset role')
  await addVisits(10, 19)
  await authenticate(ids.employee)
  await db.query('select * from public.redeem_visit_reward($1, $2, $3, $4)', [ids.business, ids.customer, ids.branch, ids.request2])
  assert.equal((await db.query('select * from public.visit_reward_redemptions')).rows.length, 2)
})

test('redemption rejects outsiders, foreign customers and branches, and direct writes', async () => {
  await addVisits(0, 9)
  await authenticate(ids.outsider)
  await db.exec('savepoint outsider')
  await assert.rejects(db.query('select * from public.redeem_visit_reward($1, $2, $3, $4)', [ids.business, ids.customer, ids.branch, ids.request]), { code: '42501' })
  await db.exec('rollback to savepoint outsider')
  await db.exec('reset role')
  await authenticate(ids.employee)
  for (const [customer, branch] of [[ids.otherCustomer, ids.branch], [ids.customer, ids.otherBranch]]) {
    await db.exec('savepoint mismatch')
    await assert.rejects(db.query('select * from public.redeem_visit_reward($1, $2, $3, $4)', [ids.business, customer, branch, ids.request]), { code: '22023' })
    await db.exec('rollback to savepoint mismatch')
  }
  await assert.rejects(db.query('delete from public.visit_reward_redemptions'), { code: '42501' })
})

test('existing visits earn multiple rewards and a retry does not consume another', async () => {
  await addVisits(0, 19)
  await authenticate(ids.employee)
  let progress = (await db.query('select * from public.get_visit_reward_progress($1, $2)', [ids.business, ids.customer])).rows[0]
  assert.equal(Number(progress.available), 2)
  const first = (await db.query('select * from public.redeem_visit_reward($1, $2, $3, $4)', [ids.business, ids.customer, ids.branch, ids.request])).rows[0]
  const retry = (await db.query('select * from public.redeem_visit_reward($1, $2, $3, $4)', [ids.business, ids.customer, ids.branch, ids.request])).rows[0]
  assert.equal(first.redemption_id, retry.redemption_id)
  progress = (await db.query('select * from public.get_visit_reward_progress($1, $2)', [ids.business, ids.customer])).rows[0]
  assert.equal(Number(progress.available), 1)
  await db.query('select * from public.redeem_visit_reward($1, $2, $3, $4)', [ids.business, ids.customer, ids.branch, ids.request2])
  progress = (await db.query('select * from public.get_visit_reward_progress($1, $2)', [ids.business, ids.customer])).rows[0]
  assert.equal(Number(progress.available), 0)
})

test('an anonymous card shows only the linked customer and revocation prevents future access', async () => {
  await addVisits(0, 9)
  await authenticate(ids.admin)
  await db.query("insert into public.rewards (business_id, name, points_required) values ($1, 'Café gratis', 30)", [ids.business])
  const token = (await db.query('select public.issue_customer_portal_link($1, $2) as token', [ids.business, ids.customer])).rows[0].token
  await db.exec('reset role')
  await db.exec('set local role anon')
  const card = (await db.query('select * from public.get_customer_portal($1)', [token])).rows[0]
  assert.deepEqual(Object.keys(card), ['business_id', 'customer_id', 'business_name', 'business_language', 'card_color', 'customer_name', 'visits_total', 'points', 'last_visit', 'reward_name', 'visits_required', 'rewards_available'])
  assert.equal(card.customer_name, 'Cliente')
  assert.equal(Number(card.rewards_available), 1)
  assert.equal((await db.query('select * from public.get_customer_portal($1)', ['00000000-0000-0000-0000-000000000000'])).rows.length, 0)
  await db.exec('savepoint anon_denied')
  await assert.rejects(db.query('select * from public.customers'), { code: '42501' })
  await db.exec('rollback to savepoint anon_denied')
  await db.exec('savepoint anon_issue')
  await assert.rejects(db.query('select public.issue_customer_portal_link($1, $2)', [ids.business, ids.customer]), { code: '42501' })
  await db.exec('rollback to savepoint anon_issue')
  await db.exec('reset role')
  await authenticate(ids.employee)
  await db.query('select * from public.redeem_visit_reward($1, $2, $3, $4)', [ids.business, ids.customer, ids.branch, ids.request])
  await db.exec('savepoint employee_link')
  await assert.rejects(db.query('select public.issue_customer_portal_link($1, $2)', [ids.business, ids.customer]), { code: '42501' })
  await db.exec('rollback to savepoint employee_link')
  await db.exec('reset role')
  await db.exec('set local role anon')
  const updated = (await db.query('select * from public.get_customer_portal($1)', [token])).rows[0]
  assert.equal(Number(updated.rewards_available), 0)
  assert.equal(Number(updated.points), 50)
  assert.equal(Number(updated.visits_total), 10)
  await db.exec('reset role')
  await authenticate(ids.employee)
  await db.query("select * from public.redeem_point_reward($1, $2, $3, $4, $5)", [ids.business, ids.customer, (await db.query('select id from public.rewards where business_id = $1', [ids.business])).rows[0].id, ids.branch, ids.request])
  await db.exec('reset role')
  await db.exec('set local role anon')
  assert.equal(Number((await db.query('select * from public.get_customer_portal($1)', [token])).rows[0].points), 20)
  assert.equal(Number((await db.query('select * from public.get_customer_point_rewards($1)', [token])).rows[0].points_remaining), 10)
  assert.equal((await db.query('select * from public.get_customer_point_history($1)', [token])).rows.length, 1)
  await db.exec('reset role')
  await authenticate(ids.admin)
  await db.exec('savepoint foreign_customer')
  await assert.rejects(db.query('select public.issue_customer_portal_link($1, $2)', [ids.business, ids.otherCustomer]), { code: '22023' })
  await db.exec('rollback to savepoint foreign_customer')
  await db.query('select public.revoke_customer_portal_link($1, $2)', [ids.business, ids.customer])
  const replacement = (await db.query('select public.issue_customer_portal_link($1, $2) as token', [ids.business, ids.customer])).rows[0].token
  assert.notEqual(replacement, token)
  await db.exec('reset role')
  await db.exec('set local role anon')
  assert.equal((await db.query('select * from public.get_customer_portal($1)', [token])).rows.length, 0)
})

test('point redemptions are atomic, idempotent and cannot overspend', async () => {
  await addVisits(0, 5)
  await authenticate(ids.admin)
  const rewardId = (await db.query("insert into public.rewards (business_id, name, points_required) values ($1, 'Café gratis', 30) returning id", [ids.business])).rows[0].id
  await authenticate(ids.employee)
  assert.equal(Number((await db.query('select public.get_customer_points($1, $2) as points', [ids.business, ids.customer])).rows[0].points), 30)
  const first = (await db.query('select * from public.redeem_point_reward($1, $2, $3, $4, $5)', [ids.business, ids.customer, rewardId, ids.branch, ids.request])).rows[0]
  const retry = (await db.query('select * from public.redeem_point_reward($1, $2, $3, $4, $5)', [ids.business, ids.customer, rewardId, ids.branch, ids.request])).rows[0]
  assert.deepEqual(retry, first)
  assert.equal(first.reward_name, 'Café gratis')
  assert.equal(Number(first.points_spent), 30)
  assert.equal(Number((await db.query('select public.get_customer_points($1, $2) as points', [ids.business, ids.customer])).rows[0].points), 0)
  await db.exec('savepoint overspend')
  await assert.rejects(db.query('select * from public.redeem_point_reward($1, $2, $3, $4, $5)', [ids.business, ids.customer, rewardId, ids.branch, ids.request2]), { code: 'P0001' })
  await db.exec('rollback to savepoint overspend')
  await db.exec('reset role')
  const redemption = (await db.query('select reward_name, points_spent, branch_id, recorded_by from public.point_reward_redemptions')).rows[0]
  assert.deepEqual(redemption, { reward_name: 'Café gratis', points_spent: 30, branch_id: ids.branch, recorded_by: ids.employee })
  assert.equal((await db.query('select * from public.point_reward_redemptions')).rows.length, 1)
})

test('customers may redeem the same point reward again when their remaining balance covers it', async () => {
  await addVisits(0, 11)
  await authenticate(ids.admin)
  const rewardId = (await db.query("insert into public.rewards (business_id, name, points_required) values ($1, 'Café gratis', 30) returning id", [ids.business])).rows[0].id
  await authenticate(ids.employee)
  await db.query('select * from public.redeem_point_reward($1, $2, $3, $4, $5)', [ids.business, ids.customer, rewardId, ids.branch, ids.request])
  await db.query('select * from public.redeem_point_reward($1, $2, $3, $4, $5)', [ids.business, ids.customer, rewardId, ids.branch, ids.request2])
  assert.equal(Number((await db.query('select public.get_customer_points($1, $2) as points', [ids.business, ids.customer])).rows[0].points), 0)
  assert.equal((await db.query('select * from public.point_reward_redemptions')).rows.length, 2)
})

test('point-redemption RPC enforces business, branch and write permissions', async () => {
  await addVisits(0, 9)
  await authenticate(ids.admin)
  const rewardId = (await db.query("insert into public.rewards (business_id, name, points_required) values ($1, 'Café gratis', 30) returning id", [ids.business])).rows[0].id
  await authenticate(ids.outsider)
  await db.exec('savepoint outsider_point')
  await assert.rejects(db.query('select * from public.redeem_point_reward($1, $2, $3, $4, $5)', [ids.business, ids.customer, rewardId, ids.branch, ids.request]), { code: '42501' })
  await db.exec('rollback to savepoint outsider_point')
  await db.exec('reset role')
  await authenticate(ids.employee)
  for (const [business, customer, reward, branch] of [
    [ids.business, ids.otherCustomer, rewardId, ids.branch],
    [ids.business, ids.customer, rewardId, ids.otherBranch],
  ]) {
    await db.exec('savepoint mismatch_point')
    await assert.rejects(db.query('select * from public.redeem_point_reward($1, $2, $3, $4, $5)', [business, customer, reward, branch, ids.request]), { code: '22023' })
    await db.exec('rollback to savepoint mismatch_point')
  }
  await assert.rejects(db.query('delete from public.point_reward_redemptions'), { code: '42501' })
})
