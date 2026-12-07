import { useEffect, useState } from 'react';

export function AvatarBadge({
  fullName,
  avatarUrl,
  size = 'md',
}: {
  fullName: string;
  avatarUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  const sizeClass =
    size === 'sm' ? 'w-8 h-8 text-xs' : size === 'lg' ? 'w-14 h-14 text-lg' : 'w-9 h-9 text-xs';

  const initials = fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  if (avatarUrl && !imgError) {
    return (
      <img
        src={avatarUrl}
        alt={fullName}
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-full object-cover border border-primary/30 bg-surface-container shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full border border-primary/30 bg-gradient-to-br from-primary-container/30 to-secondary/20 text-on-surface font-mono-data font-semibold flex items-center justify-center shrink-0`}
      aria-label={fullName}
    >
      {initials || 'FC'}
    </div>
  );
}
