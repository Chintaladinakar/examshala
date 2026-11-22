import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { cn } from '@/lib/utils';
import { ThemeProvider } from '@/components/theme-provider';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/sonner';
import { UserProvider } from '@/context/UserContext';

const geistSans = Geist({
  subsets: ['latin'],
  variable: '--font-geist-sans',
  display: 'swap',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'EDUsphere — Online examinations for institutions',
    template: '%s · EDUsphere',
  },
  description:
    'EDUsphere runs the whole assessment loop for schools and institutes: question banks, timed online exams, autosaving attempts, grading, results and analytics, alongside attendance, timetables, materials and messaging.',
  keywords: [
    'online examination',
    'school assessment platform',
    'exam management',
    'student results',
    'attendance',
    'timetable',
    'EDUsphere',
  ],
  authors: [{ name: 'EDUsphere' }],
  creator: 'EDUsphere',
  publisher: 'EDUsphere',
  metadataBase: new URL('https://examshala.vercel.app'),
  alternates: { canonical: '/' },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large' },
  },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: 'https://examshala.vercel.app',
    siteName: 'EDUsphere',
    title: 'EDUsphere — Online examinations for institutions',
    description:
      'Question banks, timed exams, autosaving attempts, grading, results and the daily operations of a school, in one workspace.',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'EDUsphere' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EDUsphere — Online examinations for institutions',
    description:
      'Question banks, timed exams, autosaving attempts, grading, results and the daily operations of a school, in one workspace.',
    images: ['/og-image.png'],
  },
  icons: {
    icon: '/favicon.ico',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn('font-sans', geistSans.variable, geistMono.variable)}
    >
      <body className="min-h-dvh antialiased">
        <ThemeProvider>
          <TooltipProvider delayDuration={200}>
            <UserProvider>{children}</UserProvider>
          </TooltipProvider>
          <Toaster position="bottom-right" closeButton richColors={false} />
        </ThemeProvider>
      </body>
    </html>
  );
}
