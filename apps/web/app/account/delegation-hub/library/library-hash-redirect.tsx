'use client';
// Old workspace-page links ended in "#pricing-panel-series" and the like. A browser keeps the fragment and a server never
// sees it, so this small component sends the person on to the same view of the Library. Any other fragment is left alone.
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { libraryHref, libraryViewForOldHash } from './library-views';

export function LibraryHashRedirect({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  useEffect(() => {
    const view = libraryViewForOldHash(window.location.hash);
    if (view) router.replace(libraryHref(view, workspaceId));
  }, [workspaceId, router]);
  return null;
}
