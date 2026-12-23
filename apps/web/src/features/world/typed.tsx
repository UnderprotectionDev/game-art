import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { useRef } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";

/** Text that types itself once it scrolls into view. */
export function Typed({ text }: { text: string }) {
  const root = useRef<HTMLSpanElement>(null);
  const isStill = useStaticMotion();
  useGSAP(
    () => {
      if (isStill || !root.current) {
        return;
      }
      gsap.from(root.current.children, {
        display: "none",
        duration: 0.01,
        stagger: 0.022,
        scrollTrigger: {
          trigger: root.current,
          start: "top 96%",
          toggleActions: "play none none reset",
        },
      });
    },
    { dependencies: [isStill], scope: root }
  );
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" ref={root}>
        {Array.from(text, (letter, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- The text never changes.
          <span key={index}>{letter}</span>
        ))}
      </span>
      <i aria-hidden="true" className="caret" />
    </>
  );
}
