'use client';

import * as React from 'react';
import { ThemeProvider as NextThemesProvider } from 'next-themes';

/**
 * Dark is the product default. Users can switch to light from Settings or the
 * account menu; the choice persists in localStorage under `edusphere-theme`.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem={false}
      storageKey="edusphere-theme"
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}
