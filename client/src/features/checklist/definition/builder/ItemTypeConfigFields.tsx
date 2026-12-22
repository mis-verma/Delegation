import { useState, type ReactNode } from 'react';
import { MapPin, Info, X, AlertTriangle } from 'lucide-react';
import { AccessoriesListEditor, AddChip, Button, Input, Segmented, ToggleChip } from '../../../../components';
import { AuditUniformLists } from './AuditUniformLists';
import { UserBulkPicker } from '../../UserBulkPicker';
import { FollowUpRules } from './FollowUpRules';
import { PhotoRulesPanel } from './PhotoRulesPanel';
import { HiddenPeopleNotice } from './HiddenPeopleNotice';
import { SettingBlock, SettingList, SettingRow, SettingSwitch } from './SettingRow';
import { booleanLabelsOf } from './questionSettings';
import { peopleCount, splitByVisible } from './useStorePeople';
import { isScorableType, modelOf, type ScoringKind } from '../../questionTypes/model';
import type { ChecklistItemType } from '../../../../api/checklistDefinitions';
import type { ItemDraft } from '../itemDraft';

export interface ItemTypeFieldsProps {
  draft: ItemDraft;
  onChange: (patch: Partial<ItemDraft>) => void;
  storeIds?: string[];
  validPersonIds?: ReadonlySet<string> | null;
}

const LABEL = 't-label';
const INPUT = 'tabular-nums';

const fid = (draft: ItemDraft, name: string) => `${name}-${draft.key}`;

const Note = ({ icon: Icon = Info, children }: { icon?: typeof Info; children: ReactNode }) => (
  <p className="flex items-start gap-1.5 t-meta text-text-muted">
    <span className="flex h-lh shrink-0 items-center text-text-light"><Icon size={14} aria-hidden /></span>
    <span>{children}</span>
  </p>
);

const NO_PHOTO: Partial<ItemDraft> = { requiredImageCount: '0', maxImageCount: '', requiresLivePhoto: false };

const StandardFields = ({ draft, onChange }: ItemTypeFieldsProps) => {
  const asksPhoto = Number(draft.requiredImageCount) > 0;
  return (
    <>
      <SettingSwitch
        id={fid(draft, 'photo')}
        label="Ask for a photo"
        hint={asksPhoto ? 'Staff can’t finish it without one.' : 'Staff just tick it when done.'}
        checked={asksPhoto}
        onChange={(on) => onChange(on ? { requiredImageCount: '1' } : NO_PHOTO)}
      />
      {asksPhoto && <PhotoRulesPanel draft={draft} onChange={onChange} noun="photos" />}
    </>
  );
};

const VideoFields = ({ draft, onChange }: ItemTypeFieldsProps) => <PhotoRulesPanel draft={draft} onChange={onChange} noun="videos" />;

const hasNoAuditList = (d: ItemDraft) =>
  d.accessories.length === 0 && d.accessoriesFemale.length === 0 && d.accessoriesMale.length === 0
  && Object.values(d.accessoriesByType).every((list) => list.length === 0);

const AuditFields = ({ draft, onChange, storeIds, validPersonIds }: ItemTypeFieldsProps) => {
  const { shown, hidden } = splitByVisible(draft.auditUserIds, validPersonIds ?? null);
  return (
  <SettingBlock>
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={LABEL}>Who gets audited?</span>
        {shown.length > 0 && (
          <span className="t-meta font-display font-medium text-text-muted">
            {peopleCount(shown.length)}
          </span>
        )}
      </div>
      {hidden.length > 0 && (
        <HiddenPeopleNotice
          message={`${peopleCount(hidden.length)} ${hidden.length === 1 ? 'is' : 'are'} not in the selected stores.`}
          onRemove={() => onChange({ auditUserIds: shown })}
        />
      )}
      <UserBulkPicker
        storeIds={storeIds ?? []}
        selected={shown}
        onChange={(ids) => onChange({ auditUserIds: [...hidden, ...ids] })}
        everyoneLabel="Select everyone at this store"
      />
    </div>
    <AuditUniformLists draft={draft} onChange={onChange} />
    {hasNoAuditList(draft) && (
      <p className="flex items-center gap-1.5 t-meta font-display font-medium text-warning">
        <AlertTriangle size={14} className="shrink-0" aria-hidden />
        Nobody has anything to tick yet.
      </p>
    )}
  </SettingBlock>
  );
};

const NumberFields = ({ draft, onChange }: ItemTypeFieldsProps) => {
  const isCash = draft.itemType === 'CASH_TALLY';
  return (
    <SettingBlock>
    <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-end gap-3">
      {isCash && (
        <Input
          id={fid(draft, 'expected')}
          label="Expected amount"
          containerClassName="col-span-2 sm:col-span-1 sm:w-36"
          className={INPUT}
          type="number"
          inputMode="decimal"
          min={0}
          value={draft.cashExpectedAmount}
          onChange={(e) => onChange({ cashExpectedAmount: e.target.value })}
          placeholder="e.g. 5000"
        />
      )}
      <Input
        id={fid(draft, 'unit')}
        label="Unit"
        containerClassName="sm:w-24"
        className={INPUT}
        value={draft.numberEntryUnit}
        onChange={(e) => onChange({ numberEntryUnit: e.target.value })}
        placeholder={isCash ? '₹' : 'kg, °C, pcs'}
      />
      <Input
        id={fid(draft, 'nmin')}
        label="Lowest allowed"
        containerClassName="sm:w-28"
        className={INPUT}
        type="number"
        inputMode="decimal"
        value={draft.numberEntryMin}
        onChange={(e) => onChange({ numberEntryMin: e.target.value })}
        placeholder="Any"
      />
      <Input
        id={fid(draft, 'nmax')}
        label="Highest allowed"
        containerClassName="sm:w-28"
        className={INPUT}
        type="number"
        inputMode="decimal"
        value={draft.numberEntryMax}
        onChange={(e) => onChange({ numberEntryMax: e.target.value })}
        placeholder="Any"
      />
      {isCash && (
        <p className="col-span-2 t-meta font-display text-text-muted sm:basis-full">
          If the count doesn’t match, staff must give a reason.
        </p>
      )}
    </div>
    </SettingBlock>
  );
};

const RATING_SCALES = ['3', '5', '10'].map((value) => ({ value, label: value }));

const RatingFields = ({ draft, onChange }: ItemTypeFieldsProps) => {
  const asksPhotos = Number(draft.requiredImageCount) > 0;
  return (
    <>
      <SettingRow label="Stars out of">
        <Segmented label="Rating scale" value={draft.ratingScale} onChange={(ratingScale) => onChange({ ratingScale })} options={RATING_SCALES} />
      </SettingRow>
      <SettingSwitch
        id={fid(draft, 'photo')}
        label="Ask for photos"
        hint={asksPhotos ? `They take the photos, then give the question one score from 1 to ${draft.ratingScale}.` : 'They give the question one star rating.'}
        checked={asksPhotos}
        onChange={(on) => onChange(on ? { requiredImageCount: '1' } : NO_PHOTO)}
      />
      {asksPhotos && <PhotoRulesPanel draft={draft} onChange={onChange} noun="photos" />}
    </>
  );
};

const GpsFields = ({ draft, onChange }: ItemTypeFieldsProps) => {
  const hasTarget = draft.gpsTargetLat.trim() !== '' || draft.gpsTargetLng.trim() !== '' || draft.gpsRadiusMeters.trim() !== '';
  const [open, setOpen] = useState(hasTarget);
  if (!hasTarget && !open) {
    return (
      <SettingBlock>
        <Note icon={MapPin}>Records where staff are when they answer.</Note>
        <div className="w-fit">
          <AddChip onClick={() => { setOpen(true); onChange({ gpsRadiusMeters: '100' }); }}>Only accept near a set spot</AddChip>
        </div>
      </SettingBlock>
    );
  }
  return (
    <SettingBlock>
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-end gap-3">
        <Input
          id={fid(draft, 'lat')}
          label="Latitude"
          containerClassName="sm:w-32"
          className={INPUT}
          type="number"
          step="any"
          inputMode="decimal"
          value={draft.gpsTargetLat}
          onChange={(e) => onChange({ gpsTargetLat: e.target.value })}
          placeholder="30.9045"
        />
        <Input
          id={fid(draft, 'lng')}
          label="Longitude"
          containerClassName="sm:w-32"
          className={INPUT}
          type="number"
          step="any"
          inputMode="decimal"
          value={draft.gpsTargetLng}
          onChange={(e) => onChange({ gpsTargetLng: e.target.value })}
          placeholder="77.0967"
        />
        <Input
          id={fid(draft, 'radius')}
          label="Within (metres)"
          containerClassName="sm:w-28"
          className={INPUT}
          type="number"
          min={1}
          inputMode="numeric"
          value={draft.gpsRadiusMeters}
          onChange={(e) => onChange({ gpsRadiusMeters: e.target.value })}
          placeholder="100"
        />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => { setOpen(false); onChange({ gpsTargetLat: '', gpsTargetLng: '', gpsRadiusMeters: '' }); }}
          className="h-11 sm:h-9 pointer-coarse:h-11 self-end col-span-2 sm:col-span-1 hover:text-danger hover:bg-danger/10"
        >
          <X size={14} /> Remove spot
        </Button>
      </div>
      <Note icon={MapPin}>Tip: open the store in Google Maps, long-press it and copy the two numbers.</Note>
    </SettingBlock>
  );
};

const QrFields = ({ draft, onChange }: ItemTypeFieldsProps) => (
  <SettingBlock>
    <Input
      id={fid(draft, 'qr')}
      label="Code it must match (optional)"
      containerClassName="sm:max-w-sm"
      className={INPUT}
      value={draft.qrExpectedValue}
      onChange={(e) => onChange({ qrExpectedValue: e.target.value })}
      placeholder="Leave blank to accept any code"
    />
  </SettingBlock>
);

const OptionsFields = ({ draft, onChange }: ItemTypeFieldsProps) => (
  <SettingBlock>
    <AccessoriesListEditor
      label="Options"
      placeholder="Type an option and press Enter"
      accessories={draft.options}
      onChange={(options) => onChange({ options })}
    />
  </SettingBlock>
);

type GoodAnswer = 'NONE' | 'YES' | 'NO';

const GoodBoolean = ({ draft, onChange }: ItemTypeFieldsProps) => {
  const { yes, no } = booleanLabelsOf(draft);
  const value = (['YES', 'NO'] as const).find((answer) => draft.acceptableAnswers[0] === answer) ?? 'NONE';
  const hint: Record<GoodAnswer, string> = {
    NONE: 'Any answer is fine. It doesn’t count in the compliance %.',
    YES: `${no} counts against compliance.`,
    NO: `${yes} counts against compliance.`,
  };
  return (
    <SettingRow label="Good answer">
      <Segmented<GoodAnswer>
        label="Which answer is good"
        value={value}
        onChange={(next) => onChange({ acceptableAnswers: next === 'NONE' ? [] : [next] })}
        options={[{ value: 'NONE', label: 'Not scored' }, { value: 'YES', label: yes }, { value: 'NO', label: no }]}
      />
      <p className="t-meta text-text-muted">{hint[value]}</p>
    </SettingRow>
  );
};

const GoodOptions = ({ draft, onChange }: ItemTypeFieldsProps) => {
  const { options, acceptableAnswers: accepted } = draft;
  if (options.length < 2) return null;
  const toggle = (option: string) =>
    onChange({ acceptableAnswers: accepted.includes(option) ? accepted.filter((answer) => answer !== option) : [...accepted, option] });
  return (
    <SettingRow label="Good answers" hint="For the compliance %">
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <ToggleChip key={option} tone="good" on={accepted.includes(option)} onClick={() => toggle(option)}>{option}</ToggleChip>
        ))}
      </div>
    </SettingRow>
  );
};

const GoodRange = ({ draft, onChange }: ItemTypeFieldsProps) => (
  <SettingRow label="Good answers" hint="For the compliance %">
    <div className="flex flex-wrap items-end gap-3">
      <Input
        id={fid(draft, 'good-min')}
        label={draft.itemType === 'RATING' ? 'From (stars)' : 'From'}
        containerClassName="w-28"
        className={INPUT}
        type="number"
        inputMode="decimal"
        value={draft.acceptableMin}
        onChange={(e) => onChange({ acceptableMin: e.target.value })}
        placeholder="Any"
      />
      <Input
        id={fid(draft, 'good-max')}
        label="Up to"
        containerClassName="w-28"
        className={INPUT}
        type="number"
        inputMode="decimal"
        value={draft.acceptableMax}
        onChange={(e) => onChange({ acceptableMax: e.target.value })}
        placeholder="Any"
      />
    </div>
  </SettingRow>
);

type FieldRenderer = (props: ItemTypeFieldsProps) => ReactNode;

const note = (text: string) => () => <SettingBlock><Note>{text}</Note></SettingBlock>;

const FIELDS_BY_TYPE: Record<ChecklistItemType, FieldRenderer> = {
  STANDARD: StandardFields,
  VIDEO_UPLOAD: VideoFields,
  AUDIT: AuditFields,
  NUMBER_ENTRY: NumberFields,
  CASH_TALLY: NumberFields,
  RATING: RatingFields,
  GPS: GpsFields,
  QR_SCAN: QrFields,
  MULTIPLE_CHOICE: OptionsFields,
  DROPDOWN: OptionsFields,
  YES_NO: FollowUpRules,
  PASS_FAIL: FollowUpRules,
  SIGNATURE: note('Staff sign on the screen.'),
  DUAL_SIGNATURE: note('Two people sign on the screen, usually the employee and then the supervisor.'),
  TEXT_BOX: note('Staff type a short answer.'),
  DATE_TIME: note('Staff pick a date and time.'),
};

const GOOD_ANSWER_BY_SCORING: Record<ScoringKind, FieldRenderer> = {
  boolean: GoodBoolean,
  choice: GoodOptions,
  range: GoodRange,
};

const FlagFields = ({ draft, onChange }: ItemTypeFieldsProps) => (
  <>
    <SettingSwitch
      id={fid(draft, 'critical')}
      label="Critical"
      hint={isScorableType(draft.itemType) ? 'A bad answer counts double.' : 'Counts double if sent back.'}
      checked={draft.isCritical}
      onChange={(isCritical) => onChange({ isCritical })}
    />
    <SettingSwitch
      id={fid(draft, 'na')}
      label="Allow N/A"
      hint={draft.allowNotApplicable ? 'Staff can mark it not applicable with a reason.' : 'Staff must answer; there is no N/A button.'}
      checked={draft.allowNotApplicable}
      onChange={(allowNotApplicable) => onChange({ allowNotApplicable })}
    />
  </>
);

export const ItemTypeConfigFields = (props: ItemTypeFieldsProps) => {
  const { itemType } = props.draft;
  const { scoring } = modelOf(itemType);
  const TypeFields = FIELDS_BY_TYPE[itemType];
  const GoodAnswerFields = scoring && GOOD_ANSWER_BY_SCORING[scoring];
  return (
    <SettingList>
      <TypeFields {...props} />
      {GoodAnswerFields && <GoodAnswerFields {...props} />}
      <FlagFields {...props} />
    </SettingList>
  );
};
