// Run with `npm test`.
// The Filter overview of the Filter assignments page (#1487): the number of assignments per filter, include and exclude apart, and its
// export. All data is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    countFilterUsage,
    buildAssignmentFilterUsageRows,
    assignmentFilterUsageExportColumns,
    assignmentFilterUsageExportData,
    filterUsageRowsForPlatforms,
    filterUsagePlatformOptions,
    formatFilterLastModified,
    FILTER_USAGE_COLUMNS,
    FILTER_USAGE_SEARCH_EXCLUDE_KEYS,
    type FilterUsageFilter,
    type FilterUsageAssignment,
} from './assignmentFilterUsage.ts';
import { filterRowsBySearchTerm } from './tableSearch.ts';

const FILTER_A = '00000000-0000-0000-0000-0000000014a1';
const FILTER_B = '00000000-0000-0000-0000-0000000014a2';
const FILTER_C = '00000000-0000-0000-0000-0000000014a3';

const filters: FilterUsageFilter[] = [
    {
        id: FILTER_B,
        displayName: 'E2E iOS personal',
        description: 'Personal iPhones of contoso.example',
        platform: 'iOS',
        rule: '(device.deviceOwnership -eq "Personal")',
        assignmentFilterManagementType: 'devices',
        lastModifiedDateTime: '2026-10-02T08:00:00Z',
    },
    {
        id: FILTER_A,
        displayName: 'E2E Windows corporate',
        description: 'Company-owned Windows devices',
        platform: 'windows10AndLater',
        rule: '(device.deviceOwnership -eq "Corporate")',
        assignmentFilterManagementType: 'devices',
        lastModifiedDateTime: '2026-11-14T08:00:00Z',
    },
    {
        id: FILTER_C,
        displayName: 'E2E unused kiosk',
        description: null,
        platform: null,
        rule: '(device.enrollmentProfileName -eq "Kiosk")',
        assignmentFilterManagementType: null,
        lastModifiedDateTime: null,
    },
];

const usage = (assignments: FilterUsageAssignment[], id: string) => countFilterUsage(assignments).get(id) ?? { include: 0, exclude: 0 };

test('countFilterUsage counts include and exclude apart', () => {
    const assignments: FilterUsageAssignment[] = [
        { filterId: FILTER_A, filterType: 'Include' },
        { filterId: FILTER_A, filterType: 'Include' },
        { filterId: FILTER_A, filterType: 'Exclude' },
        { filterId: FILTER_B, filterType: 'include' },
    ];
    assert.deepEqual(usage(assignments, FILTER_A), { include: 2, exclude: 1 });
    assert.deepEqual(usage(assignments, FILTER_B), { include: 1, exclude: 0 });
});

test('an unused filter counts 0 and 0', () => {
    const rows = buildAssignmentFilterUsageRows(filters, [{ filterId: FILTER_A, filterType: 'Include' }]);
    const unused = rows.find(row => row.id === FILTER_C);
    assert.ok(unused);
    assert.equal(unused.includeCount, 0);
    assert.equal(unused.excludeCount, 0);
});

test('an assignment without a filter counts for no filter', () => {
    const assignments: FilterUsageAssignment[] = [
        { filterId: null, filterType: 'Include' },
        { filterId: '', filterType: 'Include' },
        { filterId: 'None', filterType: 'None' },
        { filterId: '00000000-0000-0000-0000-000000000000', filterType: 'Include' },
        { filterId: FILTER_A, filterType: 'none' },
        { filterId: FILTER_A, filterType: 'None' },
        { filterType: 'Include' },
        {},
    ];
    const counts = countFilterUsage(assignments);
    assert.equal(counts.size, 0, `no filter is counted, got ${JSON.stringify([...counts])}`);
    const rows = buildAssignmentFilterUsageRows(filters, assignments);
    assert.ok(rows.every(row => row.includeCount === 0 && row.excludeCount === 0));
});

test('an assignment counts for its filter whatever the case of its filter id and filter type', () => {
    const assignments: FilterUsageAssignment[] = [
        { filterId: FILTER_A.toUpperCase(), filterType: 'Include' },
        { filterId: FILTER_A, filterType: 'include' },
        { filterId: ` ${FILTER_A} `, filterType: 'INCLUDE' },
        { filterId: FILTER_A.toUpperCase(), filterType: 'Exclude' },
        { filterId: FILTER_A, filterType: 'EXCLUDE' },
    ];
    const rows = buildAssignmentFilterUsageRows([{ ...filters[1], id: FILTER_A.toUpperCase() }], assignments);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].includeCount, 3);
    assert.equal(rows[0].excludeCount, 2);
});

test('buildAssignmentFilterUsageRows gives one row per filter with every column, sorted by name', () => {
    const rows = buildAssignmentFilterUsageRows(filters, [
        { filterId: FILTER_A, filterType: 'Include' },
        { filterId: FILTER_A, filterType: 'Include' },
        { filterId: FILTER_A, filterType: 'Exclude' },
    ]);
    assert.deepEqual(rows.map(row => row.displayName), ['E2E iOS personal', 'E2E unused kiosk', 'E2E Windows corporate']);
    assert.deepEqual(rows[2], {
        id: FILTER_A,
        displayName: 'E2E Windows corporate',
        description: 'Company-owned Windows devices',
        platform: 'windows10AndLater',
        rule: '(device.deviceOwnership -eq "Corporate")',
        managementType: 'devices',
        lastModifiedDateTime: '2026-11-14T08:00:00Z',
        includeCount: 2,
        excludeCount: 1,
    });
    assert.deepEqual(rows[1], {
        id: FILTER_C,
        displayName: 'E2E unused kiosk',
        description: '',
        platform: 'All',
        rule: '(device.enrollmentProfileName -eq "Kiosk")',
        managementType: 'Devices',
        lastModifiedDateTime: '',
        includeCount: 0,
        excludeCount: 0,
    });
    assert.deepEqual(Object.keys(rows[0]).sort(), [...FILTER_USAGE_COLUMNS.map(c => c.key), 'id'].sort());
});

test("the export columns are the view's columns, and a count of 0 is written as 0", () => {
    const columns = assignmentFilterUsageExportColumns();
    assert.deepEqual(columns.map(c => c.label), FILTER_USAGE_COLUMNS.map(c => c.label));
    assert.deepEqual(columns.map(c => c.label), [
        'Filter', 'Description', 'Platform', 'Rule', 'Management type', 'Last modified', 'Include assignments', 'Exclude assignments',
    ]);
    assert.equal(columns.reduce((sum, c) => sum + c.width, 0), 180);

    const [row] = buildAssignmentFilterUsageRows([filters[2]], []);
    const cells = columns.map(c => c.getValue(row));
    assert.deepEqual(cells, ['E2E unused kiosk', '', 'All', '(device.enrollmentProfileName -eq "Kiosk")', 'Devices', '', '0', '0']);

    const [used] = buildAssignmentFilterUsageRows([filters[1]], [{ filterId: FILTER_A, filterType: 'Include' }]);
    const usedCells = columns.map(c => c.getValue(used));
    assert.equal(usedCells[5], formatFilterLastModified('2026-11-14T08:00:00Z'));
    assert.notEqual(usedCells[5], '');
    assert.deepEqual(usedCells.slice(6), ['1', '0']);
});

test('a rule or description with a line break is exported on one line', () => {
    const [row] = buildAssignmentFilterUsageRows([{
        id: FILTER_A,
        displayName: 'E2E\nmultiline',
        description: 'first line\r\nsecond line',
        rule: '(device.osVersion -startsWith "10.0")\nand\r(device.model -eq "Contoso")',
    }], []);
    const cells = assignmentFilterUsageExportColumns().map(c => c.getValue(row));
    assert.ok(cells.every(cell => !/[\r\n]/.test(cell)));
    assert.equal(cells[0], 'E2E multiline');
    assert.equal(cells[1], 'first line second line');
    assert.equal(cells[3], '(device.osVersion -startsWith "10.0") and (device.model -eq "Contoso")');
});

test('the export data is named assignment-filters and counts filters in use and not used', () => {
    const rows = buildAssignmentFilterUsageRows(filters, [
        { filterId: FILTER_A, filterType: 'Include' },
        { filterId: FILTER_B, filterType: 'Exclude' },
    ]);
    const data = assignmentFilterUsageExportData(rows);
    assert.equal(data.filename, 'assignment-filters');
    assert.equal(data.title, 'Assignment Filters');
    assert.equal(data.data, rows);
    assert.deepEqual(data.stats, [
        { label: 'Filters', value: 3 },
        { label: 'In use', value: 2 },
        { label: 'Not used', value: 1 },
    ]);
});

test('the search finds a word of the name, description, rule or id, and not a count or a platform', () => {
    const rows = buildAssignmentFilterUsageRows(filters, Array.from({ length: 7 }, () => ({ filterId: FILTER_A, filterType: 'Include' })));
    assert.equal(rows.find(row => row.id === FILTER_A)?.includeCount, 7);
    const search = (term: string) => filterRowsBySearchTerm(rows, term, FILTER_USAGE_SEARCH_EXCLUDE_KEYS).map(row => row.id);
    assert.deepEqual(search('corporate'), [FILTER_A]);
    assert.deepEqual(search('iphones'), [FILTER_B]);
    assert.deepEqual(search('enrollmentProfileName'), [FILTER_C]);
    assert.deepEqual(search('0000000014a2'), [FILTER_B]);
    assert.deepEqual(search('windows10AndLater'), []);
    assert.deepEqual(search('Devices'), [FILTER_A], 'only the description of filter A holds the word, not the management type');
    assert.deepEqual(search('7'), [], 'a count is never searched');
});

test('filterUsageRowsForPlatforms keeps all rows without a platform and only the chosen platforms otherwise', () => {
    const rows = buildAssignmentFilterUsageRows(filters, []);
    assert.equal(filterUsageRowsForPlatforms(rows, []), rows);
    assert.deepEqual(filterUsageRowsForPlatforms(rows, ['iOS']).map(row => row.id), [FILTER_B]);
    assert.deepEqual(filterUsageRowsForPlatforms(rows, ['iOS', 'All']).map(row => row.id), [FILTER_B, FILTER_C]);
    assert.deepEqual(filterUsagePlatformOptions(rows).map(option => option.value), ['All', 'iOS', 'windows10AndLater']);
});
