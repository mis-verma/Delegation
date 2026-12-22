import { useRef } from 'react';
import { Camera, Trash2, Upload } from 'lucide-react';
import { BrandLogo, Button } from '../../../components';
import { Loader } from '../../../components/loaders';

interface LogoUploadProps {
  src: string | null;
  onUpload: (file: File) => void;
  onRemove: () => void;
  isUploading?: boolean;
  isRemoving?: boolean;
}

export const LogoUpload = ({ src, onUpload, onRemove, isUploading, isRemoving }: LogoUploadProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = Boolean(isUploading || isRemoving);
  const pickFile = () => inputRef.current?.click();

  return (
    <div className="flex items-center gap-4">
      <div className="relative group/logo shrink-0 flex items-center justify-center size-16 rounded-xl border border-border bg-surface overflow-hidden">
        {src ? (
          <img src={src} alt="Organization logo" className="max-w-full max-h-full object-contain p-2" />
        ) : (
          <BrandLogo className="size-10" showWordmark={false} />
        )}
        <button
          type="button"
          onClick={pickFile}
          disabled={busy}
          className="absolute inset-0 flex items-center justify-center bg-black/50 text-white opacity-0 group-hover/logo:opacity-100 focus-visible:opacity-100 transition-opacity duration-200 cursor-pointer disabled:cursor-not-allowed outline-none"
          aria-label="Change organization logo"
        >
          {isUploading ? <Loader size="sm" variant="white" /> : <Camera className="w-5 h-5" />}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUpload(file);
            e.target.value = '';
          }}
        />
      </div>

      <div className="flex min-w-0 flex-col gap-2">
        <span className="flex flex-col gap-0.5">
          <span className="t-label">Logo</span>
          <span className="t-meta text-text-muted max-sm:hidden">A square PNG or SVG looks best.</span>
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={pickFile} disabled={busy} isLoading={isUploading} className="font-display font-semibold pointer-coarse:h-11">
            {!isUploading && <Upload size={16} aria-hidden />}
            {src ? 'Change logo' : 'Upload logo'}
          </Button>
          {src && (
            <Button type="button" variant="ghost" size="sm" onClick={onRemove} disabled={busy} isLoading={isRemoving} className="font-display font-semibold text-danger hover:text-danger pointer-coarse:h-11">
              {!isRemoving && <Trash2 size={16} aria-hidden />}
              Remove
            </Button>
          )}
        </span>
      </div>
    </div>
  );
};
