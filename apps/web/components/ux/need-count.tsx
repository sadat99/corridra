'use client';
import { useMemo } from 'react';
import { unreadReplies } from '../../lib/move-cards';
import { parseSeen, useSeen } from '../../lib/ux/move-seen';
import type { CustomerSideItem } from './customer-rail';

/**
 * The number beside Home: what the page's heading says. The server knows the cards; whether a reply is new is only known to
 * this device (it keeps what was marked as read), so the replies are counted here, the same way the heading counts them.
 */
export function NeedCount({
  item,
  className,
}: {
  item: Pick<CustomerSideItem, 'count' | 'countReplies'>;
  className: string;
}) {
  const raw = useSeen();
  const seen = useMemo(() => (raw === null ? null : parseSeen(raw)), [raw]);
  const replies = item.countReplies && seen ? unreadReplies(item.countReplies, seen).length : 0;
  const n = (item.count ?? 0) + replies;
  return n > 0 ? (
    <span className={className} aria-hidden="true">
      {n}
    </span>
  ) : null;
}
