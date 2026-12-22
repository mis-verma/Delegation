import { Camera, Check, ImageUp } from 'lucide-react';
import { ToggleChip } from '../../../../components';
import { CountStepper } from './CountStepper';
import { ReferencePhotoField } from './ReferencePhotoField';
import { SettingRow } from './SettingRow';
import type { ItemDraft } from '../itemDraft';

interface PhotoRulesPanelProps {
  draft: ItemDraft;
  onChange: (patch: Partial<ItemDraft>) => void;
  noun: 'photos' | 'videos';
}

const toCount = (raw: string, fallback: number) => {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
};

export const PhotoSourceChips = ({ live, onChange, noun = 'photos' }: { live: boolean; onChange: (live: boolean) => void; noun?: 'photos' | 'videos' }) => (
  <div role="group" aria-label="Where the file may come from" className="flex flex-wrap gap-1.5">
    <ToggleChip on={live} onClick={() => onChange(true)}>
      {live ? <Check size={14} strokeWidth={2.75} /> : <Camera size={14} />}
      {noun === 'videos' ? 'Record live only' : 'Live camera only'}
    </ToggleChip>
    <ToggleChip on={!live} onClick={() => onChange(false)}>
      {!live ? <Check size={14} strokeWidth={2.75} /> : <ImageUp size={14} />}
      {noun === 'videos' ? 'Record or upload' : 'Camera or gallery'}
    </ToggleChip>
  </div>
);

export const PhotoRulesPanel = ({ draft, onChange, noun }: PhotoRulesPanelProps) => {
  const isVideo = noun === 'videos';
  const minimum = toCount(draft.requiredImageCount, isVideo ? 1 : 0);
  const hasLimit = draft.maxImageCount !== '';
  const maximum = toCount(draft.maxImageCount, Math.max(minimum, 1));

  const setMinimum = (next: number) =>
    onChange({ requiredImageCount: String(next), ...(hasLimit && maximum < next ? { maxImageCount: String(next) } : {}) });

  return (
    <>
      <SettingRow label={isVideo ? 'Videos needed' : 'Photos needed'}>
        <CountStepper value={minimum} min={1} max={20} label={`Minimum ${noun}`} onChange={setMinimum} />
      </SettingRow>
      <SettingRow label="At most">
        <div className="flex flex-wrap items-center gap-2">
          <ToggleChip on={!hasLimit} onClick={() => onChange({ maxImageCount: '' })}>No limit</ToggleChip>
          {hasLimit ? (
            <CountStepper value={maximum} min={Math.max(1, minimum)} max={30} label={`Maximum ${noun}`} onChange={(next) => onChange({ maxImageCount: String(next) })} />
          ) : (
            <ToggleChip on={false} onClick={() => onChange({ maxImageCount: String(Math.max(minimum, 1)) })}>Set a limit</ToggleChip>
          )}
        </div>
      </SettingRow>
      <SettingRow label="Source">
        <PhotoSourceChips live={draft.requiresLivePhoto} onChange={(requiresLivePhoto) => onChange({ requiresLivePhoto })} noun={noun} />
        {draft.requiresLivePhoto && (
          <p className="t-meta text-text-muted">On a computer a camera window opens, so old files can’t be picked.</p>
        )}
      </SettingRow>
      {!isVideo && (
        <SettingRow label="Example photo" hint="Shown next to the question">
          <ReferencePhotoField url={draft.referenceImageUrl} onChange={(referenceImageUrl) => onChange({ referenceImageUrl })} />
        </SettingRow>
      )}
    </>
  );
};
