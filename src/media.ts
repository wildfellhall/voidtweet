import { validImage, type AttachedImage, type Thought } from './journal';

export const DRAFT_IMAGES_KEY = 'voidtweet.draft.images';
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
  if (!database) database = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('voidtweet.media', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('images');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Image storage is unavailable. Your draft has been kept.'));
    request.onblocked = () => reject(new Error('Close other VoidTweet tabs and try adding the image again.'));
  }).catch(error => { database = undefined; throw error; });
  return database;
}

export async function getImageBlob(id: string): Promise<Blob> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction('images', 'readonly').objectStore('images').get(id);
    request.onsuccess = () => request.result instanceof Blob ? resolve(request.result) : reject(new Error('This image is no longer available in this browser.'));
    request.onerror = () => reject(new Error('This image could not be read.'));
  });
}

async function writeImage(id: string, blob?: Blob) {
  const db = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('images', 'readwrite');
    const store = transaction.objectStore('images');
    if (blob) store.put(blob, id); else store.delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () => reject(new Error('Not enough browser storage for this image. Remove an attachment or free some space, then try again.'));
  });
}

export async function attachImage(file: File): Promise<AttachedImage> {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) throw new Error('Choose a JPEG, PNG, WebP, or GIF image.');
  if (!file.size || file.size > MAX_IMAGE_BYTES) throw new Error('Each image must be smaller than 15 MB.');
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    const attachment: AttachedImage = { id: crypto.randomUUID(), name: file.name, type: file.type, alt: '', width: image.naturalWidth, height: image.naturalHeight };
    await writeImage(attachment.id, file);
    return attachment;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'EncodingError') throw new Error('That image could not be opened. Try another file.');
    throw error;
  } finally { URL.revokeObjectURL(url); }
}

export const deleteImage = (id: string) => writeImage(id);

export function readDraftImages(): AttachedImage[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(DRAFT_IMAGES_KEY) || '[]');
    return Array.isArray(parsed) && parsed.length <= 4 && parsed.every(validImage) ? parsed : [];
  } catch { return []; }
}

function asDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('An image could not be exported. Please try again.'));
    reader.readAsDataURL(blob);
  });
}

// Callers pass only returned, non-example posts. Pending media never enters an export.
export async function exportWithImages(thoughts: Thought[]) {
  return Promise.all(thoughts.map(async thought => ({
    ...thought,
    ...(thought.images?.length ? { images: await Promise.all(thought.images.map(async attachment => ({
      ...attachment, dataUrl: await asDataUrl(await getImageBlob(attachment.id)),
    }))) } : {}),
  })));
}
