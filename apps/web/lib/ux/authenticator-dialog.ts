// Whether the Authenticator pop-up is open over the page in view (ADR-099). The account menu asks for it; the workspace,
// which holds the one AuthenticatorCheck, shows it and says it is there (`host`). Presentation only: the check, the code
// call and the five-minute window are unchanged (ADR-020). A page that does not mount the workspace (a mission room, the
// owner page) has no pop-up, so its menu row is a link to /operator/authenticator instead.

let open = false;
let hosted = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (open === next) return;
  open = next;
  listeners.forEach((listener) => listener());
}

/** The workspace is on the page and draws the pop-up. Returns the call that says it left. */
export function hostAuthenticatorDialog() {
  hosted = true;
  listeners.forEach((listener) => listener());
  return () => {
    hosted = false;
    open = false;
    listeners.forEach((listener) => listener());
  };
}

export const openAuthenticatorDialog = () => set(true);
export const closeAuthenticatorDialog = () => set(false);
export function subscribeAuthenticatorDialog(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export const readAuthenticatorDialog = () => open;
export const readServerAuthenticatorDialog = () => false;
export const readAuthenticatorHosted = () => hosted;
