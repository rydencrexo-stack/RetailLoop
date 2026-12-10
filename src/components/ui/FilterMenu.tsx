import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { MaterialIcon } from './MaterialIcon';

export interface FilterGroup<T extends string = string> {
  id: string;
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
}

interface FilterMenuProps {
  groups: FilterGroup<string>[];
  onApply: (values: Record<string, string>) => void;
  activeCount?: number;
  align?: 'left' | 'right';
  label?: string;
}

export const FilterMenu: React.FC<FilterMenuProps> = ({
  groups,
  onApply,
  activeCount = 0,
  align = 'right',
  label = 'Filter',
}) => {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const openPanel = () => {
    const initial: Record<string, string> = {};
    groups.forEach((g) => {
      initial[g.id] = g.value;
    });
    setDraft(initial);
    setClosing(false);
    setOpen(true);
  };

  const closePanel = () => {
    if (!open || closing) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!panelRef.current || prefersReduced) {
      setOpen(false);
      setClosing(false);
      return;
    }
    setClosing(true);
    gsap.to(panelRef.current, {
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
    if (!open || closing || !panelRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        panelRef.current,
        { opacity: 0, y: -10, scale: 0.96 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.22,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }
      );
      gsap.from('.gsap-filter-group', {
        opacity: 0,
        y: 6,
        duration: 0.2,
        stagger: 0.045,
        delay: 0.04,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    }, panelRef);
    return () => ctx.revert();
  }, [open, closing]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        closePanel();
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePanel();
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  });

  const handleApply = () => {
    onApply(draft);
    closePanel();
  };

  return (
    <div ref={wrapRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => (open ? closePanel() : openPanel())}
        aria-label={label}
        aria-expanded={open}
        title={label}
        className={`relative w-9 h-9 glass-btn inline-flex items-center justify-center cursor-pointer transition-colors ${
          activeCount > 0
            ? 'text-accent ring-1 ring-accent/60'
            : 'text-light-on-surface-variant hover:text-light-on-surface'
        }`}
      >
        <MaterialIcon name="tune" className="text-[19px]" />
        {activeCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-accent text-white font-mono text-[10px] font-semibold inline-flex items-center justify-center">
            {activeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          ref={panelRef}
          className={`absolute ${
            align === 'left' ? 'left-0' : 'right-0'
          } mt-2 w-72 sm:w-80 bg-light-surface border border-light-outline-variant rounded-2xl shadow-[0_18px_44px_rgba(15,23,42,0.2)] z-40 p-4 flex flex-col gap-4`}
        >
          <div className="max-h-72 overflow-y-auto card-scroll flex flex-col gap-4 pr-0.5">
            {groups.map((group) => (
              <div key={group.id} className="gsap-filter-group flex flex-col gap-2">
                <p className="font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
                  {group.label}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {group.options.map((opt) => {
                    const selected = (draft[group.id] ?? group.value) === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, [group.id]: opt.value }))}
                        className={`px-3 py-1 text-label-sm font-label cursor-pointer transition-all ${
                          selected
                            ? 'glass-btn-primary'
                            : 'glass-btn text-light-on-surface-variant hover:text-light-on-surface'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-light-outline-variant">
            <button
              type="button"
              onClick={closePanel}
              className="px-3.5 py-1.5 glass-btn text-label-sm font-label text-light-on-surface cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="px-4 py-1.5 glass-btn-primary text-label-sm font-label cursor-pointer"
            >
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
