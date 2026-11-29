import 'server-only';
// Server side of Acting for (customer account v18): the one place its cookie is read. It never writes (the browser
// writes the cookie) and never throws: a cookie that cannot be read is no choice.
import { cookies } from 'next/headers';
import { actingForWorkspaces, type ActingForChoice } from '../acting-for-workspaces';
import { actingForCookie, resolveActingFor } from './acting-for-choice';

export type ActingForView = {
  /** The person's active businesses, as the Acting for menu lists them. */
  workspaces: ActingForChoice[];
  /** The business the page shows, or null for every business. */
  chosen: ActingForChoice | null;
};

async function readCookie(): Promise<string | null> {
  try {
    return (await cookies()).get(actingForCookie)?.value ?? null;
  } catch {
    return null;
  }
}

/** The person's businesses and the one this page shows (the address word first, then the cookie). */
export async function actingForView(param?: string | string[] | null): Promise<ActingForView> {
  const [workspaces, cookie] = await Promise.all([actingForWorkspaces(), readCookie()]);
  const id = resolveActingFor({ param, cookie, ids: workspaces.map((w) => w.id) });
  return { workspaces, chosen: workspaces.find((w) => w.id === id) ?? null };
}
