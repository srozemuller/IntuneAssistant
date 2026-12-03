// Run with `npm test`. IntuneAssistant.Backend#1440: saveSessionHarvest says whether browser storage kept the harvest (the
// browse page shows a note when it did not), and refused harvests of two tenants stay apart.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { loadSessionHarvest, saveSessionHarvest, type UsageHarvestResult } from './settingsUsage.ts';

class FakeSessionStorage {
    items = new Map<string, string>();
    refuseWrites = false;

    getItem(key: string) { return this.items.has(key) ? this.items.get(key)! : null; }
    setItem(key: string, value: string) {
        if (this.refuseWrites) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        this.items.set(key, String(value));
    }
    removeItem(key: string) { this.items.delete(key); }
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

function harvest(tenantId: string, policyName: string): UsageHarvestResult {
    const definitionId = 'device_vendor_msft_policy_config_example_alpha';
    return {
        summary: {
            tenantId, harvestedAt: '2026-01-05T10:00:00Z', durationMs: 900, policyCount: 1, settingCount: 1,
            usageCount: 1, failedPolicyCount: 0, isHarvesting: false, startedBy: null,
        },
        policyCountsByDefinition: { [definitionId]: 1 },
        usageByDefinition: {
            [definitionId]: [{
                policyId: 'policy-0001', policyName, policyType: 'configurationPolicy', templateFamily: null,
                platforms: ['windows10'], technologies: ['mdm'],
                values: [{ valueSummary: 'Enabled', parentDefinitionId: null, depth: 0 }],
                isAssigned: false, assignments: [],
            }],
        },
        impact: {
            harvestedAt: '2026-01-05T10:00:00Z', hasDeviceOsCounts: false, deviceOsCountsError: null,
            devicesTotal: 0, countsByRule: {}, findings: [],
        },
    };
}

test('saving says whether browser storage kept the harvest', () => {
    assert.equal(saveSessionHarvest('outcome-stored', harvest('outcome-stored', 'Example policy one')), true);
    storage.refuseWrites = true;
    assert.equal(saveSessionHarvest('outcome-refused', harvest('outcome-refused', 'Example policy one')), false);
});

test('two refused harvests of two tenants stay apart', () => {
    storage.refuseWrites = true;
    const a = harvest('tenant-a', 'Example policy of tenant A');
    const b = harvest('tenant-b', 'Example policy of tenant B');
    saveSessionHarvest('tenant-a', a);
    saveSessionHarvest('tenant-b', b);
    assert.deepEqual(loadSessionHarvest('tenant-a'), a);
    assert.deepEqual(loadSessionHarvest('tenant-b'), b);
});
