import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { utf8ByteLength } from '@/domain/calculations/utf8';

/**
 * Hands a generated text file to the user. Native: written to the app cache, then the system
 * share sheet (the user chooses where it goes; nothing is sent automatically). Web: a browser
 * download to this device. Nothing leaves the device unless the user moves the file.
 */
export async function shareTextFile(fileName: string, content: string, mimeType: string): Promise<void> {
  if (Platform.OS === 'web') {
    downloadOnWeb(fileName, content, mimeType);
    return;
  }
  // Earlier exports are plaintext copies of financial data: remove them before writing a new one.
  removeStaleExports();
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  await file.write(content);
  if (!(await Sharing.isAvailableAsync())) throw new Error('sharing-unavailable');
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: fileName });
}

/**
 * Web: a browser download (Android Chrome, desktop, iPhone Safari → Downloads/Files). One path for
 * every file type: Web Share cannot share JSON files in Chrome, and two behaviours for the backup
 * and the CSV would be confusing.
 */
function downloadOnWeb(fileName: string, content: string, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Prefix of every exported file (backup JSON, CSV) written to the app cache. */
export const EXPORT_FILE_PREFIX = 'walio-';
/** Exports written before the Walio rename (D-059) are cleaned up too. */
const LEGACY_EXPORT_PREFIXES = ['paymobile-'];

/**
 * Deletes previous export files from the cache. The share sheet may still be reading the newest
 * one, so cleanup happens on the next export rather than right after sharing (best effort).
 */
export function removeStaleExports(): void {
  if (Platform.OS === 'web') return;
  try {
    for (const entry of new Directory(Paths.cache).list()) {
      if (
        entry instanceof File &&
        [EXPORT_FILE_PREFIX, ...LEGACY_EXPORT_PREFIXES].some((p) => entry.name.startsWith(p))
      )
        entry.delete();
    }
  } catch {
    // Cache cleanup must never block an export.
  }
}

/**
 * Lets the user pick a text file and returns its text, or null when cancelled. Throws
 * Error('file-too-large') for a file over `maxBytes` (UTF-8 bytes, like file sizes).
 */
export async function pickTextFile(maxBytes: number): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;
  // Refuse anything huge before reading it into memory.
  if (asset.size !== undefined && asset.size > maxBytes) throw new Error('file-too-large');
  const text =
    Platform.OS === 'web'
      ? asset.file
        ? await asset.file.text()
        : await (await fetch(asset.uri)).text()
      : await readLimited(new File(asset.uri), maxBytes);
  // Some providers report no size: check the text itself, in bytes (string.length counts UTF-16
  // units, which undercounts Turkish letters and emoji).
  if (utf8ByteLength(text) > maxBytes) throw new Error('file-too-large');
  return text;
}

async function readLimited(file: File, maxBytes: number): Promise<string> {
  if (file.exists && file.size > maxBytes) throw new Error('file-too-large');
  return await file.text();
}
