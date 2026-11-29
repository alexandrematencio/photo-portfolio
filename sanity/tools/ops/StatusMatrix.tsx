import { Card, Flex, Heading, Stack, Text } from '@sanity/ui';
import { matrixFor } from './opsModel';
import { SR_ONLY, StateIcon } from './StateIcon';
import { useNarrow } from './useOpsStatus';
import type { OpsCheck, OpsGroup } from './types';

const NUM = { fontVariantNumeric: 'tabular-nums' } as const;

function Target({ target, href }: { target: string; href?: string }) {
  const label = (
    <Text size={1} weight="semibold" style={{ overflowWrap: 'anywhere' }}>
      {target}
    </Text>
  );
  if (!href) return label;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>
      {label}
    </a>
  );
}

function Cell({ check }: { check: OpsCheck | null }) {
  if (!check) {
    return (
      <Text size={1} muted>
        —
      </Text>
    );
  }
  return (
    <Flex gap={2} align="center" title={check.detail} style={{ position: 'relative' }}>
      <StateIcon state={check.state} />
      <Text size={1} style={NUM}>
        {check.value}
      </Text>
      {check.detail && <span style={SR_ONLY}>{check.detail}</span>}
    </Flex>
  );
}

/** Lignes = cibles, colonnes = indicateurs. Sous 600 px : une carte par cible, sans défilement horizontal. */
export function StatusMatrix({ group, checks }: { group: OpsGroup; checks: OpsCheck[] }) {
  const narrow = useNarrow();
  const { columns, rows } = matrixFor(group.key, checks);
  if (rows.length === 0) return null;

  if (narrow) {
    return (
      <Stack gap={3}>
        <Heading size={1}>{group.title}</Heading>
        {rows.map((row) => (
          <Card key={row.target} border padding={3} radius={2}>
            <Stack gap={3}>
              <Target target={row.target} href={row.href} />
              <Stack gap={2} as="ul" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {columns.map((col, i) => (
                  <li key={col}>
                    <Flex justify="space-between" gap={3} align="center">
                      <Text size={1} muted>
                        {col}
                      </Text>
                      <Cell check={row.cells[i]} />
                    </Flex>
                  </li>
                ))}
              </Stack>
            </Stack>
          </Card>
        ))}
      </Stack>
    );
  }

  return (
    <Stack gap={3}>
      <Heading size={1}>{group.title}</Heading>
      <Card border radius={2} style={{ overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <caption style={SR_ONLY}>{group.title}</caption>
          <thead>
            <tr>
              <th scope="col" style={{ textAlign: 'left', padding: 12, width: '28%' }}>
                <Text size={1} muted weight="medium">
                  Site
                </Text>
              </th>
              {columns.map((col) => (
                <th key={col} scope="col" style={{ textAlign: 'left', padding: 12 }}>
                  <Text size={1} muted weight="medium">
                    {col}
                  </Text>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.target} style={{ borderTop: '1px solid var(--card-border-color)' }}>
                <th scope="row" style={{ textAlign: 'left', padding: 12, fontWeight: 'normal' }}>
                  <Target target={row.target} href={row.href} />
                </th>
                {columns.map((col, i) => (
                  <td key={col} style={{ padding: 12, verticalAlign: 'middle' }}>
                    <Cell check={row.cells[i]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </Stack>
  );
}
