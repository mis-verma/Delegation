import { ThumbImage } from '../../../components';
import { UPLOADS_BASE } from '../../../lib/uploadsBase';

interface PhotoStripProps {
  photos: readonly { id: string; url: string }[];
  /** What the photos show, for someone who cannot see them. */
  about: string;
}

/** Every photo of an answer, loaded at once so that none is missing from the print. */
export const PhotoStrip = ({ photos, about }: PhotoStripProps) => {
  if (photos.length === 0) return null;
  return (
    <ul aria-label="Photos" className="flex flex-wrap gap-2">
      {photos.map((img) => (
        <li key={img.id}>
          <a href={`${UPLOADS_BASE}${img.url}`} target="_blank" rel="noreferrer" className="block rounded-lg outline-none transition-opacity duration-150 hover:opacity-85 focus-visible:ring-2 focus-visible:ring-primary-500/40">
            <ThumbImage
              src={`${UPLOADS_BASE}${img.url}`}
              alt={`Photo for: ${about}`}
              width={480}
              loading="eager"
              className="size-24 rounded-lg border border-border/60 object-cover print:size-32"
            />
          </a>
        </li>
      ))}
    </ul>
  );
};
