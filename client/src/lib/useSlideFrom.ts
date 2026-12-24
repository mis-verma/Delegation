import { useState, type CSSProperties } from 'react';

const TRAVEL_PX = 24;

/** For the `tab-slide` class: content comes in from the right going forward and from the left going back. */
export const useSlideFrom = (index: number): CSSProperties => {
  const [shown, setShown] = useState({ index, from: 0 });
  if (shown.index !== index) setShown({ index, from: index > shown.index ? TRAVEL_PX : -TRAVEL_PX });
  return { '--tab-from': `${shown.from}px` } as CSSProperties;
};
