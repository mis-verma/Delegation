import { memo, type ReactNode } from 'react';
import { Ban, Camera, Check, ChevronDown, CircleSlash, Flag, ImageUp, MapPin, MessageSquare, Pencil, QrCode, ShieldAlert, Star, Video, X } from 'lucide-react';
import { IconChip, Modal, ThumbImage } from '../../../../components';
import { UPLOADS_BASE } from '../../../../lib/uploadsBase';
import { cn } from '@/lib/utils';
import { hasInlineNa } from '../../instance/fill/inlineNa';
import { useAuditBuilder } from './embeddedBuilder';
import { ACTION_WORD, booleanLabelsOf, needsFollowUpPhoto, withoutReasons } from './questionSettings';
import { firstFilledList, listItems } from './auditLists';
import type { ItemDraft } from '../itemDraft';
import type { ChecklistConditionalAction } from '../../../../api/checklistDefinitions';

const FIELD = 'flex min-h-11 items-center rounded-xl border border-border bg-surface px-3 t-meta font-display text-text-muted';
// Same look as the staff fill screen before anyone answers: outlined buttons, 14px semibold text.
const ANSWER = 'flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border/70 bg-surface px-2 text-sm font-display font-semibold tracking-tight text-text';
const STAFF_CHIP = 'inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border/70 bg-surface-hover/60 px-2.5 t-meta font-display font-semibold text-text-muted';

const followUpLine = (answer: string, actions: ChecklistConditionalAction[]) =>
  actions.length === 0 ? null : (
    <li key={answer} className="flex flex-wrap items-center gap-1.5 t-meta font-display text-text-secondary">
      <span className="font-semibold text-text">If {answer}:</span>
      {actions.map((a) => (
        <span key={a} className="rounded-full bg-alert px-2 py-0.5 font-semibold text-white">{ACTION_WORD[a]}</span>
      ))}
    </li>
  );

const mediaNoun = (draft: ItemDraft) => (draft.itemType === 'VIDEO_UPLOAD' ? 'video' : 'photo');

const PhotoButtons = ({ draft }: { draft: ItemDraft }) => {
  const isVideo = draft.itemType === 'VIDEO_UPLOAD';
  return (
    <div className="flex flex-wrap gap-2">
      <span className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-primary-500/50 px-3 t-meta font-display font-semibold text-primary-700 dark:text-primary-300">
        {isVideo ? <Video size={14} aria-hidden /> : <Camera size={14} aria-hidden />}
        {isVideo ? 'Record video' : 'Take photo'}
      </span>
      {!draft.requiresLivePhoto && (
        <span className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border px-3 t-meta font-display font-semibold text-text-secondary">
          <ImageUp size={14} aria-hidden />
          {isVideo ? 'Choose video' : 'Gallery'}
        </span>
      )}
    </div>
  );
};

const PhotoLine = ({ draft }: { draft: ItemDraft }) => {
  const need = Number(draft.requiredImageCount) || 0;
  if (need <= 0) return null;
  const max = Number(draft.maxImageCount) || 0;
  const noun = mediaNoun(draft);
  return (
    <div className="flex flex-col gap-2">
      <span className="t-meta font-display font-semibold text-text-muted">
        0/{need} {noun}{need === 1 ? '' : 's'}{draft.requiresLivePhoto ? ' (live only)' : ''}{max > 0 ? ` · max ${max}` : ''}
      </span>
      <PhotoButtons draft={draft} />
    </div>
  );
};

const ExamplePhoto = ({ url }: { url: string }) => (
  <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-surface-hover/30 p-2.5">
    <ThumbImage src={`${UPLOADS_BASE}${url}`} alt="Example photo" width={160} className="size-14 shrink-0 rounded-lg border border-border object-cover" />
    <p className="min-w-0 t-meta font-display text-text-secondary">
      <span className="block font-semibold text-text">Example photo</span>
      What a good photo of this looks like.
    </p>
  </div>
);

const StaffFooter = ({ draft }: { draft: ItemDraft }) => {
  const showNa = draft.allowNotApplicable && !hasInlineNa(draft);
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2.5">
      <span className={STAFF_CHIP}><MessageSquare size={12} aria-hidden />Add remark</span>
      {showNa && <span className={STAFF_CHIP}><Ban size={12} aria-hidden />Not applicable</span>}
    </div>
  );
};

const AnswerMark = ({ tone }: { tone: 'good' | 'bad' }) => (
  <span
    aria-hidden="true"
    className={cn(
      'flex size-4.5 shrink-0 items-center justify-center rounded-full @max-[15rem]/phone:hidden',
      tone === 'good' ? 'bg-success/15 text-success-strong dark:text-success' : 'bg-alert text-white',
    )}
  >
    {tone === 'good' ? <Check size={12} strokeWidth={3.25} /> : <X size={12} strokeWidth={3.25} />}
  </span>
);

const numberHint = (draft: ItemDraft) => {
  const unit = draft.numberEntryUnit.trim();
  const min = draft.numberEntryMin.trim();
  const max = draft.numberEntryMax.trim();
  const base = unit ? `Enter amount in ${unit}` : 'Enter a number';
  if (min && max) return `${base} (${min} to ${max})`;
  if (min) return `${base} (${min} or more)`;
  if (max) return `${base} (up to ${max})`;
  return base;
};

const AUDIT_ITEMS_SHOWN = 6;

/** The first filled list, as it is ticked for each person. */
const AuditPreview = ({ draft }: { draft: ItemDraft }) => {
  const list = firstFilledList(draft);
  const items = list ? listItems(draft, list) : [];
  return (
    <div className="flex flex-col gap-1.5">
      <span className="t-meta font-display text-text-muted">{items.length > 0 ? 'Ticked for each person' : 'Nothing to tick yet'}</span>
      {items.length > 0 && (
        <ul className="flex flex-col divide-y divide-border/60 rounded-xl border border-border">
          {items.slice(0, AUDIT_ITEMS_SHOWN).map((name) => (
            <li key={name} className="flex min-h-10 items-center gap-2 px-3 py-1.5">
              <span className="size-4.5 shrink-0 rounded-sm border border-border-hover" aria-hidden />
              <span className="min-w-0 flex-1 break-words text-sm font-display font-medium leading-snug text-text">{name}</span>
              {draft.criticalAccessories.includes(name) && <ShieldAlert className="size-4 shrink-0 text-danger" role="img" aria-label="Critical" />}
            </li>
          ))}
        </ul>
      )}
      {items.length > AUDIT_ITEMS_SHOWN && <span className="t-meta font-display text-text-muted">and {items.length - AUDIT_ITEMS_SHOWN} more</span>}
      {draft.auditPhotoOnlyOnMiss && <span className="t-meta font-display text-text-muted">Photo only when something is missing</span>}
    </div>
  );
};

const Body = ({ draft: saved }: { draft: ItemDraft }) => {
  const draft = useAuditBuilder() ? withoutReasons(saved) : saved;
  switch (draft.itemType) {
    case 'YES_NO':
    case 'PASS_FAIL': {
      const { yes, no } = booleanLabelsOf(draft);
      const hasRules = draft.yesActions.length + draft.noActions.length > 0;
      return (
        <div className="flex flex-col gap-3">
          <div className="flex gap-2">
            <span className={ANSWER}><AnswerMark tone="good" /><span className="truncate">{yes}</span></span>
            <span className={ANSWER}><AnswerMark tone="bad" /><span className="truncate">{no}</span></span>
            {draft.allowNotApplicable && (
              <span className={cn(ANSWER, 'max-w-20 flex-none border-border/60 bg-surface-hover/50 px-2.5 text-text-secondary')}>
                <CircleSlash size={14} className="shrink-0 text-text-light @max-[15rem]/phone:hidden" aria-hidden />N/A
              </span>
            )}
          </div>
          {hasRules && (
            <ul className="flex flex-col gap-1.5 rounded-xl bg-surface-hover/60 p-2.5" aria-label="Follow-ups after the answer">
              {followUpLine(yes, draft.yesActions)}
              {followUpLine(no, draft.noActions)}
            </ul>
          )}
          {needsFollowUpPhoto(draft) && <PhotoButtons draft={draft} />}
        </div>
      );
    }
    case 'MULTIPLE_CHOICE':
      return (
        <div className="flex flex-wrap gap-2">
          {(draft.options.length ? draft.options : ['Option 1', 'Option 2']).map((o) => (
            <span key={o} className="inline-flex min-h-11 items-center rounded-xl border border-border px-3 t-meta font-display font-medium text-text-secondary">{o}</span>
          ))}
        </div>
      );
    case 'DROPDOWN':
      return (
        <span className={cn(FIELD, 'justify-between gap-2')}>
          Select an option
          <ChevronDown size={16} className="shrink-0 text-text-light" aria-hidden />
        </span>
      );
    case 'RATING':
      return (
        Number(draft.requiredImageCount) > 0 ? (
          <div className="flex flex-col gap-1.5">
            <span className="t-meta text-text-muted">One score after the photos</span>
            <div className="flex flex-wrap gap-1">
              {Array.from({ length: Number(draft.ratingScale) || 5 }, (_, i) => (
                <span key={i} className="flex size-7 items-center justify-center rounded-md border border-border t-meta font-bold tabular-nums text-text-secondary">{i + 1}</span>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex gap-0.5">
            {Array.from({ length: Number(draft.ratingScale) || 5 }, (_, i) => <Star key={i} size={24} className="text-warning/40" strokeWidth={1.5} aria-hidden />)}
          </div>
        )
      );
    case 'NUMBER_ENTRY':
    case 'CASH_TALLY':
      return <span className={FIELD}>{numberHint(draft)}</span>;
    case 'TEXT_BOX':
      return <span className={cn(FIELD, 'min-h-20 items-start py-3')}>Type the answer</span>;
    case 'DATE_TIME':
      return <span className={FIELD}>Pick a date and time</span>;
    case 'GPS':
      return <span className={cn(FIELD, 'gap-2')}><MapPin size={14} aria-hidden />Share your location</span>;
    case 'QR_SCAN':
      return <span className={cn(FIELD, 'gap-2')}><QrCode size={14} aria-hidden />Scan the code</span>;
    case 'SIGNATURE':
    case 'DUAL_SIGNATURE':
      return <span className={cn(FIELD, 'min-h-24 justify-center gap-2')}><Pencil size={14} aria-hidden />{draft.itemType === 'DUAL_SIGNATURE' ? 'Two people sign here' : 'Sign here'}</span>;
    case 'AUDIT':
      return (
        <AuditPreview draft={draft} />
      );
    default:
      return (
        <div className="flex flex-col gap-3">
          <span className="flex min-h-12 items-center gap-3 rounded-xl border border-border px-3">
            <span className="flex size-6 items-center justify-center rounded-full border-2 border-text-light text-transparent"><Check size={14} /></span>
            <span className="text-sm font-display font-medium text-text">Tap to mark done</span>
          </span>
        </div>
      );
  }
};

const handlesPhotosInBody = (draft: ItemDraft) => draft.itemType === 'YES_NO' || draft.itemType === 'PASS_FAIL';

const QuestionPreviewCardImpl = ({ draft, index, highlighted = false }: { draft: ItemDraft; index?: number; highlighted?: boolean }) => {
  const need = Number(draft.requiredImageCount) || 0;
  const markComplete = need > 0 && !handlesPhotosInBody(draft) && draft.itemType !== 'AUDIT';
  return (
    <div
      className={cn(
        'flex flex-col gap-3 rounded-2xl border bg-surface p-3 shadow-xs transition-all duration-200',
        highlighted
          ? 'border-primary-500/70 shadow-[0_0_0_2px_rgba(var(--color-primary-500),0.15)]'
          : 'border-border/60',
      )}
    >
      <div className="flex items-start gap-2.5">
        {index !== undefined && (
          <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-surface-hover text-xs font-bold tabular-nums text-text-secondary">{index + 1}</span>
        )}
        <p className="min-w-0 flex-1 text-sm font-display font-semibold leading-snug text-text break-words">
          {draft.label.trim() || <span className="font-medium italic text-text-light">Your question shows here</span>}
        </p>
      </div>
      {draft.isCritical && (
        <IconChip icon={Flag} tone="bg-alert" label="Critical" className="w-fit" />
      )}
      {draft.referenceImageUrl && <ExamplePhoto url={draft.referenceImageUrl} />}
      <Body draft={draft} />
      {!handlesPhotosInBody(draft) && <PhotoLine draft={draft} />}
      {markComplete && (
        <span className="inline-flex min-h-11 w-fit items-center gap-1.5 self-end rounded-xl bg-primary-700 px-3.5 t-meta font-display font-semibold text-white dark:bg-primary-500">
          <Check size={14} strokeWidth={2.75} aria-hidden />
          Mark complete
        </span>
      )}
      <StaffFooter draft={draft} />
    </div>
  );
};

export const QuestionPreviewCard = memo(QuestionPreviewCardImpl);

export const PhoneFrame = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn('mx-auto flex w-full max-w-72 flex-col rounded-[2rem] border-[5px] border-slate-800 dark:border-slate-600', className)}>
    <div className="@container/phone flex flex-1 flex-col gap-3 overflow-hidden rounded-[1.5rem] bg-white shadow-inner dark:bg-slate-950">
      <div className="mx-auto mt-2.5 h-1 w-20 shrink-0 rounded-full bg-slate-300 dark:bg-slate-600" aria-hidden="true" />
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-3 pb-1">
        {children}
      </div>
      <div className="mx-auto mb-2 h-1 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-slate-600" aria-hidden="true" />
    </div>
  </div>
);

export const QuestionPhonePreview = ({ draft, open, onClose }: { draft: ItemDraft; open: boolean; onClose: () => void }) => (
  <Modal open={open} onClose={onClose} title="How staff see it" description="A preview of this question on a phone." size="sm">
    <PhoneFrame>
      <QuestionPreviewCard draft={draft} />
    </PhoneFrame>
  </Modal>
);
