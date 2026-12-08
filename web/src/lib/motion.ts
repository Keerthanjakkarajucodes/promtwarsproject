import { useEffect, useLayoutEffect, type RefObject } from 'react';

/** GSAP is loaded on demand so it never blocks first paint. Every animation has a no-motion path. */
type Gsap = typeof import('gsap').gsap;
let loading: Promise<Gsap> | null = null;
export function loadGsap(): Promise<Gsap> {
  if (!loading) loading = import('gsap').then((m) => m.gsap);
  return loading;
}
export const motionAllowed = () => !document.documentElement.classList.contains('reduce-motion');

/**
 * Runs a GSAP setup scoped to an element, skipped entirely when motion is reduced.
 * Safe under React StrictMode: a cleanup before GSAP loads cancels the setup, and a later cleanup reverts it.
 */
export function useGsap(scope: RefObject<Element | null>, setup: (gsap: Gsap, el: Element) => void, deps: unknown[], layout = false) {
  const useFx = layout ? useLayoutEffect : useEffect;
  useFx(() => {
    const el = scope.current;
    if (!el || !motionAllowed()) return;
    let cancelled = false;
    let ctx: { revert: () => void } | undefined;
    loadGsap().then((gsap) => {
      if (cancelled) return;
      ctx = gsap.context(() => setup(gsap, el), el);
    });
    return () => {
      cancelled = true;
      ctx?.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
