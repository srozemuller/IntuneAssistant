// Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterRowsBySearchTerm } from './tableSearch.ts';

// Invented assignment rows: the row holds the assignment filter only as an id; its name is looked up (#603).
const FILTERS: Record<string, string> = { 'f-1': 'E2E Corporate laptops' };
const rows = [
    { resourceName: 'Baseline A', targetName: 'Group north', filterId: 'f-1' },
    { resourceName: 'Baseline B', targetName: 'Group south', filterId: null },
];
const filterName = (row: Record<string, unknown>) => [row.filterId ? FILTERS[String(row.filterId)] : 'None'];

test('an empty search returns every row', () => {
    assert.equal(filterRowsBySearchTerm(rows, '   ', undefined, filterName).length, 2);
});

test('the row values are searched as before', () => {
    assert.deepEqual(filterRowsBySearchTerm(rows, 'south').map(r => r.resourceName), ['Baseline B']);
});

test('without extraValues a looked-up name is not found', () => {
    assert.equal(filterRowsBySearchTerm(rows, 'laptops').length, 0);
});

test('extraValues makes a looked-up name searchable, the way the old filter card search found it', () => {
    assert.deepEqual(filterRowsBySearchTerm(rows, 'laptops', undefined, filterName).map(r => r.resourceName), ['Baseline A']);
});

test('tokens and "!" exclusion also apply to the extra values', () => {
    assert.deepEqual(filterRowsBySearchTerm(rows, 'baseline !laptops', undefined, filterName).map(r => r.resourceName), ['Baseline B']);
    assert.deepEqual(filterRowsBySearchTerm(rows, 'north corporate', undefined, filterName).map(r => r.resourceName), ['Baseline A']);
});
