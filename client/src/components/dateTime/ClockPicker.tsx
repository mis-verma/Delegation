import { useMediaQuery } from '../../lib/useMediaQuery';
import { TimeList, type TimeListProps } from './TimeList';
import { TimePad } from './TimePad';
import { PICKER_SHEET_QUERY } from './calendarCore';

/** The one way to set a time: big tap buttons on phones, a typed box and a list everywhere else. */
export const ClockPicker = (props: TimeListProps) => {
  const sheet = useMediaQuery(PICKER_SHEET_QUERY);
  return sheet ? <TimePad value={props.value} onChange={props.onChange} minAt={props.minAt} fallbackDay={props.fallbackDay} /> : <TimeList {...props} />;
};
