'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { formatDateTime } from '../../../../lib/ux/format';
import { v18RoomWords } from '../../../../lib/ux/account-v18-words';
import {
  messageFileAccept,
  messageFileProblem,
  messageFileSize,
  messageFilesMax,
} from '../../../../lib/ux/message-files';

const messageEndpoint = '/api/customer-request-messages';
const fileEndpoint = '/api/customer-request-message-files';
const words = v18RoomWords.messages;

type Scope = { subject: string; issuer: string };
const customerHeaders = (scope: Scope) => ({
  'x-corridra-customer-subject': scope.subject,
  'x-corridra-customer-issuer': scope.issuer,
});

type MessageFile = { id: string; name: string; bytes: number };
export type ThreadEntry = {
  id: string;
  kind: 'message' | 'question' | 'reply';
  author: 'You' | 'Corridra team';
  body: string;
  at: string;
  files: MessageFile[];
};

/** Whether messaging is open and whether the team reads a withdrawal reason (ADR-098). Anything unclear is closed. */
export type MessageState = { loaded: boolean; open: boolean; reasonShared: boolean };

/**
 * The module's state, asked once for the Room. Until it answers, and whenever it fails or the module is not installed, it
 * is closed: no composer, no question card and no sentence about the team reading a reason are drawn.
 */
export function useMessageState(scope: Scope): MessageState {
  const [state, setState] = useState<MessageState>({
    loaded: false,
    open: false,
    reasonShared: false,
  });
  const { subject, issuer } = scope;
  useEffect(() => {
    const pending = new AbortController();
    void (async () => {
      try {
        const response = await fetch(messageEndpoint, {
          cache: 'no-store',
          signal: pending.signal,
          headers: customerHeaders({ subject, issuer }),
        });
        const value = response.ok
          ? ((await response.json()) as { open?: unknown; reasonShared?: unknown })
          : null;
        if (pending.signal.aborted) return;
        setState({
          loaded: true,
          open: value?.open === true,
          reasonShared: value?.reasonShared === true,
        });
      } catch {
        if (!pending.signal.aborted) setState({ loaded: true, open: false, reasonShared: false });
      }
    })();
    return () => pending.abort();
  }, [subject, issuer]);
  return state;
}

function isEntry(value: unknown): value is ThreadEntry {
  const entry = value as Partial<ThreadEntry> | null;
  return (
    !!entry &&
    typeof entry.id === 'string' &&
    typeof entry.body === 'string' &&
    typeof entry.at === 'string' &&
    (entry.author === 'You' || entry.author === 'Corridra team') &&
    Array.isArray(entry.files)
  );
}

type Loaded =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; items: ThreadEntry[] };

/** One bubble: who and when, the words as written, and the files with a download link (no scan claim). */
function Bubble({ entry, requestId }: { entry: ThreadEntry; requestId: string }) {
  const mine = entry.author === 'You';
  return (
    <li className="room18-bubble" data-from={mine ? 'you' : 'team'}>
      <p dir="auto">{entry.body}</p>
      {entry.files.length > 0 ? (
        <ul className="room18-files">
          {entry.files.map((file) => (
            <li key={file.id}>
              <a
                href={`${fileEndpoint}/${encodeURIComponent(file.id)}?request=${encodeURIComponent(requestId)}`}
                aria-label={words.download(file.name)}
                download
              >
                <span dir="auto">{file.name}</span> <small>{messageFileSize(file.bytes)}</small>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      <small>
        {mine ? words.you : words.team}
        {entry.kind === 'question' ? ` · ${words.question}` : ''} ·{' '}
        <time dateTime={entry.at}>{formatDateTime(entry.at)}</time>
      </small>
    </li>
  );
}

type Sent = { text: string; alert: boolean } | null;

/**
 * Messages with the Corridra team (ADR-098): the one thread, a composer with up to five files, and a free question. The
 * composer and the question card are drawn only while the module says it is open; otherwise one plain line says it is not
 * available yet and the team's earlier replies are still shown. Every message and every file is its own command with its own
 * id, so a retry after a lost answer cannot send it twice.
 */
export function RoomMessages({
  requestId,
  scope,
  state,
  earlierReplies,
}: {
  requestId: string;
  scope: Scope;
  state: MessageState;
  /** The team's replies the request read already has: shown while the thread itself cannot be. */
  earlierReplies: { body: string; createdAt: string }[];
}) {
  const [thread, setThread] = useState<Loaded>({ status: 'loading' });
  const { subject, issuer } = scope;
  useEffect(() => {
    if (!state.loaded || !state.open) return;
    const pending = new AbortController();
    void (async () => {
      try {
        const response = await fetch(
          `${messageEndpoint}?request=${encodeURIComponent(requestId)}`,
          {
            cache: 'no-store',
            signal: pending.signal,
            headers: customerHeaders({ subject, issuer }),
          },
        );
        const value = response.ok ? ((await response.json()) as { items?: unknown }) : null;
        if (pending.signal.aborted) return;
        setThread(
          value && Array.isArray(value.items) && value.items.every(isEntry)
            ? { status: 'ready', items: value.items }
            : { status: 'failed' },
        );
      } catch {
        if (!pending.signal.aborted) setThread({ status: 'failed' });
      }
    })();
    return () => pending.abort();
  }, [requestId, subject, issuer, state.loaded, state.open]);

  if (!state.loaded)
    return (
      <section className="room18-card" aria-busy="true" aria-label={words.heading}>
        <h3 lang="en">{words.heading}</h3>
        <p className="room-note" role="status" lang="en">
          …
        </p>
      </section>
    );

  const items =
    thread.status === 'ready'
      ? thread.items
      : earlierReplies.map(
          (reply, index): ThreadEntry => ({
            id: `reply-${index}`,
            kind: 'reply',
            author: 'Corridra team',
            body: reply.body,
            at: reply.createdAt,
            files: [],
          }),
        );
  const ordered = [...items].sort((a, b) => a.at.localeCompare(b.at));
  const append = (entry: ThreadEntry) =>
    setThread((now) => ({
      status: 'ready',
      items: [...(now.status === 'ready' ? now.items : items), entry],
    }));

  return (
    <div className="room18-stack" lang="en">
      <section className="room18-card" aria-labelledby="room18-messages">
        <h3 id="room18-messages">{words.heading}</h3>
        {state.open && thread.status === 'failed' ? (
          <p role="alert" className="room-note">
            {words.loadError}
          </p>
        ) : null}
        {ordered.length === 0 ? (
          <p className="room-note">{state.open ? words.empty : words.notAvailable}</p>
        ) : (
          <ol className="room18-thread" aria-label={words.heading}>
            {ordered.map((entry) => (
              <Bubble key={entry.id} entry={entry} requestId={requestId} />
            ))}
          </ol>
        )}
        {state.open ? (
          <>
            <Composer requestId={requestId} scope={scope} onSent={append} />
            <p className="room-note">{words.teamLine}</p>
          </>
        ) : ordered.length > 0 ? (
          <p className="room-note">{words.notAvailable}</p>
        ) : null}
      </section>
      {state.open ? <QuestionCard requestId={requestId} scope={scope} onSent={append} /> : null}
    </div>
  );
}

type Chosen = { key: string; file: File; commandId: string; uploaded: MessageFile | null };

/** The message box: words, files, and Send with the reason it is greyed written beside it. */
function Composer({
  requestId,
  scope,
  onSent,
}: {
  requestId: string;
  scope: Scope;
  onSent: (entry: ThreadEntry) => void;
}) {
  const field = useId();
  const reasonId = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [body, setBody] = useState('');
  const [chosen, setChosen] = useState<Chosen[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Sent>(null);
  const messageCommand = useRef<string | null>(null);
  const empty = body.trim().length === 0;

  // The band's Ask a Question lands here with #compose: put the cursor in the box.
  useEffect(() => {
    if (window.location.hash === '#compose') box.current?.focus();
  }, []);

  function choose(list: FileList | null) {
    const next = [...(list ?? [])];
    if (picker.current) picker.current.value = '';
    const found: string[] = [];
    const accepted = [...chosen];
    for (const file of next) {
      const problem = messageFileProblem(file);
      if (problem) found.push(problem);
      else if (accepted.length >= messageFilesMax) {
        if (!found.includes(words.tooMany)) found.push(words.tooMany);
      } else
        accepted.push({
          key: crypto.randomUUID(),
          file,
          commandId: crypto.randomUUID(),
          uploaded: null,
        });
    }
    setChosen(accepted);
    setProblems(found);
    messageCommand.current = null;
  }

  async function upload(item: Chosen): Promise<MessageFile | null> {
    if (item.uploaded) return item.uploaded;
    const response = await fetch(`${fileEndpoint}?request=${encodeURIComponent(requestId)}`, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        ...customerHeaders(scope),
        'Content-Type': 'application/octet-stream',
        'x-command-id': item.commandId,
        'x-file-name': encodeURIComponent(item.file.name),
      },
      body: item.file,
    });
    const value = response.ok ? ((await response.json()) as { file?: MessageFile }) : null;
    if (!value?.file) return null;
    item.uploaded = value.file;
    return value.file;
  }

  async function send() {
    if (busy || empty) return;
    setBusy(true);
    setResult(null);
    try {
      const files: MessageFile[] = [];
      for (const item of chosen) {
        const stored = await upload(item);
        if (!stored) {
          setResult({ text: words.uploadError(item.file.name), alert: true });
          return;
        }
        files.push(stored);
      }
      messageCommand.current ??= crypto.randomUUID();
      const response = await fetch(messageEndpoint, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { ...customerHeaders(scope), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'message',
          requestId,
          commandId: messageCommand.current,
          body: body.trim(),
          fileIds: files.map((file) => file.id),
        }),
      });
      const value = response.ok ? ((await response.json()) as { message?: unknown }) : null;
      if (!value || !isEntry(value.message)) {
        setResult({ text: words.sendError, alert: true });
        return;
      }
      onSent(value.message);
      messageCommand.current = null;
      setBody('');
      setChosen([]);
      setProblems([]);
      setResult({ text: words.sent, alert: false });
    } catch {
      setResult({ text: words.sendError, alert: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="room18-composer"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <label htmlFor={field}>{words.composer}</label>
      <textarea
        id={field}
        ref={box}
        rows={3}
        maxLength={4000}
        value={body}
        aria-describedby={empty ? reasonId : undefined}
        onChange={(event) => {
          setBody(event.target.value);
          messageCommand.current = null;
        }}
      />
      {chosen.length > 0 ? (
        <ul className="room18-chosen" aria-label={words.attach}>
          {chosen.map((item) => (
            <li key={item.key}>
              <span dir="auto">{item.file.name}</span>{' '}
              <small>{messageFileSize(item.file.size)}</small>
              <button
                type="button"
                className="text-link"
                aria-label={words.remove(item.file.name)}
                disabled={busy}
                onClick={() => {
                  setChosen((now) => now.filter((one) => one.key !== item.key));
                  messageCommand.current = null;
                }}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {problems.length > 0 ? (
        <ul role="alert" className="room18-problems">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : null}
      <div className="room18-composer-actions">
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          accept={messageFileAccept}
          onChange={(event) => choose(event.target.files)}
        />
        <button
          type="button"
          className="button button-secondary"
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          {words.attach}
        </button>
        <button type="submit" className="button" aria-disabled={busy || empty}>
          {busy ? words.busy : words.send}
        </button>
      </div>
      <p className="room-note">{words.fileRule}</p>
      {empty ? (
        <p className="room-note" id={reasonId}>
          {words.sendReason}
        </p>
      ) : null}
      {result ? (
        <p role={result.alert ? 'alert' : 'status'} className="room-note">
          {result.text}
        </p>
      ) : null}
    </form>
  );
}

/** A free question: words only, answered in the thread above. */
function QuestionCard({
  requestId,
  scope,
  onSent,
}: {
  requestId: string;
  scope: Scope;
  onSent: (entry: ThreadEntry) => void;
}) {
  const field = useId();
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Sent>(null);
  const command = useRef<string | null>(null);
  const empty = body.trim().length === 0;
  const copy = words.ask;

  async function ask() {
    if (busy || empty) return;
    setBusy(true);
    setResult(null);
    command.current ??= crypto.randomUUID();
    try {
      const response = await fetch(messageEndpoint, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { ...customerHeaders(scope), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'question',
          requestId,
          commandId: command.current,
          body: body.trim(),
        }),
      });
      const value = response.ok ? ((await response.json()) as { message?: unknown }) : null;
      if (!value || !isEntry(value.message)) {
        setResult({ text: words.sendError, alert: true });
        return;
      }
      onSent(value.message);
      command.current = null;
      setBody('');
      setResult({ text: copy.sent, alert: false });
    } catch {
      setResult({ text: words.sendError, alert: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="room18-card" aria-labelledby="room18-ask">
      <h3 id="room18-ask">{copy.heading}</h3>
      <p className="room-note">{copy.body}</p>
      <form
        className="room18-composer"
        onSubmit={(event) => {
          event.preventDefault();
          void ask();
        }}
      >
        <label htmlFor={field}>{copy.label}</label>
        <textarea
          id={field}
          rows={3}
          maxLength={4000}
          value={body}
          onChange={(event) => {
            setBody(event.target.value);
            command.current = null;
          }}
        />
        <div className="room18-composer-actions">
          <button type="submit" className="button" aria-disabled={busy || empty}>
            {busy ? words.busy : copy.action}
          </button>
        </div>
        {empty ? <p className="room-note">{copy.reason}</p> : null}
        {result ? (
          <p role={result.alert ? 'alert' : 'status'} className="room-note">
            {result.text}
          </p>
        ) : null}
      </form>
    </section>
  );
}
