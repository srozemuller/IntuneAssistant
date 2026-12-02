// Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buttonProps, fromNoToggleArea } from './buttonProps.ts';

/** A minimal element: closest() walks up the parents, contains() checks the chain. */
function el(attrs: Record<string, string> = {}, parent: FakeEl | null = null): FakeEl {
    const node: FakeEl = {
        parent,
        attrs,
        closest(selector: string) {
            const name = selector.slice(1, -1);
            for (let n: FakeEl | null = node; n; n = n.parent) if (name in n.attrs) return n;
            return null;
        },
        contains(other: FakeEl) {
            for (let n: FakeEl | null = other; n; n = n.parent) if (n === node) return true;
            return false;
        },
    };
    return node;
}
type FakeEl = { parent: FakeEl | null; attrs: Record<string, string>; closest(s: string): FakeEl | null; contains(o: FakeEl): boolean };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const event = (target: FakeEl, currentTarget: FakeEl, key?: string): any => ({ target, currentTarget, key, preventDefault() { this.prevented = true; } });

test('a click on the row activates it', () => {
    let count = 0;
    const row = el();
    buttonProps(() => count++).onClick(event(el({}, row), row));
    assert.equal(count, 1);
});

test('a click inside a no-toggle area of the row does not activate it', () => {
    let count = 0;
    const row = el();
    const area = el({ 'data-no-toggle': '' }, row);
    buttonProps(() => count++).onClick(event(el({}, area), row));
    assert.equal(count, 0);
});

test('a no-toggle area outside the row does not stop the row', () => {
    const outer = el({ 'data-no-toggle': '' });
    const row = el({}, outer);
    assert.equal(fromNoToggleArea(event(el({}, row), row)), false);
});

test('Enter and Space on the focused row activate it, other keys do not', () => {
    let count = 0;
    const row = el();
    const props = buttonProps(() => count++);
    const enter = event(row, row, 'Enter');
    props.onKeyDown(enter);
    props.onKeyDown(event(row, row, ' '));
    props.onKeyDown(event(row, row, 'a'));
    assert.equal(count, 2);
    assert.equal(enter.prevented, true);
});

test('a key pressed in a control inside the row does not activate the row', () => {
    let count = 0;
    const row = el();
    buttonProps(() => count++).onKeyDown(event(el({}, row), row, 'Enter'));
    assert.equal(count, 0);
});

test('the row is focusable and says it is a button', () => {
    const props = buttonProps(() => undefined);
    assert.equal(props.role, 'button');
    assert.equal(props.tabIndex, 0);
});
