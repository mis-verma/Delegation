import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export const StatusPhotoThumbnail = ({
  file,
  index,
  onRemove,
}: {
  file: File;
  index: number;
  onRemove: (index: number) => void;
}) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div className="group relative size-11 shrink-0 rounded-lg border border-border bg-surface-hover overflow-hidden transition-colors hover:border-border-hover">
      {previewUrl && (
        <img
          src={previewUrl}
          alt={file.name}
          className="size-full object-cover"
        />
      )}

      <button
        type="button"
        onClick={() => onRemove(index)}
        className="absolute inset-0 flex items-start justify-end p-0.5 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-danger focus-visible:ring-inset"
        aria-label={`Remove ${file.name}`}
      >
        <span className="flex size-5 items-center justify-center rounded-full bg-black/60 text-white transition-colors duration-150 group-hover:bg-danger">
          <X size={12} strokeWidth={2.75} aria-hidden="true" />
        </span>
      </button>
    </div>
  );
};
