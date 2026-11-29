import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  STATE_TEXT,
  formatAgoFr,
  incidents,
  isStale,
  matrixFor,
  parseOpsStatus,
  safeHttpsHref,
  verdict,
} from '../sanity/tools/ops/opsModel';
import type { CheckState, OpsCheck } from '../sanity/tools/ops/types';

const NOW = Date.parse('2026-01-15T12:00:00Z');
const iso = (offsetSec: number) => new Date(NOW + offsetSec * 1000).toISOString();

const check = (over: Partial<OpsCheck> = {}): OpsCheck => ({
  _key: 'a-1',
  group: 'g1',
  target: 'site-a.example',
  label: 'Réponse',
  state: 'ok',
  value: '200',
  since: iso(-3600),
  ...over,
});

const doc = (over: Record<string, unknown> = {}) => ({
  _id: 'drafts.ops-status',
  _type: 'opsStatus',
  schemaVersion: 1,
  generatedAt: iso(-60),
  intervalSec: 300,
  groups: [{ _key: 'g1', key: 'g1', title: 'Groupe A', layout: 'matrix' }],
  checks: [check()],
  events: [],
  collector: { durationMs: 1200, errors: 0 },
  ...over,
});

test('parseOpsStatus : absent, version inconnue, document complet', () => {
  assert.deepEqual(parseOpsStatus(null), { kind: 'missing' });
  assert.deepEqual(parseOpsStatus(undefined), { kind: 'missing' });
  const bad = parseOpsStatus({ ...doc(), schemaVersion: 2 });
  assert.equal(bad.kind, 'invalid');
  assert.ok(bad.kind === 'invalid' && bad.reason.includes('2'));
  const ok = parseOpsStatus(doc());
  assert.equal(ok.kind, 'ok');
  assert.ok(ok.kind === 'ok' && ok.status.checks.length === 1 && ok.status.groups[0].layout === 'matrix');
});

test('parseOpsStatus tolère un document abîmé', () => {
  const r = parseOpsStatus(
    doc({
      groups: undefined,
      events: 'nope',
      checks: [
        check({ state: 'red' as CheckState }),
        { ...check({ _key: 'a-2' }), label: undefined },
        check({ _key: 'a-3', href: 'javascript:alert(1)' }),
        check({ _key: 'a-4', value: 'x'.repeat(200), detail: 'd'.repeat(900) }),
        'pas un objet',
        null,
      ],
    }),
  );
  assert.equal(r.kind, 'ok');
  if (r.kind !== 'ok') return;
  assert.deepEqual(r.status.groups, []);
  assert.deepEqual(r.status.events, []);
  assert.equal(r.status.checks.length, 4);
  assert.equal(r.status.checks[0].state, 'unknown');
  assert.equal(r.status.checks[1].label, '—');
  assert.equal(r.status.checks[2].href, undefined);
  assert.equal(r.status.checks[3].value.length, 60);
  assert.equal(r.status.checks[3].detail?.length, 400);
});

test('parseOpsStatus : date de relevé illisible → invalide', () => {
  const r = parseOpsStatus(doc({ generatedAt: 'hier' }));
  assert.equal(r.kind, 'invalid');
});

test('isStale : seuil à 3 × intervalSec', () => {
  const at = (age: number) => parseOpsStatusOk(doc({ generatedAt: iso(-age) }));
  assert.equal(isStale(at(899), NOW), false);
  assert.equal(isStale(at(901), NOW), true);
});

test('isStale / formatAgoFr avec une date future', () => {
  const s = parseOpsStatusOk(doc({ generatedAt: iso(120) }));
  assert.equal(isStale(s, NOW), false);
  assert.equal(formatAgoFr(s.generatedAt, NOW), "à l'instant");
});

test('formatAgoFr', () => {
  assert.equal(formatAgoFr(iso(-30), NOW), "à l'instant");
  assert.equal(formatAgoFr(iso(-180), NOW), 'il y a 3 min');
  assert.equal(formatAgoFr(iso(-2 * 3600), NOW), 'il y a 2 h');
  assert.equal(formatAgoFr(iso(-4 * 86400), NOW), 'il y a 4 j');
});

test('verdict', () => {
  const c = (state: CheckState) => check({ state });
  const v = verdict([c('ok'), c('warn'), c('crit'), c('unknown')]);
  assert.equal(v.worst, 'crit');
  assert.equal(v.counts.warn, 1);
  assert.equal(verdict([c('ok'), c('unknown')]).worst, 'unknown');
  assert.equal(verdict([]).worst, 'ok');
});

test('incidents : crit, warn, unknown ; le plus ancien d\'abord ; les ok exclus', () => {
  const list = incidents([
    check({ _key: 'k1', state: 'warn', since: iso(-100) }),
    check({ _key: 'k2', state: 'ok' }),
    check({ _key: 'k3', state: 'crit', since: iso(-50) }),
    check({ _key: 'k4', state: 'crit', since: iso(-500) }),
    check({ _key: 'k5', state: 'unknown', since: iso(-900) }),
  ]);
  assert.deepEqual(list.map((c) => c._key), ['k4', 'k3', 'k1', 'k5']);
});

test('matrixFor : colonnes dans l\'ordre d\'apparition, cellule manquante = null', () => {
  const m = matrixFor('g1', [
    check({ _key: 'r1', target: 'site-a.example', label: 'Réponse', href: 'https://site-a.example/' }),
    check({ _key: 'r2', target: 'site-a.example', label: 'Indicateur A' }),
    check({ _key: 'r3', target: 'site-b.example', label: 'Réponse' }),
    check({ _key: 'r4', group: 'autre', target: 'site-c.example', label: 'Z' }),
  ]);
  assert.deepEqual(m.columns, ['Réponse', 'Indicateur A']);
  assert.equal(m.rows.length, 2);
  assert.equal(m.rows[0].href, 'https://site-a.example/');
  assert.equal(m.rows[1].cells[1], null);
  assert.equal(m.rows[1].cells[0]?._key, 'r3');
});

test('safeHttpsHref', () => {
  assert.equal(safeHttpsHref('https://site-a.example/'), 'https://site-a.example/');
  assert.equal(safeHttpsHref('http://site-a.example/'), undefined);
  assert.equal(safeHttpsHref('javascript:alert(1)'), undefined);
  assert.equal(safeHttpsHref(42), undefined);
});

test('STATE_TEXT', () => {
  assert.deepEqual(STATE_TEXT, { ok: 'en ordre', warn: 'à surveiller', crit: 'incident', unknown: 'illisible' });
});

function parseOpsStatusOk(raw: unknown) {
  const r = parseOpsStatus(raw);
  assert.equal(r.kind, 'ok');
  if (r.kind !== 'ok') throw new Error('attendu : ok');
  return r.status;
}
