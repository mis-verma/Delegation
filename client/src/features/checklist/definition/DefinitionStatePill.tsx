import { StatePill } from '../../../components';
import { STATE_LABEL, type DefinitionState } from './definitionState';

export const DefinitionStatePill = ({ state, className }: { state: DefinitionState; className?: string }) => (
  <StatePill tone={state} label={STATE_LABEL[state]} className={className} />
);
