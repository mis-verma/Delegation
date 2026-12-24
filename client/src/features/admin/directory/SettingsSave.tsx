import { Button } from '../../../components';

interface SettingsSaveProps {
  dirty: boolean;
  saving: boolean;
  onUndo: () => void;
}

/** The last row of a settings card. Undo shows only when there is something to undo. */
export const SettingsSave = ({ dirty, saving, onUndo }: SettingsSaveProps) => (
  <div className="mt-auto flex justify-end gap-2 border-t border-border pt-4">
    {dirty && !saving && (
      <Button type="button" variant="ghost" size="sm" onClick={onUndo} className="duration-150 ease-out animate-in fade-in-0 pointer-coarse:h-11">Undo</Button>
    )}
    <Button type="submit" variant="primary" size="sm" isLoading={saving} disabled={!dirty} className="pointer-coarse:h-11">Save changes</Button>
  </div>
);
