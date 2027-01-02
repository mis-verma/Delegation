type SetParams = (next: URLSearchParams, options: { replace: true }) => void;

/**
 * Changes the filters kept in the page address. It starts from the address itself: what the router hands a page is from
 * the last time it was drawn, so a second change right after the first would bring back what the first took out.
 */
export const changeUrlParams = (setParams: SetParams, change: (params: URLSearchParams) => void) => {
  const params = new URLSearchParams(window.location.search);
  change(params);
  setParams(params, { replace: true });
};
