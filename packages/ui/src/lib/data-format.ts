import { format } from "date-fns";

// Design System · Data formatting: English, local time, 24-hour clock.
export function formatDateTime(value: Date) {
  return format(value, "MMM d, yyyy '·' HH:mm");
}

export function formatClock(value: Date) {
  return format(value, "HH:mm");
}

// Resolved Windows paths carry a \\?\ prefix that the user never typed.
export function plainPath(path: string) {
  return path.replace(/^\\\\\?\\(?<unc>UNC\\)?/iu, (_, unc) =>
    unc === undefined ? "" : "\\\\"
  );
}

// Home folder reads as `~`; long paths are cut in the middle, keeping both ends.
export function formatPath(path: string, maxLength = 24) {
  const short = plainPath(path).replace(
    /^\/(?:Users|home)\/[^/]+(?=\/|$)/u,
    "~"
  );
  if (short.length <= maxLength) {
    return short;
  }
  const head = Math.ceil((maxLength - 1) * 0.4);
  return `${short.slice(0, head)}…${short.slice(head + 1 - maxLength)}`;
}
