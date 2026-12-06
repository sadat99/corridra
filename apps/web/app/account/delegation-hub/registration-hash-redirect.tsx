'use client';
// Old links ended in "#registration-<id>" (the Continue list of /account/delegations). A browser keeps the fragment across
// the redirect to this page, and a server never sees it, so this small component sends the person on to that programme's
// own page. It only follows an id this person holds; any other fragment is left alone.
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export function RegistrationHashRedirect({ ids }: { ids: readonly string[] }) {
  const router = useRouter();
  const known = ids.join('|');
  useEffect(() => {
    const match = /^#registration-([0-9a-f-]{36})$/i.exec(window.location.hash);
    if (match && known.split('|').includes(match[1]!))
      router.replace(`/account/delegation-hub/${match[1]}`);
  }, [known, router]);
  return null;
}
