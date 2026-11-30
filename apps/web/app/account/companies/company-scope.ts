// The privacy lifecycle of the approved companies read, shared by the Companies list and the company page (client
// components only). What was loaded is never stored on the device: it is cleared when the page is hidden or put away,
// and it expires at the earlier of the read's own expiry and the 60 second window. A page shown again reads again.
import { useEffect, useRef, useState } from 'react';
import { companyPageDeadline } from '../../../lib/ux/company-page';

/** The clock, the read in flight and the cursors of one loaded scope. Methods change it, so a component only calls them. */
export class CompanyScope {
  /** The component is mounted and may still change state. */
  active = false;
  /** Cursors already read, so a repeated cursor cannot loop. */
  readonly cursors = new Set<string>();
  private controller: AbortController | null = null;
  private expiry: ReturnType<typeof setTimeout> | null = null;
  /** The earliest moment any loaded page stops being shown. */
  private deadline: number | null = null;

  open() {
    this.active = true;
  }
  /** Unmounted: nothing in flight and no clock left running. */
  close() {
    this.active = false;
    this.controller?.abort();
    if (this.expiry) clearTimeout(this.expiry);
  }
  /** Starts a read; a read still in flight is aborted. */
  begin(): AbortController {
    this.controller?.abort();
    this.controller = new AbortController();
    return this.controller;
  }
  abort() {
    this.controller?.abort();
  }
  /** A read may still change state: still mounted and not aborted. */
  live(task: AbortController): boolean {
    return this.active && !task.signal.aborted;
  }
  /** Forgets the clock and the cursors (the owner clears its own state beside this). */
  forget() {
    this.deadline = null;
    this.cursors.clear();
    if (this.expiry) clearTimeout(this.expiry);
  }
  /**
   * Starts (or, for a later page, shortens) the clock of a loaded page. When it runs out the read is aborted and
   * `onExpire` clears what was loaded. Throws when the scope is already out of time.
   */
  arm(expiresAt: string | null, later: boolean, onExpire: () => void) {
    const d = companyPageDeadline(expiresAt);
    const deadline = later && this.deadline !== null ? Math.min(this.deadline, d) : d;
    this.deadline = deadline;
    if (deadline <= Date.now()) throw Error('Loaded scope expired');
    if (this.expiry) clearTimeout(this.expiry);
    this.expiry = setTimeout(() => {
      this.controller?.abort();
      onExpire();
    }, deadline - Date.now());
  }
}

export function useCompanyScope(): CompanyScope {
  const [scope] = useState(() => new CompanyScope());
  return scope;
}

/**
 * Reads once the page is mounted, clears and stops when it is hidden (pagehide, or visibilitychange to hidden) and reads
 * again, once, when it is shown after being hidden. `reset` returns the owner to its loading state. Returns whether the details may be drawn.
 */
export function useScopeEvents(
  scope: CompanyScope,
  { load, clear, reset }: { load: () => Promise<void>; clear: () => void; reset: () => void },
): boolean {
  const [visible, setVisible] = useState(true);
  // Set when the page was hidden, so only a return from hiding reads again. The first load's own `pageshow`, and the
  // second of the `pageshow` and `visibilitychange` that follow one return, would otherwise start a second walk and
  // abort the first: twice the requests of a budgeted route.
  const hidden = useRef(false);
  useEffect(() => {
    scope.open();
    void Promise.resolve().then(() => {
      if (scope.active) void load();
    });
    const hide = () => {
      hidden.current = true;
      scope.abort();
      clear();
      setVisible(false);
    };
    const show = () => {
      if (!hidden.current) return;
      hidden.current = false;
      clear();
      setVisible(true);
      reset();
      void load();
    };
    const visibility = () => (document.visibilityState === 'hidden' ? hide() : show());
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      scope.close();
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [scope, clear, load, reset]);
  return visible;
}
