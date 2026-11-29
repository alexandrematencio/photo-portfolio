import { Card, Text } from '@sanity/ui';
import { CheckmarkCircleIcon } from '@sanity/icons/CheckmarkCircle';
import { ErrorOutlineIcon } from '@sanity/icons/ErrorOutline';
import { HelpCircleIcon } from '@sanity/icons/HelpCircle';
import { WarningOutlineIcon } from '@sanity/icons/WarningOutline';
import { STATE_TEXT } from './opsModel';
import type { CheckState } from './types';

const ICONS = {
  ok: CheckmarkCircleIcon,
  warn: WarningOutlineIcon,
  crit: ErrorOutlineIcon,
  unknown: HelpCircleIcon,
} as const;

export const STATE_TONE = {
  ok: 'positive',
  warn: 'caution',
  crit: 'critical',
  unknown: 'default',
} as const;

export const SR_ONLY = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
} as const;

/** La couleur ne porte jamais le sens seule : l'état est aussi dit en texte, pour les lecteurs d'écran. */
export function StateIcon({ state }: { state: CheckState }) {
  const Icon = ICONS[state];
  return (
    <Card
      as="span"
      tone={STATE_TONE[state]}
      style={{ background: 'transparent', display: 'inline-flex', position: 'relative', flex: 'none' }}
    >
      <Text as="span" size={2}>
        <Icon aria-hidden="true" />
      </Text>
      <span style={SR_ONLY}>{STATE_TEXT[state]}</span>
    </Card>
  );
}
