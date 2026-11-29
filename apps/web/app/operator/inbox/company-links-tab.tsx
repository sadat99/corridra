'use client';
// The Company link requests tab of the Inbox: the link review panel of Companies, drawn as a tab. The panel already
// reads only on its Load button; in the Inbox it also loads once when this tab is open and a list has passed the
// fresh authenticator check. Reviewers cannot open the Inbox and keep their review in Companies.
import { CompanyLinkReview } from '../company-link-review';

export function CompanyLinksTab({ tenant }: { tenant: string }) {
  return <CompanyLinkReview tenant={tenant} tabbed />;
}
