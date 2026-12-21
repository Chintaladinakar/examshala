'use client';

import * as React from 'react';

/**
 * `false` on the server and for the first client render, `true` from just after hydration.
 *
 * Use it to hold back anything derived from the viewer's clock or timezone — which day is
 * "today", a date grouped or labelled in local time, a relative label used as a key. The
 * server has its own clock and its own timezone, so it cannot render those as the viewer
 * will see them: it either disagrees with the client by a day whenever the two timezones
 * differ, or by one unit whenever the render straddles a boundary. Either way React reports
 * a hydration mismatch, and the server's answer was the wrong one anyway.
 *
 * Gate the clock-dependent value on this and render a skeleton until it resolves; the real
 * value appears a frame later, in the viewer's own timezone. For a timestamp that is only
 * ever read as text, prefer `RelativeTime` (or `suppressHydrationWarning` on the element),
 * which keeps the value server-rendered and simply declares the drift intentional.
 */
export function useMounted(): boolean {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => {
    setMounted(true);
  }, []);
  return mounted;
}
