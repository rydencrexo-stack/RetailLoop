import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { MaterialIcon } from './MaterialIcon';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  sublabel?: string;
}

interface AnimatedSelectProps<T extends string = string> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  ariaLabel?: string;
  icon?: string;
  className?: string;
  buttonClassName?: string;
  align?: 'left' | 'right';
  disabled?: boolean;
}

export function AnimatedSelect<T extends string = string>({
  value,
  options,
  onChange,
  placeholder = 'Select...',
  ariaLabel,
  icon,
  className = '',
  buttonClassName = '',
  align = 'left',
  disabled = false,
}: AnimatedSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const wrapRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const chevronRef = useRef<HTMLSpanElement>(null);

  const selectedOption = options.find((opt) => opt.value === value) ?? null;

  const closeMenu = () => {
    if (!open || closing) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!menuRef.current || prefersReduced) {
      setOpen(false);
      setClosing(false);
      return;
    }
    setClosing(true);
    gsap.to(menuRef.current, {
      opacity: 0,
      y: -6,
      scale: 0.97,
      duration: 0.14,
      ease: 'power2.in',
      onComplete: () => {
        setOpen(false);
        setClosing(false);
      },
    });
  };

  useLayoutEffect(() => {
    if (!chevronRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.to(chevronRef.current, {
      rotate: open && !closing ? 180 : 0,
      duration: 0.22,
      ease: 'power2.out',
    });
  }, [open, closing]);

  useLayoutEffect(() => {
    if (!open || closing || !menuRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        menuRef.current,
        { opacity: 0, y: -8, scale: 0.96 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.22,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }
      );
      gsap.from('.gsap-select-item', {
        opacity: 0,
        x: -6,
        duration: 0.18,
        stagger: 0.025,
        delay: 0.03,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    }, menuRef);
    return () => ctx.revert();
  }, [open, closing]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        closeMenu();
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeMenu();
      }
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  });

  const handleToggle = () => {
    if (disabled) return;
    if (open) {
      closeMenu();
    } else {
      const idx = options.findIndex((o) => o.value === value);
      setFocusedIndex(idx >= 0 ? idx : 0);
      setOpen(true);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleToggle();
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedIndex((prev) => (prev + 1) % Math.max(1, options.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedIndex((prev) => (prev - 1 + options.length) % Math.max(1, options.length));
    } else if (e.key === 'Enter' && focusedIndex >= 0 && options[focusedIndex]) {
      e.preventDefault();
      onChange(options[focusedIndex].value);
      closeMenu();
    }
  };

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        className={`w-full px-3 py-2 rounded-lg bg-light-surface-container-low border text-left flex items-center justify-between gap-2 text-body-sm transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          open
            ? 'border-accent ring-1 ring-accent/40 text-light-on-surface'
            : 'border-light-outline-variant hover:border-accent/60 text-light-on-surface'
        } ${buttonClassName}`}
      >
        <span className="inline-flex items-center gap-2 min-w-0 flex-1">
          {icon && (
            <MaterialIcon
              name={icon}
              className="text-[17px] text-light-on-surface-variant shrink-0"
            />
          )}
          <span className="truncate font-label text-body-sm">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <span
          ref={chevronRef}
          className="inline-flex items-center justify-center text-light-on-surface-variant shrink-0"
        >
          <MaterialIcon name="expand_more" className="text-[18px]" />
        </span>
      </button>

      {open && (
        <div
          ref={menuRef}
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute ${
            align === 'right' ? 'right-0' : 'left-0'
          } mt-1.5 min-w-full w-max max-w-[300px] bg-light-surface border border-light-outline-variant rounded-xl shadow-[0_18px_44px_rgba(15,23,42,0.22)] dark:shadow-[0_18px_44px_rgba(0,0,0,0.65)] z-50 p-1.5`}
        >
          <div className="max-h-60 overflow-y-auto card-scroll flex flex-col gap-0.5">
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isFocused = idx === focusedIndex;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setFocusedIndex(idx)}
                  onClick={() => {
                    onChange(opt.value);
                    closeMenu();
                  }}
                  className={`gsap-select-item w-full px-3 py-2 rounded-lg text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-accent-container text-on-accent-container font-semibold'
                      : isFocused
                      ? 'bg-light-surface-container-low text-light-on-surface'
                      : 'text-light-on-surface hover:bg-light-surface-container-low'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-label text-[13px]">{opt.label}</span>
                    {opt.sublabel && (
                      <span className="block truncate font-mono text-[11px] text-light-on-surface-variant">
                        {opt.sublabel}
                      </span>
                    )}
                  </span>
                  {isSelected && (
                    <MaterialIcon name="check" className="text-[16px] text-accent shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
