import { cx } from '@/lib/format';

export function TeamBadge({ short, size = 'md', tone = 'dark' }: { short: string; size?: 'sm' | 'md'; tone?: 'dark' | 'light' }) {
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-lg font-black tracking-wide',
        size === 'sm' ? 'h-9 w-9 text-[10px]' : 'h-11 w-11 text-xs',
        tone === 'dark' ? 'bg-ink text-white' : 'bg-[#f1f2f4] text-ink',
      )}
    >
      {short}
    </span>
  );
}
