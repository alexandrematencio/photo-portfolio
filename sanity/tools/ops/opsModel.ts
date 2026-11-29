// Fonctions pures du tableau de bord : aucun import React ni Sanity.
// Le document vient d'un autre système : on ne lui fait jamais confiance (P4).
import type { CheckState, OpsCheck, OpsEvent, OpsGroup, OpsStatus, ParseResult } from './types';

export const STATE_TEXT: Record<CheckState, string> = {
  ok: 'en ordre',
  warn: 'à surveiller',
  crit: 'incident',
  unknown: 'illisible',
};

const STATES: readonly CheckState[] = ['ok', 'warn', 'crit', 'unknown'];
const VALUE_MAX = 60;
const DETAIL_MAX = 400;
const EVENTS_MAX = 30;
const CHECKS_MAX = 200;
const GROUPS_MAX = 20;
/** Le collecteur publie toutes les 300 s (contrat §3) : un intervalle annoncé plus court rendrait le relevé « muet » par intermittence. */
const INTERVAL_MIN = 300;
/** Un intervalle annoncé plus long qu'une heure rendrait le relevé « jamais périmé » : on le plafonne. */
const INTERVAL_MAX = 3600;
/** Au-delà, une date du relevé dans le futur n'est plus un simple décalage d'horloge. */
const FUTURE_TOLERANCE_MS = 10 * 60 * 1000;
const HREF_HOST = /^(?:[a-z0-9-]+\.)*amatencio\.com$/;
const DEFAULT_INTERVAL = 300;
const STALE_FACTOR = 3;
const KEY = /^[a-z0-9-]+$/;
/** Contrôles (C0, DEL, C1), tout caractère de format Unicode (marques bidirectionnelles, largeur nulle, « tags », trait d'union conditionnel…), séparateurs de ligne et de paragraphe, remplisseurs Hangul, sélecteurs de variation : un texte forgé ne doit pas se déguiser en une autre ligne ni porter de l'espace invisible. */
const CONTROL = /[\p{Cc}\p{Cf}\u2028\u2029\u115f\u1160\u3164\uffa0\ufe00-\ufe0f]/gu;

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

function text(x: unknown, max: number, fallback = ''): string {
  if (typeof x !== 'string') return fallback;
  return x.replace(CONTROL, '').slice(0, max);
}

function stateOf(x: unknown): CheckState {
  return typeof x === 'string' && (STATES as readonly string[]).includes(x) ? (x as CheckState) : 'unknown';
}

/** Un lien n'est gardé que s'il est en https://, sans identifiants, sur amatencio.com ou l'un de ses sous-domaines. */
export function safeHttpsHref(s: unknown): string | undefined {
  if (typeof s !== 'string' || !s.startsWith('https://')) return undefined;
  try {
    const u = new URL(s);
    const ok = u.protocol === 'https:' && !u.username && !u.password && HREF_HOST.test(u.hostname);
    return ok ? s : undefined;
  } catch {
    return undefined;
  }
}

function isoOr(x: unknown, fallback: string): string {
  if (typeof x !== 'string') return fallback;
  const t = Date.parse(x);
  return Number.isNaN(t) ? fallback : new Date(t).toISOString();
}

function parseCheck(raw: unknown, i: number, generatedAt: string): OpsCheck | null {
  if (!isObj(raw)) return null;
  const href = safeHttpsHref(raw.href);
  const detail = text(raw.detail, DETAIL_MAX);
  return {
    _key: text(raw._key, 80, `check-${i}`) || `check-${i}`,
    group: text(raw.group, 40),
    target: text(raw.target, VALUE_MAX, '—') || '—',
    label: text(raw.label, VALUE_MAX, '—') || '—',
    state: stateOf(raw.state),
    value: text(raw.value, VALUE_MAX),
    ...(detail ? { detail } : {}),
    since: isoOr(raw.since, generatedAt),
    ...(href ? { href } : {}),
  };
}

function parseEvent(raw: unknown, i: number, generatedAt: string): OpsEvent | null {
  if (!isObj(raw)) return null;
  return {
    _key: text(raw._key, 120, `event-${i}`) || `event-${i}`,
    at: isoOr(raw.at, generatedAt),
    checkKey: text(raw.checkKey, 80),
    target: text(raw.target, VALUE_MAX, '—') || '—',
    label: text(raw.label, VALUE_MAX, '—') || '—',
    from: stateOf(raw.from),
    to: stateOf(raw.to),
    value: text(raw.value, VALUE_MAX),
  };
}

function parseGroup(raw: unknown): OpsGroup | null {
  if (!isObj(raw)) return null;
  const key = typeof raw.key === 'string' && KEY.test(raw.key) ? raw.key : null;
  if (!key) return null;
  return {
    _key: key,
    key,
    title: text(raw.title, VALUE_MAX, key) || key,
    layout: raw.layout === 'matrix' ? 'matrix' : 'list',
  };
}

const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

/** Valide la forme sans se fier au contenu : jamais d'exception, seulement un résultat typé. */
export function parseOpsStatus(raw: unknown): ParseResult {
  if (raw === null || raw === undefined) return { kind: 'missing' };
  if (!isObj(raw)) return { kind: 'invalid', reason: 'document illisible' };
  if (raw.schemaVersion !== 1) return { kind: 'invalid', reason: `schemaVersion ${String(raw.schemaVersion)}` };
  if (typeof raw.generatedAt !== 'string' || Number.isNaN(Date.parse(raw.generatedAt))) {
    return { kind: 'invalid', reason: 'date du relevé illisible' };
  }
  const generatedAt = raw.generatedAt;
  const interval =
    typeof raw.intervalSec === 'number' && raw.intervalSec > 0 ? Math.min(Math.max(raw.intervalSec, INTERVAL_MIN), INTERVAL_MAX) : DEFAULT_INTERVAL;
  const collector = isObj(raw.collector) ? raw.collector : {};
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
  const status: OpsStatus = {
    _id: 'drafts.ops-status',
    _type: 'opsStatus',
    schemaVersion: 1,
    generatedAt,
    intervalSec: interval,
    groups: list(raw.groups).slice(0, GROUPS_MAX).map(parseGroup).filter((g): g is OpsGroup => g !== null),
    checks: list(raw.checks)
      .slice(0, CHECKS_MAX)
      .map((c, i) => parseCheck(c, i, generatedAt))
      .filter((c): c is OpsCheck => c !== null),
    events: list(raw.events)
      .slice(0, EVENTS_MAX)
      .map((e, i) => parseEvent(e, i, generatedAt))
      .filter((e): e is OpsEvent => e !== null),
    collector: { durationMs: num(collector.durationMs), errors: num(collector.errors) },
  };
  return { kind: 'ok', status };
}

/** Périmé : plus de 3 intervalles depuis le relevé, ou une date plus de 10 min dans le futur (horloge fausse ou document forgé). */
export function isStale(status: OpsStatus, now: number): boolean {
  const age = now - Date.parse(status.generatedAt);
  return age > STALE_FACTOR * status.intervalSec * 1000 || age < -FUTURE_TOLERANCE_MS;
}

export function formatAgoFr(iso: string, now: number): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '—';
  const s = Math.floor((now - t) / 1000);
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  return `il y a ${Math.floor(s / 86400)} j`;
}

const SEVERITY: Record<CheckState, number> = { crit: 3, warn: 2, unknown: 1, ok: 0 };

export function verdict(checks: OpsCheck[]): { worst: CheckState; counts: Record<CheckState, number> } {
  const counts: Record<CheckState, number> = { ok: 0, warn: 0, crit: 0, unknown: 0 };
  let worst: CheckState = 'ok';
  for (const c of checks) {
    counts[c.state] += 1;
    if (SEVERITY[c.state] > SEVERITY[worst]) worst = c.state;
  }
  return { worst, counts };
}

/** Tout ce qui n'est pas « ok » : crit, warn, unknown ; à état égal, le plus ancien d'abord. */
export function incidents(checks: OpsCheck[]): OpsCheck[] {
  return checks
    .filter((c) => c.state !== 'ok')
    .sort((a, b) => SEVERITY[b.state] - SEVERITY[a.state] || Date.parse(a.since) - Date.parse(b.since));
}

export function matrixFor(
  group: string,
  checks: OpsCheck[],
): { columns: string[]; rows: { target: string; href?: string; cells: (OpsCheck | null)[] }[] } {
  const own = checks.filter((c) => c.group === group);
  const columns: string[] = [];
  const targets: string[] = [];
  for (const c of own) {
    if (!columns.includes(c.label)) columns.push(c.label);
    if (!targets.includes(c.target)) targets.push(c.target);
  }
  const rows = targets.map((target) => {
    const mine = own.filter((c) => c.target === target);
    const href = mine.find((c) => c.href)?.href;
    return {
      target,
      ...(href ? { href } : {}),
      cells: columns.map((label) => mine.find((c) => c.label === label) ?? null),
    };
  });
  return { columns, rows };
}

/** 40 s · 5 min · 1 h 16 min · 1 j 2 h. */
export function formatDurationFr(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s} s`;
  const min = Math.floor(s / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d} j ${h % 24} h` : `${d} j`;
}

/** `ageMs` = âge du relevé. Reste de l'intervalle avant le prochain. */
export function formatNextFr(intervalSec: number, ageMs: number): string {
  const left = intervalSec * 1000 - ageMs;
  if (left <= 0) return 'prochain relevé attendu';
  if (left < 60_000) return 'prochain dans < 1 min';
  return `prochain dans ~${Math.round(left / 60_000)} min`;
}

export type Banner = {
  tone: 'default' | 'positive' | 'caution' | 'critical';
  state: CheckState | 'loading';
  text: string;
  sub?: string;
  stale: boolean;
};

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** Le verdict affiché en haut de page : phrases du §6.3, dans l'ordre de priorité du tableau. */
export function bannerFor(i: {
  loading: boolean;
  error: string | null;
  result: ParseResult | null;
  now: number;
}): Banner {
  const { error, result, now } = i;
  if (error) {
    return {
      tone: 'critical',
      state: 'crit',
      text: `Relevé illisible : ${error}. Vérifie ta connexion au Studio et tes droits de lecture sur le contenu.`,
      stale: false,
    };
  }
  if (!result) {
    return { tone: 'default', state: 'loading', text: 'Lecture du relevé…', stale: false };
  }
  if (result.kind === 'missing') {
    return {
      tone: 'caution',
      state: 'warn',
      text: "Aucun relevé reçu : le collecteur du serveur n'a encore rien publié.",
      stale: false,
    };
  }
  if (result.kind === 'invalid') {
    return {
      tone: 'caution',
      state: 'warn',
      text: `Relevé dans un format inconnu (${result.reason}) : le Studio doit être mis à jour.`,
      stale: false,
    };
  }
  const { status } = result;
  const age = now - Date.parse(status.generatedAt);
  const sub = `Relevé ${formatAgoFr(status.generatedAt, now)} · ${formatNextFr(status.intervalSec, age)}`;
  if (isStale(status, now)) {
    const d = new Date(status.generatedAt);
    const date = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
    const hour = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    return {
      tone: 'critical',
      state: 'crit',
      text: `Serveur muet depuis ${formatDurationFr(age)}. Dernier relevé le ${date} à ${hour}. Le serveur, le collecteur ou l'écriture dans Sanity est en panne : les états ci-dessous sont ceux d'avant.`,
      sub,
      stale: true,
    };
  }
  const { counts } = verdict(status.checks);
  if (counts.crit > 0) {
    return { tone: 'critical', state: 'crit', text: `${counts.crit} ${plural(counts.crit, 'incident', 'incidents')}`, sub, stale: false };
  }
  if (counts.warn > 0) {
    return { tone: 'caution', state: 'warn', text: `${counts.warn} ${plural(counts.warn, 'point à surveiller', 'points à surveiller')}`, sub, stale: false };
  }
  if (counts.unknown > 0) {
    return { tone: 'caution', state: 'unknown', text: `${counts.unknown} ${plural(counts.unknown, 'indicateur illisible', 'indicateurs illisibles')}`, sub, stale: false };
  }
  return { tone: 'positive', state: 'ok', text: `Tout fonctionne : ${counts.ok} indicateurs au vert`, sub, stale: false };
}
