/** A newly opened editor is a new work surface, not the previous scroll position. */
export function revealDetail(heading: HTMLHeadingElement | null) {
  if (heading) {
    heading.focus({ preventScroll: true });
    heading.scrollIntoView?.({ block: "start" });
  }
}
