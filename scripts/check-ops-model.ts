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
  assert.equal(safeHttpsHref('https://amatencio.com/'), 'https://amatencio.com/');
  assert.equal(safeHttpsHref('https://blog.amatencio.com/x'), 'https://blog.amatencio.com/x');
  assert.equal(safeHttpsHref('http://blog.amatencio.com/'), undefined);
  assert.equal(safeHttpsHref('https://studio.amatencio.com.evil.example/'), undefined);
  assert.equal(safeHttpsHref('https://evil.example/'), undefined);
  assert.equal(safeHttpsHref('https://amatencio.com@evil.example/'), undefined);
  assert.equal(safeHttpsHref('https://user:pw@amatencio.com/'), undefined);
  assert.equal(safeHttpsHref('https://notamatencio.com/'), undefined);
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

// ── Bandeau de verdict (§6.3) : phrases mot pour mot ───────────────────────────
import { bannerFor, formatDurationFr, formatNextFr } from '../sanity/tools/ops/opsModel';
import type { OpsStatus } from '../sanity/tools/ops/types';

const okStatus = (checks: OpsCheck[], generatedAtOffset = -180): OpsStatus => {
  const r = parseOpsStatus(doc({ generatedAt: iso(generatedAtOffset), checks }));
  if (r.kind !== 'ok') throw new Error('doc de test invalide');
  return r.status;
};
const base = { loading: false, error: null as string | null, now: NOW };

test('bandeau : lecture en cours, erreur, absent, invalide', () => {
  assert.deepEqual(bannerFor({ ...base, loading: true, result: null }), {
    tone: 'default', state: 'loading', text: 'Lecture du relevé…', stale: false,
  });
  const err = bannerFor({ ...base, error: 'boom', result: null });
  assert.equal(err.tone, 'critical');
  assert.equal(err.text, "Relevé illisible : boom. Vérifie ta connexion au Studio et tes droits de lecture sur le contenu.");
  const miss = bannerFor({ ...base, result: { kind: 'missing' } });
  assert.equal(miss.tone, 'caution');
  assert.equal(miss.text, "Aucun relevé reçu : le collecteur du serveur n'a encore rien publié.");
  const inv = bannerFor({ ...base, result: { kind: 'invalid', reason: 'schemaVersion 2' } });
  assert.equal(inv.tone, 'caution');
  assert.equal(inv.text, 'Relevé dans un format inconnu (schemaVersion 2) : le Studio doit être mis à jour.');
});

test('bandeau : tout vert, points à surveiller, incidents, illisibles', () => {
  const ok = bannerFor({ ...base, result: { kind: 'ok', status: okStatus([check(), check({ _key: 'b' })]) } });
  assert.equal(ok.tone, 'positive');
  assert.equal(ok.text, 'Tout fonctionne : 2 indicateurs au vert');
  const one = bannerFor({ ...base, result: { kind: 'ok', status: okStatus([check({ state: 'warn' })]) } });
  assert.equal(one.tone, 'caution');
  assert.equal(one.text, '1 point à surveiller');
  const warns = bannerFor({ ...base, result: { kind: 'ok', status: okStatus([check({ state: 'warn' }), check({ _key: 'b', state: 'warn' })]) } });
  assert.equal(warns.text, '2 points à surveiller');
  const crit = bannerFor({ ...base, result: { kind: 'ok', status: okStatus([check({ state: 'crit' }), check({ _key: 'b', state: 'warn' })]) } });
  assert.equal(crit.tone, 'critical');
  assert.equal(crit.text, '1 incident');
  const crits = bannerFor({ ...base, result: { kind: 'ok', status: okStatus([check({ state: 'crit' }), check({ _key: 'b', state: 'crit' })]) } });
  assert.equal(crits.text, '2 incidents');
  const unk = bannerFor({ ...base, result: { kind: 'ok', status: okStatus([check({ state: 'unknown' }), check({ _key: 'b', state: 'unknown' })]) } });
  assert.equal(unk.tone, 'caution');
  assert.equal(unk.text, '2 indicateurs illisibles');
});

test('bandeau : périmé prime sur tout, et marque stale', () => {
  const status = okStatus([check()], -(3 * 300 + 60) - 3600); // > 3 × 300 s, ~1 h 16
  const b = bannerFor({ ...base, result: { kind: 'ok', status } });
  assert.equal(b.tone, 'critical');
  assert.equal(b.stale, true);
  assert.match(b.text, /^Serveur muet depuis 1 h 16 min\. Dernier relevé le .+ à .+\. Le serveur, le collecteur ou l'écriture dans Sanity est en panne : les états ci-dessous sont ceux d'avant\.$/);
});

test('bandeau : ligne 2 (relevé il y a, prochain dans)', () => {
  const b = bannerFor({ ...base, result: { kind: 'ok', status: okStatus([check()], -180) } });
  assert.equal(b.sub, 'Relevé il y a 3 min · prochain dans ~2 min');
  assert.equal(b.stale, false);
});

test('formatDurationFr et formatNextFr', () => {
  assert.equal(formatDurationFr(40_000), '40 s');
  assert.equal(formatDurationFr(5 * 60_000), '5 min');
  assert.equal(formatDurationFr(3600_000), '1 h');
  assert.equal(formatDurationFr((3600 + 16 * 60) * 1000), '1 h 16 min');
  assert.equal(formatDurationFr((26 * 3600) * 1000), '1 j 2 h');
  assert.equal(formatNextFr(300, 180 * 1000), 'prochain dans ~2 min');
  assert.equal(formatNextFr(300, 290 * 1000), 'prochain dans < 1 min');
  assert.equal(formatNextFr(300, 400 * 1000), 'prochain relevé attendu');
});

test('plafond : au plus 200 relevés gardés', () => {
  const many = Array.from({ length: 500 }, (_, i) => check({ _key: `c-${i}` }));
  const r = parseOpsStatus(doc({ checks: many }));
  assert.equal(r.kind, 'ok');
  if (r.kind === 'ok') assert.equal(r.status.checks.length, 200);
});

test('isStale : une date trop loin dans le futur est suspecte, donc périmée', () => {
  const near = parseOpsStatusOk(doc({ generatedAt: iso(9 * 60) }));
  assert.equal(isStale(near, NOW), false);
  const far = parseOpsStatusOk(doc({ generatedAt: iso(11 * 60) }));
  assert.equal(isStale(far, NOW), true);
});

test('dates normalisées en ISO UTC', () => {
  const r = parseOpsStatusOk(doc({ checks: [check({ _key: 'd', since: 'Jan 1 2026 10:00 +0200' })] }));
  assert.equal(r.checks[0].since, '2026-01-01T08:00:00.000Z');
});

test('intervalSec borné : un document ne peut pas rendre le relevé « jamais périmé »', () => {
  const s = parseOpsStatusOk(doc({ intervalSec: 1e9, generatedAt: iso(-4 * 3600) }));
  assert.equal(isStale(s, NOW), true);
});

test('plafond : au plus 20 groupes gardés', () => {
  const many = Array.from({ length: 500 }, (_, i) => ({ key: `g-${i}`, title: `Groupe ${i}`, layout: 'list' }));
  const s = parseOpsStatusOk(doc({ groups: many }));
  assert.equal(s.groups.length, 20);
});

test('intervalSec : plancher à 300 s (cadence réelle), un document ne peut pas rendre le relevé « muet » par intermittence', () => {
  const s = parseOpsStatusOk(doc({ intervalSec: 0.001, generatedAt: iso(-10 * 60) }));
  assert.equal(s.intervalSec, 300);
  assert.equal(parseOpsStatusOk(doc({ intervalSec: 60 })).intervalSec, 300);
  // un relevé de 4 min, avec un intervalle forgé à 60 s, ne doit pas être périmé (la cadence réelle est de 5 min)
  assert.equal(isStale(parseOpsStatusOk(doc({ intervalSec: 60, generatedAt: iso(-4 * 60) })), NOW), false);
});

test('caractères bidirectionnels et de largeur nulle retirés du texte affiché', () => {
  const s = parseOpsStatusOk(doc({ checks: [check({ _key: 'bidi', target: 'Ser‮veur​', label: 'a⁦b﻿c', value: 'x‎y' })] }));
  assert.equal(s.checks[0].target, 'Serveur');
  assert.equal(s.checks[0].label, 'abc');
  assert.equal(s.checks[0].value, 'xy');
});

test('caractères invisibles : séparateurs de ligne, contrôles C1, remplisseurs, sélecteurs, « tags » retirés', () => {
  const junk = '\u061c\u2028\u2029\u0085\u009f\u00ad\u180e\u206a\u115f\u1160\u3164\uffa0\ufe0f\ufff9\u{e0041}';
  const s = parseOpsStatusOk(doc({ checks: [check({ _key: 'inv', target: `Ser${junk}veur`, label: `a${junk}b`, value: `x${junk}y` })] }));
  assert.equal(s.checks[0].target, 'Serveur');
  assert.equal(s.checks[0].label, 'ab');
  assert.equal(s.checks[0].value, 'xy');
});
