import { test } from 'node:test'
import assert from 'node:assert/strict'
import { customerQrValue, parseCustomerQr } from '../src/customer-qr.ts'

test('a generated customer QR identifies only its own business', () => {
  const business = '11111111-1111-4111-8111-111111111111'
  const other = '22222222-2222-4222-8222-222222222222'
  const customer = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  const qr = customerQrValue(business, customer)
  assert.equal(parseCustomerQr(` ${qr.toUpperCase()} `, business), customer.toUpperCase())
  assert.equal(parseCustomerQr(qr, other), null)
  assert.equal(parseCustomerQr(`${qr}:extra`, business), null)
  assert.equal(parseCustomerQr('https://example.test', business), null)
})
