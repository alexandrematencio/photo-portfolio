import { Card, Flex, Heading, Stack, Text } from '@sanity/ui';
import { StateIcon } from './StateIcon';
import type { OpsCheck, OpsGroup } from './types';

export function CheckList({ group, checks }: { group: OpsGroup; checks: OpsCheck[] }) {
  const own = checks.filter((c) => c.group === group.key);
  if (own.length === 0) return null;
  return (
    <Card border padding={4} radius={2}>
      <Stack gap={4}>
        <Heading size={1}>{group.title}</Heading>
        <Stack gap={3} as="ul" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {own.map((c) => (
            <li key={c._key} title={c.detail}>
              <Flex gap={3} align="center">
                <StateIcon state={c.state} />
                <Flex gap={2} flex={1} wrap="wrap" style={{ minWidth: 0 }}>
                  {c.target !== 'Serveur' && (
                    <Text size={1} muted>
                      {c.target}
                    </Text>
                  )}
                  <Text size={1}>{c.label}</Text>
                </Flex>
                <Text size={1} style={{ fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
                  {c.value}
                </Text>
              </Flex>
            </li>
          ))}
        </Stack>
      </Stack>
    </Card>
  );
}
