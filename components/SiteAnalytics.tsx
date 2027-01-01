"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

// Check-in links from emails carry a signed token (?t=...) that works without
// signing in, so never send query strings to analytics.
function withoutQuery(event: BeforeSendEvent): BeforeSendEvent {
  return { ...event, url: event.url.split(/[?#]/)[0] };
}

export function SiteAnalytics() {
  return <Analytics beforeSend={withoutQuery} />;
}
