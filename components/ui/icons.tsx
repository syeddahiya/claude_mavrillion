/** Small inline icons (original, stroke-based). */
export function MusicIcon({ off }: { off?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="17.5" cy="16" r="2.5" />
      {off && <path d="M3 3l18 18" />}
    </svg>
  );
}
export function SoundIcon({ off }: { off?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9v6h4l5 4V5L8 9H4z" />
      {off ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" />}
    </svg>
  );
}
export function CarMarker() {
  return (
    <svg viewBox="0 0 32 16" width="28" height="14" aria-hidden>
      <path d="M3 11.5V8.5l3-1 3.5-4h10l4.5 4 5 1v3z" fill="#df7236" stroke="#3b1f10" strokeWidth="1" strokeLinejoin="round" />
      <path d="M10.5 4.5h4v3h-6.2zM15.8 4.5h3.2l3 3h-6.2z" fill="#9fc4dc" />
      <circle cx="9" cy="12" r="2.4" fill="#1d1e23" />
      <circle cx="24" cy="12" r="2.4" fill="#1d1e23" />
    </svg>
  );
}
export function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12h13M13 6l6 6-6 6" />
    </svg>
  );
}
