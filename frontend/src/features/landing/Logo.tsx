import { Link } from 'react-router-dom';

export function Logo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="logo" aria-label="CareNow home">
      <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="7" fill="#1F5FAD" />
        <path d="M22.5 10.2a8.2 8.2 0 1 0 0 11.6" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
        <circle cx="23.4" cy="16" r="3" fill="#2BB3A3" stroke="#fff" strokeWidth="1.4" />
      </svg>
      <span>Care<span style={{ color: '#0F7F7C' }}>Now</span></span>
    </Link>
  );
}
