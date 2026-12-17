import { getInitials } from '../utils/format';

interface AvatarProps {
  src?: string | null;
  name?: string | null;
  sizeClass?: string;
  textClass?: string;
  className?: string;
}

export function Avatar({
  src,
  name,
  sizeClass = 'w-10 h-10',
  textClass = 'text-xs',
  className = '',
}: AvatarProps) {
  if (src) {
    return (
      <img
        src={src}
        alt={name || 'Avatar'}
        className={`${sizeClass} rounded-full object-cover shrink-0 bg-[#e4e6eb] ${className}`}
      />
    );
  }
  return (
    <div
      className={`${sizeClass} rounded-full ig-fb-grad text-white font-bold ${textClass} flex items-center justify-center shrink-0 ${className}`}
    >
      {getInitials(name)}
    </div>
  );
}
