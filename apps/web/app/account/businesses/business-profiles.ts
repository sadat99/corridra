'use client';
import { useEffect, useState } from 'react';
import {
  businessProfileLine,
  businessProfileReadLimit,
  type BusinessProfileLine,
} from '../../../lib/ux/business-profile';

/**
 * The profile line of each listed business (customer account v18 My Businesses), read with the same request the
 * company profile page makes, for the first few businesses only. A read that fails leaves that business with no line:
 * the list never depends on it. Nothing is read while `enabled` is false.
 */
export function useBusinessProfiles(
  enabled: boolean,
  subject: string,
  issuer: string,
  ids: readonly string[],
) {
  const [lines, setLines] = useState<Record<string, BusinessProfileLine>>({});
  const key = ids.slice(0, businessProfileReadLimit).join(',');
  useEffect(() => {
    if (!enabled || !key) return;
    const controller = new AbortController();
    void Promise.all(
      key.split(',').map(async (id): Promise<[string, BusinessProfileLine | null]> => {
        try {
          const response = await fetch(
            '/api/customer-organisation-profiles?' + new URLSearchParams({ workspaceId: id }),
            {
              credentials: 'same-origin',
              cache: 'no-store',
              signal: controller.signal,
              headers: {
                'x-corridra-customer-subject': subject,
                'x-corridra-customer-issuer': issuer,
              },
            },
          );
          return [id, response.ok ? businessProfileLine(await response.json(), id) : null];
        } catch {
          return [id, null];
        }
      }),
    ).then((entries) => {
      if (controller.signal.aborted) return;
      const next: Record<string, BusinessProfileLine> = {};
      for (const [id, line] of entries) if (line) next[id] = line;
      setLines(next);
    });
    return () => controller.abort();
  }, [enabled, subject, issuer, key]);
  return enabled ? lines : {};
}
