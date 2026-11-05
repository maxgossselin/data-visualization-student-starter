import { useCallback, useEffect, useState } from 'react';

/**
 * Week 3's useDimensions attaches its ResizeObserver once, on mount, through a ref
 * object. The story's graphic panel does not exist at mount - it renders once the data
 * has loaded - so that observer never sees it. A callback ref is told whenever the
 * element appears or goes away, so the measurement follows the element rather than
 * the component.
 */
export function useElementSize<T extends HTMLElement>() {
  const [element, setElement] = useState<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const ref = useCallback((node: T | null) => setElement(node), []);

  useEffect(() => {
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return { ref, size };
}
