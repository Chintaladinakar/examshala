'use client';

import * as React from 'react';

/**
 * Printing a report.
 *
 * Two things stand between the screen and a usable sheet of paper:
 *
 * 1. The shell. The sidebar, header and bottom bar live outside this page's
 *    markup, so they cannot be hidden with a class on an element here. The rule
 *    below removes everything that is neither the marked region, nor inside it,
 *    nor one of the elements it sits inside — which needs no knowledge of the
 *    shell's structure. It is a global rule by nature, but it only exists while
 *    a reports screen is mounted, and it is anchored to `data-print-root`.
 * 2. The theme. Dark is the product default, and near-white text on paper is
 *    nothing at all. `printReport` switches the document to the light theme for
 *    the duration of the print and puts it back afterwards, so the sheet uses
 *    the same tokens the light theme already defines rather than a second set
 *    of colours invented here.
 */
const PRINT_CSS = `
@media print {
  @page { margin: 14mm; }
  html, body { background: transparent !important; }
  /* Everything outside the report goes, rather than merely turning invisible,
     so the sidebar leaves no empty column behind. \`:has\` spares the handful of
     elements the report is nested inside. */
  body *:not([data-print-root]):not([data-print-root] *):not(:has([data-print-root])) {
    display: none !important;
  }
  /* Those ancestors become plain full-width blocks: the shell's grid column,
     padding, max-width and scroll containers would otherwise shrink the sheet. */
  body:has([data-print-root]), body *:has([data-print-root]) {
    display: block !important;
    position: static !important;
    overflow: visible !important;
    width: auto !important;
    min-width: 0 !important;
    max-width: none !important;
    height: auto !important;
    max-height: none !important;
    margin: 0 !important;
    padding: 0 !important;
    background: transparent !important;
    border: 0 !important;
  }
  [data-print-root] { width: auto !important; margin: 0 !important; padding: 0 !important; }
  [data-print-hide], [data-print-hide] * { display: none !important; }
  /* Surfaces, status badges and meters carry meaning, so print their fill. */
  [data-print-root] * {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  /* Nothing scrolls on paper. */
  [data-print-root] [class*="overflow-"] { overflow: visible !important; max-height: none !important; }
  [data-print-root] table { width: 100% !important; }
  [data-print-root] thead { display: table-header-group; }
  [data-print-root] tr, [data-print-root] li, [data-print-root] section { break-inside: avoid; }
  [data-print-root] section { break-before: auto; }
}
`;

/** Print rules for the reports screens. Render once per screen. */
export function ReportPrintStyles() {
  return <style>{PRINT_CSS}</style>;
}

/**
 * Opens the browser's print dialog with the document in the light theme, and
 * puts the viewer's theme back when the dialog closes — on `afterprint`, or on
 * the task queued after `print()` returns, whichever happens first. Both paths
 * are needed: a headless browser prints without firing `afterprint` at all.
 */
export function printReport(): void {
  if (typeof window === 'undefined') return;
  const root = document.documentElement;
  const wasDark = root.classList.contains('dark');
  let restored = false;
  const restore = () => {
    if (restored) return;
    restored = true;
    if (wasDark) root.classList.add('dark');
    window.removeEventListener('afterprint', restore);
  };
  if (wasDark) root.classList.remove('dark');
  window.addEventListener('afterprint', restore);
  try {
    // Blocks until the print dialog closes in every browser that shows one,
    // and returns straight away where there is none; `afterprint` covers the
    // first case, the task below the second, and `restore` runs only once.
    window.print();
  } finally {
    window.setTimeout(restore, 0);
  }
}
