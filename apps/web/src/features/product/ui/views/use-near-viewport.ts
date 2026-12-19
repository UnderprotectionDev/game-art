import { useEffect, useState } from "react";
import type { RefObject } from "react";

export function useNearViewport(ref: RefObject<Element | null>) {
  const [hasApproached, setHasApproached] = useState(false);

  useEffect(() => {
    const element = ref.current;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          observer.disconnect();
          setHasApproached(true);
        }
      },
      { rootMargin: "320px 0px" }
    );
    if (element) {
      observer.observe(element);
    }
    return () => {
      observer.disconnect();
    };
  }, [ref]);

  return hasApproached;
}
