import Link from 'next/link';
import { cn } from '@/lib/utils';

/**
 * Monochrome brand mark: a sphere cut by its horizon.
 * Drawn as geometry so it inherits the current text colour in both themes.
 */
export function BrandMark({ className, size = 24 }: { className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeWidth="1.5" />
      <path d="M2.75 12h18.5" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M12 2.75c-3.2 2.6-4.8 5.7-4.8 9.25s1.6 6.65 4.8 9.25c3.2-2.6 4.8-5.7 4.8-9.25S15.2 5.35 12 2.75Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}

export function Brand({
  href = '/',
  compact = false,
  className,
}: {
  href?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'inline-flex items-center gap-2.5 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md',
        className
      )}
      aria-label="EDUsphere home"
    >
      <BrandMark size={22} />
      {!compact && <span className="text-[15px] font-semibold tracking-[-0.02em]">EDUsphere</span>}
    </Link>
  );
}
