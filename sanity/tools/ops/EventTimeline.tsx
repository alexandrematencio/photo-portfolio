import { useState } from 'react';
import { Button, Card, Flex, Heading, Stack, Text } from '@sanity/ui';
import { StateIcon } from './StateIcon';
import type { OpsEvent } from './types';

const SHOWN = 10;

function when(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  const hour = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return `${date} ${hour}`;
}

export function EventTimeline({ events }: { events: OpsEvent[] }) {
  const [all, setAll] = useState(false);
  const rows = all ? events : events.slice(0, SHOWN);
  return (
    <Card border padding={4} radius={2}>
      <Stack gap={4}>
        <Heading size={1}>Derniers événements</Heading>
        {events.length === 0 ? (
          <Text size={1} muted>
            Aucun changement d&apos;état récent.
          </Text>
        ) : (
          <Stack gap={3} as="ul" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {rows.map((e) => (
              <li key={e._key}>
                <Flex gap={3} align="center" wrap="wrap">
                  <Text size={1} muted style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {when(e.at)}
                  </Text>
                  <Text size={1} weight="semibold">
                    {e.target}
                  </Text>
                  <Text size={1}>{e.label}</Text>
                  <Flex gap={1} align="center">
                    <StateIcon state={e.from} />
                    <Text size={1} muted aria-hidden="true">
                      →
                    </Text>
                    <StateIcon state={e.to} />
                  </Flex>
                  <Text size={1} style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {e.value}
                  </Text>
                </Flex>
              </li>
            ))}
          </Stack>
        )}
        {events.length > SHOWN && (
          <Flex>
            <Button
              mode="ghost"
              fontSize={1}
              text={all ? 'Voir moins' : `Voir les ${events.length} derniers`}
              onClick={() => setAll((v) => !v)}
            />
          </Flex>
        )}
      </Stack>
    </Card>
  );
}
