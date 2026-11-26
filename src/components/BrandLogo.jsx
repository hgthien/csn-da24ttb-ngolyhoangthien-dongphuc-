import { useState } from 'react';

export function AtelierIcon({ size = 28, color = '#590907' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ flexShrink: 0, display: 'block' }}
      aria-hidden="true"
    >
      <path
        d="M6 4L2.5 8.5L6 10.5L8 7V20.5H16V7L18 10.5L21.5 8.5L18 4H15L12 7.2L9 4H6Z"
        fill={color}
        stroke={color}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="10.5" r="1" fill="#ffffff" />
      <circle cx="12" cy="13.5" r="1" fill="#ffffff" />
    </svg>
  );
}

export default function BrandLogo({ imgClassName = 'brand-logo-img', textClassName = 'logo-text' }) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="logo-box">
      {!imgError ? (
        <img
          src="/logo_wdp.png"
          alt="THIEN OUTFITS Logo"
          className={imgClassName}
          onError={() => setImgError(true)}
        />
      ) : (
        <AtelierIcon size={imgClassName.includes('footer') ? 34 : 28} />
      )}
      <span className={textClassName}>THIEN OUTFITS</span>
    </div>
  );
}
