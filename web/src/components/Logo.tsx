/** TRACE mark: a dotted trail that finds its way home into a closed ring. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path d="M4 25c3-1 4.5-4.5 8-5.5s6.5 1.5 9-2" fill="none" stroke="#8B7CF6" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="0.1 4.2" />
      <circle cx="24" cy="11" r="5" fill="#8B7CF6" fillOpacity="0.2" stroke="#A99BFF" strokeWidth="2" />
    </svg>
  );
}
