// A listing has one main photo (listings.photo_path) plus up to MAX_PHOTOS - 1 extra photos.
// The database keeps only the main path, so extras are stored next to it with a number:
//   <user>/<id>.jpg (main), <user>/<id>-2.jpg, <user>/<id>-3.jpg, …
// The product page finds them by trying those names in order and stopping at the first gap.

export const MAX_PHOTOS = 6;

// Storage path or public URL of extra photo number n (2…MAX_PHOTOS). Null if the main one isn't a .jpg.
export function extraPhotoName(main: string, n: number): string | null {
  const m = main.match(/^(.*)\.jpg(\?.*)?$/);
  if (!m || n < 2 || n > MAX_PHOTOS) return null;
  return `${m[1]}-${n}.jpg${m[2] ?? ""}`;
}
