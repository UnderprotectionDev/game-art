const whitespace = /\p{White_Space}/u;

export function trimUnicodeWhitespace(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && whitespace.test(value.charAt(start))) {
    start += 1;
  }
  while (end > start && whitespace.test(value.charAt(end - 1))) {
    end -= 1;
  }
  return value.slice(start, end);
}
