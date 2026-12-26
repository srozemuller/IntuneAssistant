// Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    APP_ASSIGNMENT_SETTING_COLUMNS,
    appAssignmentSettingCell,
    appAssignmentSettingExportColumns,
    appAssignmentSettingsFilterValue,
    holdsAppSettings,
} from './appAssignmentSettings.ts';
import { filterRowsBySearchTerm } from './tableSearch.ts';

const columns = APP_ASSIGNMENT_SETTING_COLUMNS.map(c => c.key);

const defaultSettings = {
    deadline: 'As soon as possible',
    restart: 'Disabled',
    notifications: 'Show all toast notifications',
    deliveryOptimization: 'Content download in background',
    items: [],
};

const settings = {
    settingsType: 'win32LobAppAssignmentSettings',
    summary: '',
    hasNonDefaultSettings: true,
    deadline: 'Default',
    restart: 'Grace 1440 min',
    notifications: 'Restarts only',
    deliveryOptimization: null,
    items: [],
};

const unsupported = {
    ...settings,
    settingsType: 'unsupported:#microsoft.graph.futureAppAssignmentSettings',
    deadline: 'Unsupported',
    restart: 'Unsupported',
    notifications: 'Unsupported',
    deliveryOptimization: 'Unsupported',
};

const assigned = { isAssigned: true, isExcluded: false, defaultSettings };

test('no settings reads as the default label in every column, with what it stands for', () => {
    for (const column of columns) {
        assert.deepEqual(appAssignmentSettingCell({ ...assigned, settings: null }, column),
            { text: 'Default', kind: 'default', tooltip: defaultSettings[column] });
        assert.equal(appAssignmentSettingCell({ isAssigned: true }, column).text, 'Default');
    }
});

test('a column at the default keeps its tooltip, a changed one has none, an absent setting is —', () => {
    const row = { ...assigned, settings };
    assert.equal(appAssignmentSettingCell(row, 'deadline').tooltip, 'As soon as possible');
    assert.deepEqual(appAssignmentSettingCell(row, 'restart'), { text: 'Grace 1440 min', kind: 'value' });
    assert.deepEqual(appAssignmentSettingCell(row, 'deliveryOptimization'), { text: '—', kind: 'notApplicable' });
});

test('excluded and not assigned read as —', () => {
    for (const column of columns) {
        assert.equal(appAssignmentSettingCell({ isAssigned: true, isExcluded: true, settings }, column).text, '—');
        assert.equal(appAssignmentSettingCell({ isAssigned: false }, column).text, '—');
    }
});

test('the filter value of every state', () => {
    assert.equal(appAssignmentSettingsFilterValue({ ...assigned, settings }), 'non-default');
    assert.equal(appAssignmentSettingsFilterValue({ ...assigned, settings: unsupported }), 'non-default');
    assert.equal(appAssignmentSettingsFilterValue({ ...assigned, settings: { ...settings, hasNonDefaultSettings: false } }), 'default');
    assert.equal(appAssignmentSettingsFilterValue({ ...assigned, settings: null }), 'default');
    assert.equal(appAssignmentSettingsFilterValue({ isAssigned: true, isExcluded: true, settings }), 'default');
    assert.equal(appAssignmentSettingsFilterValue({ isAssigned: false }), 'default');
});

test('the export columns carry the cell text', () => {
    const row = { ...assigned, settings };
    const exported = appAssignmentSettingExportColumns();
    assert.deepEqual(exported.map(c => c.label), ['Deadline', 'Restart', 'Notifications', 'Delivery optimization']);
    assert.deepEqual(exported.map(c => c.getValue(row)), ['Default', 'Grace 1440 min', 'Restarts only', '—']);
});

test('the table search does not read the app assignment settings, and keeps the settings of other rows', () => {
    const app = { resourceName: 'Contoso VPN Client', settings, defaultSettings };
    assert.equal(filterRowsBySearchTerm([app], 'disabled').length, 0);
    assert.equal(filterRowsBySearchTerm([app], 'grace').length, 0);
    assert.equal(filterRowsBySearchTerm([app], 'contoso').length, 1);
    assert.equal(filterRowsBySearchTerm([{ settings: [{ name: 'Grace' }] }], 'grace').length, 1);
});

test('the columns are left out when no row carries the settings field', () => {
    assert.equal(holdsAppSettings([]), true);
    assert.equal(holdsAppSettings([{ resourceName: 'App', settings: null }]), true);
    assert.equal(holdsAppSettings([{ resourceName: 'App of an older API' }]), false);
    assert.equal(holdsAppSettings([{ resourceType: 'Compliance Policy' }]), false);
});
