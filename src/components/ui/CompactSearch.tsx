import React, { useEffect, useRef, useState } from 'react';
import { MaterialIcon } from './MaterialIcon';

interface CompactSearchProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  ariaLabel?: string;
}

export const CompactSearch: React.FC<CompactSearchProps> = ({
  value,
  onChange,
  placeholder = 'Search...',
  ariaLabel = 'Search',
}) => {
  const [expanded, setExpanded] = useState(Boolean(value));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (expanded) {
      inputRef.current?.focus();
    }
  }, [expanded]);

  if (!expanded && !value) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        aria-label={ariaLabel}
        title={ariaLabel}
        className="w-9 h-9 glass-btn inline-flex items-center justify-center text-light-on-surface-variant hover:text-light-on-surface cursor-pointer shrink-0"
      >
        <MaterialIcon name="search" className="text-[19px]" />
      </button>
    );
  }

  return (
    <div className="relative flex items-center w-48 sm:w-60 transition-all duration-200">
      <MaterialIcon
        name="search"
        className="text-[17px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
      />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            onChange('');
            setExpanded(false);
          }
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="w-full pl-8 pr-8 py-1.5 rounded-full bg-light-surface-container-low border border-accent/50 text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:bg-light-surface focus:border-accent focus:outline-none"
      />
      <button
        type="button"
        onClick={() => {
          onChange('');
          setExpanded(false);
        }}
        aria-label="Close search"
        className="w-6 h-6 rounded-full hover:bg-light-surface-container inline-flex items-center justify-center text-light-on-surface-variant hover:text-light-on-surface absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
      >
        <MaterialIcon name="close" className="text-[14px]" />
      </button>
    </div>
  );
};
