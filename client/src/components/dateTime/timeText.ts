const TIME_INPUT = /^(\d{1,2})(?:[:.]?(\d{2}))?\s*(a|p|am|pm)?$/i;

export interface ClockTime {
  hour: number;
  minute: number;
}

/** Reads what a person types for a time: "6", "6 pm", "6:45pm", "18:45", "1845". Without am or pm, 1 to 7 means the afternoon. */
export const parseTimeText = (raw: string): ClockTime | null => {
  const match = TIME_INPUT.exec(raw.trim());
  if (!match) return null;
  const [, hourText, minuteText, periodText] = match;
  const typed = Number(hourText);
  const minute = minuteText === undefined ? 0 : Number(minuteText);
  if (minute > 59) return null;
  const period = periodText?.toLowerCase()[0];
  if (period) {
    if (typed < 1 || typed > 12) return null;
    return { hour: (typed % 12) + (period === 'p' ? 12 : 0), minute };
  }
  if (typed > 23) return null;
  const guessAfternoon = hourText.length === 1 && typed >= 1 && typed <= 7;
  return { hour: guessAfternoon ? typed + 12 : typed, minute };
};
