// What a person may attach to a message in the request Room (ADR-098), checked in the browser before anything is sent.
// The server checks the name, the size and the real bytes again; these numbers and types match its rules, and the words
// never say a file was scanned (ADR-056: files are not scanned).
import { v18RoomWords } from './account-v18-words';

export const messageFileBytesMax = 4194304;
export const messageFilesMax = 5;
export const messageFileExtensions = ['pdf', 'png', 'jpg', 'jpeg', 'docx', 'xlsx', 'csv', 'txt'];
/** For the file picker's `accept`: it only narrows the list the browser shows. */
export const messageFileAccept = messageFileExtensions
  .map((extension) => `.${extension}`)
  .join(',');

/** The reason a file cannot be attached, in the words the person reads, or null when it can. */
export function messageFileProblem(file: { name: string; size: number }): string | null {
  const dot = file.name.lastIndexOf('.');
  const extension = dot > 0 ? file.name.slice(dot + 1).toLowerCase() : '';
  if (!messageFileExtensions.includes(extension) || file.size < 1)
    return v18RoomWords.messages.wrongType(file.name);
  if (file.size > messageFileBytesMax) return v18RoomWords.messages.tooBig(file.name);
  return null;
}

/** A size as a person reads it: "340 KB" or "1.2 MB". */
export function messageFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
