/** What a page can show as a picture: a video or a PDF cannot be printed. */
export const isPhoto = (file: { mimeType: string }) => file.mimeType.startsWith('image/');
