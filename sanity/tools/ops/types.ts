// Contrat du relevé d'état. Même forme que ce que publie le collecteur du serveur.
// Le document est écrit en entier à chaque relevé ; ici on ne fait que le lire.
export type CheckState = 'ok' | 'warn' | 'crit' | 'unknown';

export type OpsGroup = {
  _key: string; // = key
  key: string; // [a-z0-9-]+, ex. « sites »
  title: string; // ex. « Sites »
  layout: 'matrix' | 'list'; // matrix : lignes = target, colonnes = label
};

export type OpsCheck = {
  _key: string; // stable entre deux passages, [a-z0-9-]+
  group: string; // OpsGroup.key
  target: string; // la ligne
  label: string; // la colonne ou le nom de l'indicateur
  state: CheckState;
  value: string; // ≤ 60 caractères, ce qui s'affiche dans la cellule
  detail?: string; // ≤ 400 caractères, explication + piste de réparation
  since: string; // ISO 8601 UTC : dernier changement d'état
  href?: string; // https:// uniquement, sinon absent
};

export type OpsEvent = {
  _key: string;
  at: string; // ISO 8601 UTC
  checkKey: string;
  target: string;
  label: string;
  from: CheckState;
  to: CheckState;
  value: string;
};

export type OpsStatus = {
  _id: 'drafts.ops-status';
  _type: 'opsStatus';
  schemaVersion: 1;
  generatedAt: string; // ISO 8601 UTC, fin du relevé
  intervalSec: number; // 300
  groups: OpsGroup[]; // dans l'ordre d'affichage
  checks: OpsCheck[]; // dans l'ordre d'affichage à l'intérieur de chaque groupe
  events: OpsEvent[]; // 30 derniers changements d'état, le plus récent d'abord
  collector: { durationMs: number; errors: number };
};

export type ParseResult =
  | { kind: 'ok'; status: OpsStatus }
  | { kind: 'missing' }
  | { kind: 'invalid'; reason: string };
