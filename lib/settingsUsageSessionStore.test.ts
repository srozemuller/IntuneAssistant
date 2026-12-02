// Run with `npm test`. IntuneAssistant.Backend#1440: a session-only tenant harvest that the browser refuses to keep in
// sessionStorage (quota, private mode, blocked site storage) must still be returned for the rest of
// the page's life, per tenant, and never be shadowed by an older harvest of that tenant.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
    loadSessionHarvest,
    saveSessionHarvest,
    type TenantSettingUsagePolicy,
    type UsageHarvestResult,
} from './settingsUsage.ts';

class FakeSessionStorage {
    items = new Map<string, string>();
    refuseWrites = false;
    blocked = false;

    guard() {
        if (this.blocked) throw new DOMException('Access to storage is not allowed.', 'SecurityError');
    }
    get length() { this.guard(); return this.items.size; }
    getItem(key: string) { this.guard(); return this.items.has(key) ? this.items.get(key)! : null; }
    setItem(key: string, value: string) {
        this.guard();
        if (this.refuseWrites) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        this.items.set(key, String(value));
    }
    removeItem(key: string) { this.guard(); this.items.delete(key); }
    key(index: number) { this.guard(); return [...this.items.keys()][index] ?? null; }
    clear() { this.guard(); this.items.clear(); }
}

const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
let storage: FakeSessionStorage;

beforeEach(() => {
    storage = new FakeSessionStorage();
    Object.defineProperty(globalThis, 'sessionStorage', { value: storage, configurable: true, writable: true });
});

afterEach(() => {
    if (originalDescriptor) Object.defineProperty(globalThis, 'sessionStorage', originalDescriptor);
    else Reflect.deleteProperty(globalThis, 'sessionStorage');
});

const ALPHA = 'device_vendor_msft_policy_config_example_alpha';
const BETA = 'device_vendor_msft_policy_config_example_beta';

function policy(policyId: string, policyName: string): TenantSettingUsagePolicy {
    return {
        policyId,
        policyName,
        policyType: 'configurationPolicy',
        templateFamily: null,
        platforms: ['windows10'],
        technologies: ['mdm'],
        values: [{ valueSummary: 'Enabled', parentDefinitionId: null, depth: 0 }],
        isAssigned: true,
        assignments: [{
            targetType: 'group',
            groupId: 'group-0001',
            groupName: 'Example pilot devices',
            filterId: null,
            filterName: null,
            filterType: null,
        }],
    };
}

function harvest(tenantId: string, harvestedAt: string): UsageHarvestResult {
    return {
        summary: {
            tenantId,
            harvestedAt,
            durationMs: 1200,
            policyCount: 2,
            settingCount: 2,
            usageCount: 2,
            failedPolicyCount: 0,
            isHarvesting: false,
            startedBy: null,
        },
        policyCountsByDefinition: { [ALPHA]: 1, [BETA]: 1 },
        usageByDefinition: {
            [ALPHA]: [policy('policy-0001', 'Example policy one')],
            [BETA]: [policy('policy-0002', 'Example policy two')],
        },
        impact: {
            harvestedAt,
            hasDeviceOsCounts: false,
            deviceOsCountsError: null,
            devicesTotal: 0,
            countsByRule: {},
            findings: [],
        },
    };
}

test('a harvest the browser storage refuses is still returned in this session', () => {
    storage.refuseWrites = true;
    const result = harvest('tenant-a', '2026-01-05T10:00:00Z');
    saveSessionHarvest('tenant-a', result);
    assert.deepEqual(loadSessionHarvest('tenant-a'), result);
});

test('a harvest is still returned when site storage is blocked altogether', () => {
    storage.blocked = true;
    const result = harvest('tenant-b', '2026-01-05T10:00:00Z');
    saveSessionHarvest('tenant-b', result);
    assert.deepEqual(loadSessionHarvest('tenant-b'), result);
});

test('a newer harvest the storage refuses replaces the older stored one', () => {
    const older = harvest('tenant-c', '2026-01-05T10:00:00Z');
    const newer = harvest('tenant-c', '2026-01-06T10:00:00Z');
    saveSessionHarvest('tenant-c', older);
    storage.refuseWrites = true;
    saveSessionHarvest('tenant-c', newer);
    assert.deepEqual(loadSessionHarvest('tenant-c'), newer);
});

test('after a refused write no older harvest of that tenant is left in browser storage', () => {
    saveSessionHarvest('tenant-d', harvest('tenant-d', '2026-01-05T10:00:00Z'));
    storage.refuseWrites = true;
    saveSessionHarvest('tenant-d', harvest('tenant-d', '2026-01-06T10:00:00Z'));
    assert.equal(storage.items.size, 0);
});

test('a refused harvest is kept per tenant', () => {
    storage.refuseWrites = true;
    saveSessionHarvest('tenant-e', harvest('tenant-e', '2026-01-05T10:00:00Z'));
    assert.equal(loadSessionHarvest('tenant-f'), null);
});

test('a harvest stored after a refused one replaces it', () => {
    const older = harvest('tenant-g', '2026-01-05T10:00:00Z');
    const newer = harvest('tenant-g', '2026-01-06T10:00:00Z');
    storage.refuseWrites = true;
    saveSessionHarvest('tenant-g', older);
    storage.refuseWrites = false;
    saveSessionHarvest('tenant-g', newer);
    assert.deepEqual(loadSessionHarvest('tenant-g'), newer);
});

test('with working storage the round trip is unchanged', () => {
    const result = harvest('tenant-h', '2026-01-05T10:00:00Z');
    saveSessionHarvest('tenant-h', result);
    assert.deepEqual(loadSessionHarvest('tenant-h'), result);
    assert.equal(storage.items.size, 1);
});
