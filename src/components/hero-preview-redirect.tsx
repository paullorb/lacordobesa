"use client";

import { useEffect } from "react";

/** Sends a browser on from a hero share link to the home page with that option on. Client-side on
 *  purpose: link-preview crawlers do not run it, so they keep this page's own card. */
export function HeroPreviewRedirect({ href }: { href: string }) {
  useEffect(() => {
    window.location.replace(href);
  }, [href]);
  return null;
}
