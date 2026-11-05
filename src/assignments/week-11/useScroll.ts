import { useEffect, useState, type RefObject } from 'react';

/**
 * Whether a media query matches, kept live. The story uses it to move its trigger
 * line: on a phone the graphic fills the top of the screen, so a step should take
 * over when its card is below the graphic, not when it is on top of it.
 */
export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return matches;
}

/*
 * Two small scrollytelling hooks, written against the page's own scroll container
 * rather than the window: the app shell scrolls each assignment inside a div, so the
 * window never moves.
 */

/**
 * The step whose box is crossing the trigger line, `trigger` of the way down the
 * scroller (the middle, by default). Each step is an element carrying `data-step`; an
 * IntersectionObserver with its root margin collapsed to that line reports exactly one
 * of them at a time, which is the convention Scrollama popularised and the Pudding's
 * pieces use.
 */
export function useActiveStep(
  rootRef: RefObject<HTMLElement | null>,
  ready: boolean,
  trigger = 0.5,
) {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !ready) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActive((entry.target as HTMLElement).dataset.step ?? null);
          }
        }
      },
      {
        root,
        rootMargin: `-${trigger * 100}% 0px -${(1 - trigger) * 100}% 0px`,
        threshold: 0,
      },
    );
    root.querySelectorAll('[data-step]').forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [rootRef, ready, trigger]);

  return active;
}

/**
 * How far the scroller's trigger line has travelled through one element: 0 as it
 * enters the element's top, 1 as it leaves the bottom. This is what turns a tall
 * section into a clock - scrolling through the night section runs the map's hour
 * from evening to 03:00, so the reader drives the animation and can stop or reverse
 * it at any moment, which no autoplaying animation allows.
 *
 * Updates are batched to one per animation frame.
 */
export function useScrollProgress(
  rootRef: RefObject<HTMLElement | null>,
  targetRef: RefObject<HTMLElement | null>,
  ready: boolean,
  trigger = 0.5,
) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const root = rootRef.current;
    const target = targetRef.current;
    if (!root || !target || !ready) return;

    let frame = 0;
    const measure = () => {
      frame = 0;
      const rootBox = root.getBoundingClientRect();
      const box = target.getBoundingClientRect();
      const line = rootBox.top + rootBox.height * trigger;
      const next = Math.min(Math.max((line - box.top) / box.height, 0), 1);
      setProgress((previous) => (Math.abs(previous - next) > 0.0005 ? next : previous));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    measure();
    root.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      root.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [rootRef, targetRef, ready, trigger]);

  return progress;
}
