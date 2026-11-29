import { describe, expect, it } from 'vitest';
import { wsLane4En } from '../../apps/web/lib/i18n/ws/ws-lane4';

// Option D Lane 4: the English word file uses its own key prefix and has no em dash. The file is not in the
// message catalogue yet: registering its keys would raise every language's "still shown in English" number
// (language-base.test.ts), which is the Guardian's call, so the staff pages import it directly with lang="en".
describe('Lane 4 words', () => {
  it('keys start with wsl4. and no word has an em dash', () => {
    for (const [key, words] of Object.entries(wsLane4En)) {
      expect(key.startsWith('wsl4.')).toBe(true);
      expect(words).not.toContain('—');
    }
  });
});
