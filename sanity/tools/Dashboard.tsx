'use client';

import { Box, Button, Flex, Grid, Heading, Stack } from '@sanity/ui';
import { CheckList } from './ops/CheckList';
import { EditorialSummary } from './ops/EditorialSummary';
import { EventTimeline } from './ops/EventTimeline';
import { IncidentList } from './ops/IncidentList';
import { OpsBanner } from './ops/OpsBanner';
import { StatusMatrix } from './ops/StatusMatrix';
import { bannerFor } from './ops/opsModel';
import { useNow, useOpsStatus } from './ops/useOpsStatus';

export function Dashboard() {
  const { result, error, loading, refresh } = useOpsStatus();
  const now = useNow();
  const banner = bannerFor({ loading, error, result, now });
  const status = result?.kind === 'ok' ? result.status : null;
  const lists = status?.groups.filter((g) => g.layout === 'list') ?? [];

  return (
    <Box padding={4} style={{ maxWidth: 1100, margin: '0 auto' }}>
      <Stack gap={5}>
        <Flex align="center" justify="space-between">
          <Heading size={3}>Tableau de bord</Heading>
          <Button mode="ghost" text="Rafraîchir" onClick={refresh} disabled={loading} aria-busy={loading} />
        </Flex>

        <OpsBanner banner={banner} />

        {status && (
          // Périmé : on garde l'affichage, mais on le grise. Du vert ancien ne doit pas passer pour frais.
          <Stack gap={5} style={banner.stale ? { opacity: 0.55 } : undefined}>
            <IncidentList checks={status.checks} now={now} />
            {status.groups
              .filter((g) => g.layout === 'matrix')
              .map((g) => (
                <StatusMatrix key={g.key} group={g} checks={status.checks} />
              ))}
            {lists.length > 0 && (
              <Grid gridTemplateColumns={[1, 1, 2]} gap={4}>
                {lists.map((g) => (
                  <CheckList key={g.key} group={g} checks={status.checks} />
                ))}
              </Grid>
            )}
            <EventTimeline events={status.events} />
          </Stack>
        )}

        <EditorialSummary />
      </Stack>
    </Box>
  );
}
