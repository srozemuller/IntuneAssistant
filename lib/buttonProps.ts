import type { KeyboardEvent, SyntheticEvent } from 'react';

/** Marks an area inside a clickable row whose clicks must not toggle the row (a link, a value to select and copy). */
export const NO_TOGGLE = { 'data-no-toggle': '' } as const;

/** True when the event started inside a {@link NO_TOGGLE} area of the element that handles it. */
export function fromNoToggleArea(e: SyntheticEvent): boolean {
    const target = e.target as Element | null;
    const area = target?.closest?.('[data-no-toggle]');
    return !!area && (e.currentTarget as Element).contains(area);
}

/**
 * The props that let a row or panel that is not a native button act as one: it takes focus, a click activates it, and
 * Enter or Space activates it when the row itself has focus. A click inside a {@link NO_TOGGLE} area does nothing.
 */
export function buttonProps(onActivate: () => void) {
    return {
        role: 'button' as const,
        tabIndex: 0,
        onClick: (e: SyntheticEvent) => {
            if (!fromNoToggleArea(e)) onActivate();
        },
        onKeyDown: (e: KeyboardEvent) => {
            if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
            e.preventDefault();
            onActivate();
        },
    };
}
