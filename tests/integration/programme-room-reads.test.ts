import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  inRoomWords,
  programmeChanged,
  readFetch,
  retryPauseMs,
  writeFetch,
} from '../../apps/web/app/account/delegations/programme-reads';

// The organising room's shared reads (owner report, 8 Dec 2026): one request for the same private view asked at once, one
// automatic retry of a momentary failure, no retry of a real answer, and nothing in the room that asks for a reload.
const url = '/api/customer-programme-terms?view=state';
const init = { headers: { 'x-corridra-customer-subject': 's' } };
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const answer = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('readFetch', () => {
  it('asks once for the same read asked at once, and every panel gets its own copy of the answer', async () => {
    const fetcher = vi.fn(async () => answer(200, { ok: 1 }));
    vi.stubGlobal('fetch', fetcher);
    const [a, b] = await Promise.all([readFetch(url, init), readFetch(url, init)]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(await a.json()).toEqual({ ok: 1 });
    expect(await b.json()).toEqual({ ok: 1 });
    // Once settled, the next ask is a new read (nothing is cached).
    await readFetch(url, init);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('retries a 500 once after a short pause and returns the second answer', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn().mockResolvedValueOnce(answer(500)).mockResolvedValueOnce(answer(200));
    vi.stubGlobal('fetch', fetcher);
    const pending = readFetch(url, init);
    await vi.advanceTimersByTimeAsync(retryPauseMs + 10);
    expect((await pending).status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('retries a dropped connection once, and says the failure if the second try fails too', async () => {
    vi.useFakeTimers();
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('network'))
      .mockResolvedValueOnce(answer(500));
    vi.stubGlobal('fetch', fetcher);
    const pending = readFetch(url, init);
    await vi.advanceTimersByTimeAsync(retryPauseMs + 10);
    expect((await pending).status).toBe(500);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('never retries a real answer: access changed, conflict or unavailable', async () => {
    for (const status of [401, 403, 409, 503]) {
      const fetcher = vi.fn(async () => answer(status));
      vi.stubGlobal('fetch', fetcher);
      expect((await readFetch(url, init)).status).toBe(status);
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
  });

  it('leaves a command alone: not shared, not retried', async () => {
    const fetcher = vi.fn(async () => answer(500));
    vi.stubGlobal('fetch', fetcher);
    await Promise.all([
      readFetch(url, { ...init, method: 'POST' }),
      readFetch(url, { ...init, method: 'POST' }),
    ]);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('lets one panel leave without cancelling the read another waits on', async () => {
    let finish!: (response: Response) => void;
    const fetcher = vi.fn(() => new Promise<Response>((done) => (finish = done)));
    vi.stubGlobal('fetch', fetcher);
    const leaving = new AbortController();
    const gone = readFetch(url, { ...init, signal: leaving.signal });
    const staying = readFetch(url, init);
    leaving.abort();
    await expect(gone).rejects.toMatchObject({ name: 'AbortError' });
    finish(answer(200, { still: true }));
    expect(await (await staying).json()).toEqual({ still: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe('writeFetch', () => {
  it('tells the room when a command was accepted, and not when it was refused', async () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    const heard = vi.fn();
    target.addEventListener(programmeChanged, heard);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => answer(201)),
    );
    await writeFetch('/api/customer-programme-participants', { method: 'POST' });
    expect(heard).toHaveBeenCalledTimes(1);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => answer(403)),
    );
    await writeFetch('/api/customer-programme-participants', { method: 'POST' });
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe('the words of the room', () => {
  it('never ask for a reload or a refresh', () => {
    for (const text of [
      'Coordination could not be loaded. Reload to check access and try again.',
      'This could not be loaded. Reload to check access and try again.',
      'Participant details could not be checked. Reload to try again.',
      'Participant details could not be confirmed. Reload to check access.',
      'Programme context changed. Refresh this page.',
      'Change could not be confirmed. Refresh before trying again.',
      'This changed since you opened it. Reload to see the latest, then try again.',
    ])
      expect(inRoomWords(text)).not.toMatch(/\b(Reload|Refresh)\b/);
    expect(inRoomWords('Finances could not be loaded. Reload to check access and try again.')).toBe(
      'Finances could not be loaded. Try Again.',
    );
  });

  it('are used where the room draws a failure, and the earlier room keeps its own sentences', () => {
    const read = (file: string) => readFileSync(`apps/web/app/account/delegations/${file}`, 'utf8');
    for (const file of [
      'programme-coordination.tsx',
      'programme-economics.tsx',
      'programme-terms.tsx',
      'programme-reminders.tsx',
    ]) {
      const source = read(file);
      expect(source, file).toContain('changed ? inRoomWords(message) : message');
      // A view that ran out of time is read again by the room, never explained as a reload.
      expect(source, file).toContain('if (changed && message === viewExpired) return changed();');
    }
    expect(read('programme-projections.tsx')).toContain(
      'Programme data is loading or has expired. Refresh to read it again.',
    );
  });
});

describe('the room reads through the shared layer', () => {
  const read = (file: string) => readFileSync(`apps/web/app/account/delegations/${file}`, 'utf8');
  it('uses readFetch for its private views and writeFetch for its commands', () => {
    expect(read('programme-coordination.tsx')).toContain(
      "readFetch('/api/customer-programme-coordination?view=report&'",
    );
    expect(read('programme-economics.tsx')).toContain(
      "readFetch('/api/customer-programme-economics?view=summary&'",
    );
    expect(read('terms-client.ts')).toContain("readFetch('/api/customer-programme-terms?'");
    expect(read('participant-client.ts')).toContain(
      "readFetch('/api/customer-programme-participants?'",
    );
    for (const file of [
      'participant-client.ts',
      'programme-coordination.tsx',
      'programme-economics.tsx',
      'programme-page-client.ts',
      'terms-client.ts',
      'programme-lifecycle.tsx',
    ])
      expect(read(file), file).toContain('writeFetch(');
  });
  it('refreshes the counts, the line and the Next Step when a command was accepted or the tab regains focus', () => {
    const room = read('programme-room.tsx');
    expect(room).toContain('window.addEventListener(programmeChanged, soon);');
    expect(room).toContain("window.addEventListener('focus', soon);");
    expect(room).toContain('changed: refresh,');
  });
});
