export interface StatusPhoneItem<K extends string> {
  key: K;
  label: string;
  /** Colour of the number, given its count. */
  tone: (count: number) => string;
  labelTone?: string;
}

export const plainTone = () => 'text-text';
export const doneTone = () => 'text-success';
export const alertTone = (count: number) => (count > 0 ? 'text-danger' : 'text-text');
