// Run with `npm test`.
// The export of the Group to Filter Analyzer (#1487): the rows the page shows, with the full membership rule. All data is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    GROUP_FILTER_EXPORT_COLUMNS,
    groupFilterAnalyzerExportColumns,
    groupFilterAnalyzerExportData,
    matchingFiltersText,
} from './groupFilterAnalyzerExport.ts';
import type { GroupFilterAnalysisSummaryDto } from '../types/groupFilterAnalyzer.ts';

const LABELS: Record<string, string> = {
    FullyConvertible: 'Convertible',
    PartialConvertible: 'Partial',
    NoMappableProperties: 'Not Convertible',
};
const label = (value: string) => LABELS[value] ?? value;

const group = (over: Partial<GroupFilterAnalysisSummaryDto>): GroupFilterAnalysisSummaryDto => ({
    groupId: '00000000-0000-0000-0000-0000000014c1',
    groupDisplayName: 'E2E Contoso devices',
    membershipRule: '(device.deviceOwnership -eq "Company")',
    filterConvertibility: 'FullyConvertible',
    mappableProperties: ['deviceOwnership'],
    unmappableProperties: [],
    suggestedFilterRule: '(device.deviceOwnership -eq "Corporate")',
    matchingExistingFilters: [],
    ...over,
});

const cells = (row: GroupFilterAnalysisSummaryDto) =>
    groupFilterAnalyzerExportColumns(label).map(c => c.getValue(row as unknown as Record<string, unknown>));

test('the columns are group name, membership rule, convertibility, mappable and unmappable properties, suggested rule and matching filters', () => {
    const columns = groupFilterAnalyzerExportColumns(label);
    assert.deepEqual(columns.map(c => c.label), [
        'Group name', 'Membership rule', 'Convertibility', 'Mappable properties', 'Unmappable properties', 'Suggested filter rule',
        'Matching existing filters',
    ]);
    assert.deepEqual(columns.map(c => c.key), GROUP_FILTER_EXPORT_COLUMNS.map(c => c.key));
    assert.equal(columns.reduce((sum, c) => sum + c.width, 0), 180);
});

test('the membership rule is written in full, its line breaks as spaces', () => {
    const clause = '(device.deviceModel -eq "Contoso Model 0000")';
    const long = Array.from({ length: 14 }, () => clause).join(' or ');
    assert.ok(long.length >= 600, `the rule is ${long.length} characters`);
    assert.equal(cells(group({ membershipRule: long }))[1], long);

    const broken = '(device.deviceOwnership -eq "Company")\r\nand\n(device.deviceOSType -eq "Windows")';
    assert.equal(cells(group({ membershipRule: broken }))[1], '(device.deviceOwnership -eq "Company") and (device.deviceOSType -eq "Windows")');
});

test('lists are joined into one cell and no matching filter is None', () => {
    const row = group({
        filterConvertibility: 'PartialConvertible',
        mappableProperties: ['deviceOwnership', 'deviceOSType'],
        unmappableProperties: ['deviceCategory', 'devicePhysicalIds'],
        suggestedFilterRule: null,
        matchingExistingFilters: [
            { id: '00000000-0000-0000-0000-0000000014a1', displayName: 'E2E Contoso filter', rule: null, platform: null, matchType: 'Exact' },
            { id: '00000000-0000-0000-0000-0000000014a2', displayName: 'E2E Other filter', rule: null, platform: null, matchType: 'Partial' },
        ],
    });
    const [, , , mappable, unmappable, suggested, matches] = cells(row);
    assert.equal(mappable, 'deviceOwnership, deviceOSType');
    assert.equal(unmappable, 'deviceCategory, devicePhysicalIds');
    assert.equal(suggested, '');
    assert.equal(matches, 'E2E Contoso filter (Exact), E2E Other filter (Partial)');
    assert.ok(cells(row).every(cell => !cell.includes(';')), 'a list is never joined with the CSV separator');

    const none = cells(group({ mappableProperties: [], matchingExistingFilters: [] }));
    assert.equal(none[3], '');
    assert.equal(none[6], 'None');
    assert.equal(matchingFiltersText(undefined), 'None');
});

test('convertibility is written with the label the page gives', () => {
    assert.equal(cells(group({ filterConvertibility: 'FullyConvertible' }))[2], 'Convertible');
    assert.equal(cells(group({ filterConvertibility: 'PartialConvertible' }))[2], 'Partial');
    assert.equal(cells(group({ filterConvertibility: 'NoMappableProperties' }))[2], 'Not Convertible');
});

test('the export data holds exactly the rows it is given, named dynamic-groups-filter-analysis', () => {
    const rows = [
        group({ groupDisplayName: 'E2E A', filterConvertibility: 'FullyConvertible', matchingExistingFilters: [
            { id: '00000000-0000-0000-0000-0000000014a1', displayName: 'E2E Contoso filter', rule: null, platform: null, matchType: 'Exact' },
        ] }),
        group({ groupDisplayName: 'E2E B', filterConvertibility: 'NoMappableProperties' }),
    ];
    const data = groupFilterAnalyzerExportData(rows, label);
    assert.equal(data.filename, 'dynamic-groups-filter-analysis');
    assert.equal(data.title, 'Group to Filter Analyzer');
    assert.equal(data.data.length, 2);
    assert.deepEqual(data.data.map(row => row.groupDisplayName), ['E2E A', 'E2E B']);
    assert.deepEqual(data.stats, [
        { label: 'Dynamic Groups', value: 2 },
        { label: 'Convertible', value: 1 },
        { label: 'Partial', value: 0 },
        { label: 'Not Convertible', value: 1 },
        { label: 'Filter Match Found', value: 1 },
    ]);
    assert.equal(groupFilterAnalyzerExportData([], label).data.length, 0);
});
