'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref } from 'react';
import { Search } from 'lucide-react';
import ScrollableTabs from './ScrollableTabs';
import styles from './FilterBar.module.css';

export const filterBarClass = `${styles.bar} ${styles.row} border-y border-transparent bg-[linear-gradient(90deg,transparent,var(--filter-bar-bg,var(--surface-hover))_8%,var(--filter-bar-bg,var(--surface-hover))_92%,transparent)] [border-image:linear-gradient(90deg,transparent,var(--sidebar-border)_8%,var(--sidebar-border)_92%,transparent)_1]`;

export const filterCapsuleClass = 'pointer-events-none absolute -z-10 left-0 right-full h-7 rounded-full [--capsule-fill:var(--filter-capsule-bg,color-mix(in_srgb,var(--foreground)_9%,var(--background)))] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--capsule-fill),white_12%),var(--capsule-fill))] shadow-[inset_0_0_0_1px_var(--filter-capsule-border,var(--field-border)),0_1px_3px_rgb(0_0_0/0.1)] transition-[left,right] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] data-[sweep=left]:[transition-duration:95ms,175ms] data-[sweep=right]:[transition-duration:175ms,95ms] motion-reduce:transition-none';

export default function FilterBar({ tabs, children, ref, inlineMenus }: {
  tabs: ReactNode;
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
  inlineMenus?: boolean;
}) {
  return (
    <div ref={ref} className={`${filterBarClass}${inlineMenus ? ` ${styles.inlineMenus}` : ''}`}>
      {tabs}
      {children && <div className={styles.actions}>
        {children}
      </div>}
    </div>
  );
}

export function FilterSearch({ value, onChange, placeholder, label = placeholder }: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label?: string;
}) {
  return (
    <div className="relative w-32 shrink-0 @min-[1100px]:w-48 @max-[440px]:w-24">
      <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-zinc-500" />
      <input
        type="text"
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="bare-input w-full bg-transparent py-1.5 pl-8 pr-2 text-xs text-foreground placeholder-zinc-500 focus:outline-none"
      />
    </div>
  );
}

interface FilterTabItem {
  id: string;
  label: string;
  count: number;
  onSelect: () => void;
}

export function useFilterCapsule(selected: string, menuOpen?: boolean) {
  const trackRef = useRef<HTMLDivElement>(null);
  const capsuleRef = useRef<HTMLSpanElement>(null);
  const hoveredRef = useRef<HTMLElement | null>(null);
  const lastHoverTimeRef = useRef<number | null>(null);

  const positionCapsule = useCallback(() => {
    const track = trackRef.current;
    const capsule = capsuleRef.current;
    if (!track || !capsule) return;

    const button = hoveredRef.current
      ?? track.querySelector<HTMLElement>('.filter-tab:focus-visible')
      ?? track.querySelector<HTMLElement>('.filter-tab[aria-expanded="true"]')
      ?? track.querySelector<HTMLElement>('.filter-tab[data-selected="true"]')
      ?? track.querySelector<HTMLElement>(`.${styles.selected}, .filter-tab:is([aria-pressed="true"], [aria-current="page"])`);
    if (!button) return;

    const bounds = button.getBoundingClientRect();
    const trackBounds = track.getBoundingClientRect();
    capsule.style.left = `${bounds.left - trackBounds.left}px`;
    capsule.style.right = `${trackBounds.right - bounds.right}px`;
  }, []);

  const clearHover = () => {
    hoveredRef.current = null;
    lastHoverTimeRef.current = null;
    capsuleRef.current?.removeAttribute('data-sweep');
    positionCapsule();
  };

  useLayoutEffect(() => {
    positionCapsule();
  }, [positionCapsule, selected, menuOpen]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const observer = new ResizeObserver(positionCapsule);
    track.querySelectorAll('.filter-tab').forEach(tab => observer.observe(tab));
    return () => observer.disconnect();
  }, [positionCapsule]);

  return {
    capsuleRef,
    trackEvents: {
      ref: trackRef,
      onPointerOver(event: PointerEvent<HTMLDivElement>) {
        const tab = (event.target as Element).closest<HTMLElement>('.filter-tab');
        // Keep the current target while the pointer crosses space between buttons.
        if (event.pointerType === 'touch' || !tab || tab === hoveredRef.current) return;
        const capsule = capsuleRef.current;
        const lastHoverTime = lastHoverTimeRef.current;
        if (capsule && lastHoverTime !== null && event.timeStamp - lastHoverTime < 120) {
          const current = capsule.getBoundingClientRect();
          const next = tab.getBoundingClientRect();
          // Use the painted position to keep direction changes continuous.
          const direction = next.left + next.width / 2 < current.left + current.width / 2 ? 'left' : 'right';
          capsule.setAttribute('data-sweep', direction);
        } else {
          capsule?.removeAttribute('data-sweep');
        }
        lastHoverTimeRef.current = event.timeStamp;
        hoveredRef.current = tab;
        positionCapsule();
      },
      onPointerDown(event: PointerEvent<HTMLDivElement>) {
        if (event.pointerType === 'touch') clearHover();
      },
      onPointerLeave: clearHover,
      onPointerCancel: clearHover,
      onFocus(event: FocusEvent<HTMLDivElement>) {
        if (event.target.matches(':focus-visible')) clearHover();
      },
      onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        if (event.key === 'Enter' || event.key === ' ') clearHover();
      },
      onBlur: () => requestAnimationFrame(positionCapsule),
    },
  };
}

export function FloatingTabs({ label, children, selected, menuOpen, onScroll }: {
  label: string;
  children: ReactNode;
  selected: string;
  menuOpen?: boolean;
  onScroll?: () => void;
}) {
  const { capsuleRef, trackEvents } = useFilterCapsule(selected, menuOpen);

  return (
    <ScrollableTabs className={styles.tabs} onScroll={onScroll}>
      <div
        role="group"
        aria-label={label}
        className="relative isolate flex w-max items-center px-1 py-px"
        {...trackEvents}
      >
        <span ref={capsuleRef} aria-hidden="true" className={filterCapsuleClass} />
        {children}
      </div>
    </ScrollableTabs>
  );
}

export function FilterTabs({ label, items, selected }: {
  label: string;
  items: FilterTabItem[];
  selected: string;
}) {
  return (
    <FloatingTabs label={label} selected={selected}>
      {items.map(({ id, label, count, onSelect }) => (
        <button
          key={id}
          type="button"
          onClick={onSelect}
          aria-pressed={selected === id}
          className="filter-tab"
        >
          {label} <span className="filter-tab-count">{count}</span>
        </button>
      ))}
    </FloatingTabs>
  );
}
