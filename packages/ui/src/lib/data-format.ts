import { format } from "date-fns";

// Design System · Data formatting: English, local time, 24-hour clock.
export function formatDateTime(value: Date) {
  return format(value, "MMM d, yyyy '·' HH:mm");
}

export function formatClock(value: Date) {
  return format(value, "HH:mm");
}

// Home folder reads as `~`; long paths are cut in the middle, keeping both ends.
export function formatPath(path: string, maxLength = 24) {
  const short = path
    .replace(/^\\\\\?\\UNC\\/iu, "\\\\")
    .replace(/^\\\\\?\\(?=[a-z]:\\)/iu, "")
    .replace(/^\/(?:Users|home)\/[^/]+(?=\/|$)/u, "~");
  if (short.length <= maxLength) {
    return short;
  }
  const head = Math.ceil((maxLength - 1) * 0.4);
  return `${short.slice(0, head)}…${short.slice(head + 1 - maxLength)}`;
}
