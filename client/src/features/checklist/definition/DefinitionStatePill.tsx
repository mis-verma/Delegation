import { StatePill } from '../../../components';
import { STATE_LABEL, type DefinitionState } from './definitionState';

export const DefinitionStatePill = ({ state, iconOnly, className }: { state: DefinitionState; iconOnly?: boolean; className?: string }) => (
  <StatePill tone={state} label={STATE_LABEL[state]} iconOnly={iconOnly} className={className} />
);
