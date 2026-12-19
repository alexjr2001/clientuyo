import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatRelativeDay } from '../src/relative-date.ts'

test('formats past and future visits in Spanish and German', () => {
  const now = new Date(2026, 0, 2, 12)
  assert.equal(formatRelativeDay('2026-01-02', now, 'es-ES'), 'hoy')
  assert.equal(formatRelativeDay('2026-01-01', now, 'es-ES'), 'ayer')
  assert.equal(formatRelativeDay('2025-12-31', now, 'es-ES'), 'hace 2 días')
  assert.equal(formatRelativeDay('2025-12-31', now, 'de-DE'), 'vor 2 Tagen')
  assert.equal(formatRelativeDay('2026-01-03', now, 'es-ES'), 'dentro de 1 día')
})

test('counts calendar days across a daylight-saving transition', () => {
  const previous = process.env.TZ
  process.env.TZ = 'Europe/Berlin'
  try {
    assert.equal(formatRelativeDay('2026-03-29', new Date(2026, 2, 30, 0, 1), 'es-ES'), 'ayer')
    assert.equal(formatRelativeDay('2026-03-28', new Date(2026, 2, 30, 0, 1), 'es-ES'), 'hace 2 días')
  } finally {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
})
