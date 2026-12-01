'use client';
import { useId, useRef, useState, type FormEvent } from 'react';
import { useOperatorFlags } from '../app/operator/operator-flags';
import { revealInSubTabs } from './ux/sub-tabs';
export function OperatorWorkbench({
  label,
  sections,
}: {
  label: string;
  /** `targetId` names a block outside this section's own root (Money's closed billing fold): the chip opens it and lands on its summary. */
  sections: { label: string; heading: string; targetId?: string }[];
}) {
  const nav = useRef<HTMLElement>(null);
  const [notice, setNotice] = useState('');
  // On a phone the jump links start folded behind one button (staff page length, L21); from 40rem up they are
  // always shown and the button is not.
  const [shown, setShown] = useState(false);
  const listId = useId();
  // Team desk v4.1: a page opens at the top with its segments under the title, and the jump links are gone.
  const { teamDeskV41: deskV41 } = useOperatorFlags();
  function openById(id: string) {
    const block = document.getElementById(id);
    if (!block) {
      setNotice('That section is not available in your current view.');
      return;
    }
    if (block instanceof HTMLDetailsElement) block.open = true;
    for (let parent = block.parentElement; parent; parent = parent.parentElement)
      if (parent instanceof HTMLDetailsElement) parent.open = true;
    const target = block.querySelector<HTMLElement>(':scope > summary') ?? block;
    if (!target.matches('summary,a,button,input,select,textarea,[tabindex]')) target.tabIndex = -1;
    target.scrollIntoView({ block: 'start', behavior: 'instant' });
    target.focus({ preventScroll: true });
    setNotice('');
  }
  function open(heading: string) {
    const root = nav.current?.closest('[data-operator-workbench]');
    const target = Array.from(root?.querySelectorAll<HTMLElement>('h2,h3,h4,summary') ?? []).find(
      (node) => node.textContent?.trim().toLowerCase().startsWith(heading.toLowerCase()),
    );
    if (!target) {
      setNotice(
        'Load the relevant record or open its existing review control first. Only sections available in your current view can be opened.',
      );
      return;
    }
    // A heading inside a hidden tab: open its tab first so the jump lands on something shown.
    revealInSubTabs(target);
    for (
      let parent = target.parentElement;
      parent && parent !== root;
      parent = parent.parentElement
    )
      if (parent instanceof HTMLDetailsElement) parent.open = true;
    if (target instanceof HTMLElement) {
      if (!target.matches('summary,a,button,input,select,textarea,[tabindex]'))
        target.tabIndex = -1;
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
      target.focus({ preventScroll: true });
    }
    setNotice('');
  }
  // Team desk v4.1: the segment tabs replace the heading jump links; only a link to a block outside the page's own
  // root (Money's billing fold) is kept, as one plain row with no toggle.
  if (deskV41) {
    const links = sections.filter((s) => s.targetId);
    if (!links.length) return null;
    return (
      <nav
        ref={nav}
        className="ux-operator-workbench ux-operator-workbench-links"
        aria-label={label}
      >
        <div data-shown="true">
          {links.map((s) => (
            <button
              className="text-link"
              type="button"
              key={s.label}
              onClick={() => openById(s.targetId!)}
            >
              {s.label}
            </button>
          ))}
        </div>
        {notice && <p aria-live="polite">{notice}</p>}
      </nav>
    );
  }
  return (
    <nav ref={nav} className="ux-operator-workbench" aria-label={label}>
      <p className="label">JUMP TO</p>
      <button
        className="ux-workbench-toggle"
        type="button"
        aria-expanded={shown}
        aria-controls={listId}
        onClick={() => setShown((value) => !value)}
      >
        {shown ? 'Hide Jump Links' : `Show Jump Links (${sections.length})`}
      </button>
      <div id={listId} data-shown={shown ? 'true' : 'false'}>
        {sections.map((s) => (
          <button
            className="text-link"
            type="button"
            key={s.label}
            onClick={() => (s.targetId ? openById(s.targetId) : open(s.heading))}
          >
            {s.label}
          </button>
        ))}
      </div>
      {notice && <p aria-live="polite">{notice}</p>}
    </nav>
  );
}
export function useFormChangeGuard<T extends HTMLElement = HTMLElement>() {
  const ref = useRef<T>(null);
  function onChangeCapture(event: FormEvent<T>) {
    const form = (event.target as Element).closest('form');
    if (form && ref.current?.contains(form)) form.dataset.uxDirty = 'true';
  }
  function onResetCapture(event: FormEvent<T>) {
    const form = event.target as HTMLFormElement;
    delete form.dataset.uxDirty;
  }
  function confirmChange() {
    return (
      !ref.current?.querySelector('form[data-ux-dirty="true"]') ||
      window.confirm(
        'Changing this view may remove unsaved form entries. Cancel to keep working, or continue to change the visible records.',
      )
    );
  }
  return { ref, onChangeCapture, onResetCapture, confirmChange };
}
export function formAcknowledged(form: HTMLFormElement) {
  delete form.dataset.uxDirty;
}
