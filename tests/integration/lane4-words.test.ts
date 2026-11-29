import { describe, expect, it } from 'vitest';
import { wsLane4En } from '../../apps/web/lib/i18n/ws/ws-lane4';
import { en } from '../../apps/web/lib/i18n/messages';

// Option D Lane 4: the English word file is registered, uses its own key prefix and has no em dash.
describe('Lane 4 words', () => {
  it('every key is in the English catalogue with the same words', () => {
    const catalogue = en as Record<string, string>;
    for (const [key, words] of Object.entries(wsLane4En)) expect(catalogue[key]).toBe(words);
  });
  it('keys start with wsl4. and no word has an em dash', () => {
    for (const [key, words] of Object.entries(wsLane4En)) {
      expect(key.startsWith('wsl4.')).toBe(true);
      expect(words).not.toContain('—');
    }
  });
});
