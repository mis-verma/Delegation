import { useSearchParams } from 'react-router';
import { PeriodTabControl } from '../../dashboard/PeriodTabControl';
import { CustomRoleList } from './CustomRoleList';
import { AccessSimulatorPanel } from '../accessSimulator/AccessSimulatorPanel';

const TABS = ['manage', 'guide'] as const;
type RolesTab = (typeof TABS)[number];
const TAB_LABELS: Record<RolesTab, string> = { manage: 'Roles', guide: 'Access guide' };

export const RolesPage = () => {
  const [params, setParams] = useSearchParams();
  const tab: RolesTab = params.get('pane') === 'guide' ? 'guide' : 'manage';
  const setTab = (next: RolesTab) => setParams((prev) => {
    const out = new URLSearchParams(prev);
    if (next === 'guide') out.set('pane', next);
    else out.delete('pane');
    return out;
  }, { replace: true });

  const tabs = <PeriodTabControl value={tab} options={TABS} labels={TAB_LABELS} onChange={setTab} fill="phone" className="max-sm:basis-full" />;

  return (
    <div key={tab} className="flex flex-col gap-3 duration-200 ease-out animate-in fade-in-0">
      {tab === 'manage' ? <CustomRoleList tabs={tabs} /> : <><div className="flex">{tabs}</div><AccessSimulatorPanel /></>}
    </div>
  );
};
