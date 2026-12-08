import { useRef } from 'react';
import { useGsap } from '../lib/motion';

/**
 * "Thread home": scattered belongings, one violet thread that finds its way from a lost pin to a found ring.
 * Pure SVG (no WebGL) so it is light and has an identical static final frame when motion is reduced.
 */
export function HeroVisual() {
  const ref = useRef<SVGSVGElement>(null);
  useGsap(ref, (gsap, svg) => {
    const path = svg.querySelector<SVGPathElement>('[data-thread]');
    if (!path || typeof path.getTotalLength !== 'function') return;
    const len = path.getTotalLength();
    const tl = gsap.timeline({ delay: 0.2 });
    tl.from('[data-obj]', { opacity: 0, scale: 0.9, transformOrigin: 'center', duration: 0.5, stagger: 0.06, ease: 'power3.out' })
      .fromTo(path, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.4, ease: 'power2.inOut' }, '-=0.2')
      .from('[data-ring]', { scale: 0.6, opacity: 0, transformOrigin: 'center', duration: 0.4, ease: 'back.out(2)' }, '-=0.15')
      .from('[data-label]', { opacity: 0, y: 6, duration: 0.32, stagger: 0.08 }, '-=0.2');
    gsap.to('[data-drift]', { y: '+=6', duration: 3.2, ease: 'sine.inOut', yoyo: true, repeat: -1, stagger: { each: 0.4, from: 'random' } });
  }, []);

  const obj = (x: number, y: number, d: string, key: string) => (
    <g data-obj data-drift key={key} transform={`translate(${x} ${y})`}>
      <rect x="-30" y="-30" width="60" height="60" rx="14" fill="#14121B" stroke="#2A2735" />
      <path d={d} fill="none" stroke="#8E88A0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );

  return (
    <svg ref={ref} className="hero-visual" viewBox="0 0 520 520" role="img" aria-label="Illustration: a violet thread winds past scattered belongings, from a lost marker to a found ring.">
      <defs>
        <radialGradient id="hv-glow" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#8B7CF6" stopOpacity="0.18" /><stop offset="1" stopColor="#8B7CF6" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx="380" cy="150" r="150" fill="url(#hv-glow)" />
      <g stroke="#2A2735" strokeDasharray="2 8">
        <circle cx="260" cy="260" r="210" fill="none" />
        <circle cx="260" cy="260" r="140" fill="none" />
      </g>
      {obj(120, 150, 'M-10-14h20a4 4 0 0 1 4 4v24a4 4 0 0 1-4 4h-20a4 4 0 0 1-4-4v-24a4 4 0 0 1 4-4zM-4 8h8', 'phone')}
      {obj(250, 110, 'M-14-8h28a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4h-28a4 4 0 0 1-4-4V-4a4 4 0 0 1 4-4zm18 6h10v8H4a4 4 0 0 1 0-8z', 'wallet')}
      {obj(200, 300, 'M-6-6a8 8 0 1 1 0 12 8 8 0 0 1 0-12zm6 6 18 10m-6-3 3-4', 'keys')}
      {obj(330, 380, 'M-12-6h24a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4h-24a4 4 0 0 1-4-4V-2a4 4 0 0 1 4-4zm6 0v-4a6 6 0 0 1 12 0v4', 'bag')}
      {obj(110, 380, 'M-14-12h20a4 4 0 0 1 4 4v24h-20a4 4 0 0 1-4-4zm0 24a4 4 0 0 1 4-4h20', 'book')}
      <path data-thread d="M96 450 C 150 420, 170 360, 210 340 S 300 330, 300 270 S 250 190, 300 160 S 370 140, 392 128" fill="none" stroke="#8B7CF6" strokeWidth="3" strokeLinecap="round" />
      <g data-label>
        <circle cx="96" cy="450" r="7" fill="#F2BE5C" />
        <text x="112" y="474" fill="#B8B3C6" fontFamily="Inter, sans-serif" fontSize="13" fontWeight="600" letterSpacing="1.2">LOST · 2:05 PM</text>
      </g>
      <g data-ring>
        <circle cx="400" cy="122" r="22" fill="#8B7CF6" fillOpacity="0.2" stroke="#A99BFF" strokeWidth="3" />
        <path d="M391 122l6 6 12-13" fill="none" stroke="#F4F2F8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g data-label>
        <text x="340" y="82" fill="#B8B3C6" fontFamily="Inter, sans-serif" fontSize="13" fontWeight="600" letterSpacing="1.2">FOUND · 2:40 PM</text>
      </g>
    </svg>
  );
}
