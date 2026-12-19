import type { RefObject } from "react";
import { useEffect, useState } from "react";

/** True while the element intersects the viewport and the tab is visible. */
export function useOnScreen(ref: RefObject<Element | null>) {
  const [isInView, setIsInView] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState(true);

  useEffect(() => {
    const element = ref.current;
    const observer = new IntersectionObserver((entries) => {
      setIsInView(entries.some((entry) => entry.isIntersecting));
    });
    if (element) {
      observer.observe(element);
    }
    return () => {
      observer.disconnect();
    };
  }, [ref]);

  useEffect(() => {
    const update = () => {
      setIsPageVisible(document.visibilityState === "visible");
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return isInView && isPageVisible;
}
