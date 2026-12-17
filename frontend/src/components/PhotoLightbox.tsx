import { CloseIcon } from './Icons';

interface PhotoLightboxProps {
  url: string | null;
  onClose: () => void;
}

export function PhotoLightbox({ url, onClose }: PhotoLightboxProps) {
  if (!url) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
      >
        <CloseIcon className="w-5 h-5" />
      </button>
      <img
        src={url}
        alt="Full view"
        onClick={(e) => e.stopPropagation()}
        className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
      />
    </div>
  );
}
