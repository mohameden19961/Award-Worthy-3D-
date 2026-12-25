import { useEffect, useState, type RefObject } from 'react';

/**
 * Tracks whether an element overlaps the viewport grown by `margin`.
 * Browsers also report elements that only share an edge with it, such as the section right
 * below a full-height hero. Nothing of those is visible, so they do not count.
 */
export function useInView(ref: RefObject<Element | null>, margin = '0px', once = false) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const seen = entry.isIntersecting && entry.intersectionRatio > 0;
        setInView(seen);
        if (seen && once) observer.disconnect();
      },
      // The second threshold reports the first real overlap after a shared edge.
      { rootMargin: margin, threshold: [0, 1e-6] },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, margin, once]);
  return inView;
}
