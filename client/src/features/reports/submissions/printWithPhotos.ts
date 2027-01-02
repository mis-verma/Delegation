/** Long enough for a slow connection; past this the page prints with what it has. */
const MAX_WAIT_MS = 30_000;

const settled = (img: HTMLImageElement) => (img.complete ? Promise.resolve() : new Promise<void>((resolve) => {
  img.addEventListener('load', () => resolve(), { once: true });
  img.addEventListener('error', () => resolve(), { once: true });
}));

/** Opens the print window once every photo inside is there, so the PDF has no empty boxes. */
export const printWithPhotos = async (inside: HTMLElement) => {
  const photos = Promise.all([...inside.querySelectorAll('img')].map(settled));
  await Promise.race([photos, new Promise((resolve) => { window.setTimeout(resolve, MAX_WAIT_MS); })]);
  window.print();
};
