export type PlaceKind = 'department' | 'store';

export interface NaPlace {
  id: string;
  name: string;
  isActive: true;
  naAllowed: boolean;
  /** Only matters while N/A is on. */
  commentRequired: boolean;
}

export type NaChange = { naAllowed: boolean } | { naCommentRequired: boolean };

export interface PendingNaChange {
  departmentIds: string[];
  storeIds: string[];
  naAllowed?: boolean;
  naCommentRequired?: boolean;
}

/** The place as it will be once every change still being saved goes through, so a switch moves the moment it is tapped. */
export const withPending = (place: NaPlace, kind: PlaceKind, pending: readonly PendingNaChange[]): NaPlace =>
  pending.reduce((now, change) => {
    if (!(kind === 'department' ? change.departmentIds : change.storeIds).includes(place.id)) return now;
    return { ...now, naAllowed: change.naAllowed ?? now.naAllowed, commentRequired: change.naCommentRequired ?? now.commentRequired };
  }, place);

export const ruleText = ({ naAllowed, commentRequired }: NaPlace) =>
  !naAllowed ? 'N/A off' : commentRequired ? 'N/A on, must say why' : 'N/A on, no reason asked';
