import { Card, Flex, Heading, Stack, Text } from '@sanity/ui';
import { formatAgoFr, incidents } from './opsModel';
import { StateIcon, STATE_TONE } from './StateIcon';
import type { OpsCheck } from './types';

/** Tout ce qui n'est pas « ok », le pire d'abord. Rien à afficher si tout va bien. */
export function IncidentList({ checks, now }: { checks: OpsCheck[]; now: number }) {
  const rows = incidents(checks);
  if (rows.length === 0) return null;
  return (
    <Stack gap={3}>
      <Heading size={1}>À regarder maintenant</Heading>
      {rows.map((c) => (
        <Card key={c._key} padding={3} radius={2} tone={STATE_TONE[c.state]}>
          <Stack gap={2}>
            <Flex gap={3} align="flex-start" wrap="wrap">
              <StateIcon state={c.state} />
              <Flex gap={2} wrap="wrap" flex={1} style={{ minWidth: 0 }}>
                <Text size={1} weight="semibold">
                  {c.target}
                </Text>
                <Text size={1}>{c.label}</Text>
                <Text size={1}>{c.value}</Text>
              </Flex>
              <Text size={1} muted>
                depuis {formatAgoFr(c.since, now).replace(/^il y a /, '')}
              </Text>
            </Flex>
            {c.detail && (
              <Text size={1} muted style={{ overflowWrap: 'anywhere' }}>
                {c.detail}
              </Text>
            )}
          </Stack>
        </Card>
      ))}
    </Stack>
  );
}
