import { MIN_TITLE_LENGTH } from './ticketFormSchema';

/** A category name used as the title, extended when it is too short to pass on its own ("IT" becomes "IT problem"). */
export const autoTitleFor = (categoryName: string): string =>
  categoryName.trim().length < MIN_TITLE_LENGTH ? `${categoryName.trim()} problem` : categoryName;
