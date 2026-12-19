interface BrandProps {
  compact?: boolean;
}

export function Brand({ compact = false }: BrandProps) {
  return (
    <div className={`brand ${compact ? 'brand--compact' : ''}`} aria-label="Meridian">
      <svg className="brand__mark" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="16.5" fill="none" stroke="currentColor" strokeWidth="2.2" opacity="0.32" />
        <ellipse cx="20" cy="20" rx="8.2" ry="16.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
        <path d="M3.5 20h33" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="20" cy="20" r="3.4" fill="#FF6426" stroke="#0A0E11" strokeWidth="1.2" />
      </svg>
      <span className="brand__word">MERIDIAN</span>
    </div>
  );
}
