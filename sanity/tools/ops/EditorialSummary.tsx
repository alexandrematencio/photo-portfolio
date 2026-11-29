import { useEffect, useState } from 'react';
import { Card, Grid, Heading, Stack, Text } from '@sanity/ui';
import { useClient, useWorkspace } from 'sanity';
import { useRouter } from 'sanity/router';
import { useConceptMapCheck } from '@/sanity/components/ConceptMapStatus';

// Mêmes filtres que DASHBOARD_QUERY de Catalogue.tsx, en count() : les nombres doivent concorder.
const COUNTS_QUERY = /* groq */ `{
  "drafts": count(*[_id in path('drafts.**') && _type != "opsStatus"]),
  "withoutStyles": count(*[_type == "photo" && (!defined(styles) || count(styles) == 0)]),
  "withoutGear": count(*[_type == "photo" && (!defined(camera) || !defined(lens))]),
  "withoutCaption": count(*[_type == "photo" && !defined(caption)]),
  "withoutSeries": count(*[_type == "photo" && (!defined(series) || count(series) == 0)]),
  "emptySeries": count(*[_type == "series" && count(*[_type == "photo" && references(^._id)]) == 0])
}`;

type Counts = {
  drafts: number;
  withoutStyles: number;
  withoutGear: number;
  withoutCaption: number;
  withoutSeries: number;
  emptySeries: number;
};

function Tile({ label, count, href, onGo }: { label: string; count: number | null; href: string; onGo: () => void }) {
  return (
    <Card
      as="a"
      href={href}
      tone={count ? 'caution' : 'default'}
      border
      padding={3}
      radius={2}
      style={{ minHeight: 44, display: 'block', textDecoration: 'none' }}
      onClick={(e: React.MouseEvent) => {
        // Clic simple : navigation interne sans recharger. Clic milieu / ⌘ / Ctrl : lien normal.
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        onGo();
      }}
    >
      <Stack gap={2}>
        <Text size={1} muted>
          {label}
        </Text>
        <Heading size={2} style={{ fontVariantNumeric: 'tabular-nums' }}>
          {count === null ? '—' : count}
        </Heading>
      </Stack>
    </Card>
  );
}

export function EditorialSummary() {
  const client = useClient({ apiVersion: '2026-01-01' });
  const { basePath } = useWorkspace();
  const router = useRouter();
  const [counts, setCounts] = useState<Counts | null>(null);
  const { issues, translationGaps, result } = useConceptMapCheck();

  useEffect(() => {
    let live = true;
    client
      .fetch<Counts>(COUNTS_QUERY)
      .then((c) => live && setCounts(c))
      .catch(() => live && setCounts(null));
    return () => {
      live = false;
    };
  }, [client]);

  const quality = counts
    ? counts.withoutStyles + counts.withoutGear + counts.withoutCaption + counts.withoutSeries + counts.emptySeries
    : null;
  const drift = result ? issues.length + translationGaps.length : null;
  const path = `${basePath}/catalogue`;
  const go = () => router.navigateUrl({ path });

  return (
    <Card border padding={4} radius={2}>
      <Stack gap={4}>
        <Heading size={1}>Suivi éditorial</Heading>
        <Grid gridTemplateColumns={[1, 3]} gap={3}>
          <Tile label="Brouillons en attente" count={counts?.drafts ?? null} href={path} onGo={go} />
          <Tile label="Alertes qualité" count={quality} href={path} onGo={go} />
          <Tile label="Concept Map : dérive" count={drift} href={path} onGo={go} />
        </Grid>
      </Stack>
    </Card>
  );
}
