import React, { useState } from 'react';
import { MaterialIcon } from './MaterialIcon';

interface SmartImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackIcon?: string;
  fallbackText?: string;
}

export const SmartImage: React.FC<SmartImageProps> = ({
  src,
  alt,
  className = '',
  fallbackIcon = 'apparel',
  fallbackText,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-light-surface-container text-light-on-surface-variant border border-light-outline-variant select-none ${className}`}
      >
        {fallbackText ? (
          <span className="font-label text-label-sm font-semibold">{fallbackText}</span>
        ) : (
          <MaterialIcon name={fallbackIcon} className="text-[18px]" />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
