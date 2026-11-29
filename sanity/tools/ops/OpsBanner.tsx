import { Card, Flex, Spinner, Stack, Text } from '@sanity/ui';
import type { Banner } from './opsModel';
import { StateIcon } from './StateIcon';

export function OpsBanner({ banner }: { banner: Banner }) {
  return (
    <Card padding={4} radius={2} tone={banner.tone} role="status" aria-live="polite">
      <Stack gap={3}>
        <Flex gap={3} align="flex-start">
          {banner.state === 'loading' ? <Spinner muted /> : <StateIcon state={banner.state} />}
          <Text size={2} weight="semibold">
            {banner.text}
          </Text>
        </Flex>
        {banner.sub && (
          <Text size={1} muted>
            {banner.sub}
          </Text>
        )}
      </Stack>
    </Card>
  );
}
