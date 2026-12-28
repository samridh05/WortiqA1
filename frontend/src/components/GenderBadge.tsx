export interface GenderBadgeProps {
  article: string | null | undefined;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<GenderBadgeProps['size']>, string> = {
  sm: 'px-2.5 py-0.5 text-[11px]',
  md: 'px-3 py-0.5 text-xs',
  lg: 'px-3.5 py-1 text-base',
};

function segmentColorClass(part: string): string {
  switch (part.toLowerCase()) {
    case 'der':
      return 'text-[#00dbe9]';
    case 'die':
      return 'text-[#ffb1c3]';
    case 'das':
      return 'text-[#e5e2e1]';
    default:
      return 'text-[#e5bcc4]';
  }
}

export function GenderBadge({ article, size = 'sm', className = '' }: GenderBadgeProps) {
  const cleaned = article?.trim();
  if (!cleaned) {
    return null;
  }

  const normalized = cleaned.toLowerCase();
  const baseClasses = `inline-flex items-center justify-center rounded-full font-space font-semibold leading-tight tracking-wide shrink-0 ${SIZE_CLASSES[size]} ${className}`;

  if (normalized.includes('/')) {
    const parts = cleaned
      .split('/')
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length === 0) {
      return null;
    }

    return (
      <span className={`${baseClasses} gender-badge-dual`}>
        {parts.map((part, idx) => (
          <span key={`${part}-${idx}`} className="inline-flex items-center">
            {idx > 0 && <span className="text-[#9e8c8f] mx-0.5">/</span>}
            <span className={segmentColorClass(part)}>{part}</span>
          </span>
        ))}
      </span>
    );
  }

  if (normalized === 'der') {
    return <span className={`${baseClasses} gender-badge-der`}>{cleaned}</span>;
  }

  if (normalized === 'die') {
    return <span className={`${baseClasses} gender-badge-die`}>{cleaned}</span>;
  }

  if (normalized === 'das') {
    return <span className={`${baseClasses} gender-badge-das`}>{cleaned}</span>;
  }

  return <span className={`${baseClasses} gender-badge-das`}>{cleaned}</span>;
}
