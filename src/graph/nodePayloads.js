import { applyStorageConfig, normalizeStorageConfig } from './storage';
import { isContainerClass } from './nodeKinds';

// machine_node rows carry their tier through machine_version (Mk.1 < Mk.2 ...).
const tierRank = (node) => (node.machine_version && node.machine_version.rank) || 0;
const byTierRank = (a, b) => tierRank(a) - tierRank(b);

// addNode payload for a recipe-based machine node.
export function buildRecipeNodePayload(recipe, tables) {
    const machineNodes = tables.machine_node
        .slice()
        .sort(byTierRank);
    const upgrades = machineNodes.filter(
        (node) => node.machine_class.id === recipe.machine_class.id,
    );
    const instance = upgrades[0];

    return {
        data: { recipe },
        machine: recipe.machine_class,
        allowedIn: recipe.inputs.map((dict) => dict.item.id),
        allowedOut: [
            recipe.item.id,
            ...(recipe.byproducts || []).map((b) => b.item.id),
        ],
        instance,
        upgradeTypes: upgrades,
    };
}

// addNode payload for a miner/extractor (spring row placed at a chosen purity).
export function buildMinerNodePayload(spring, purityName, tables) {
    const machineNodes = tables.machine_node
        .slice()
        .sort(byTierRank);
    const upgrades = machineNodes.filter(
        (node) => node.machine_class.id === spring.machine_class.id,
    );
    const instance = upgrades[0];
    const purity = spring.purities.find((p) => p.name === purityName);

    return {
        data: {
            machine: spring,
            node: purity,
            recipe: spring,
            purity: purity.name,
        },
        machine: spring.machine_class,
        allowedIn: [],
        allowedOut: [spring.item.id],
        instance,
        upgradeTypes: upgrades,
    };
}

// addNode payload for a splitter/merger (placed directly, no purity/recipe choice).
export function buildLogisticNodePayload(machineNode, tables) {
    const machineNodes = tables.machine_node
        .slice()
        .sort(byTierRank);
    const upgrades = machineNodes.filter(
        (node) =>
            node.machine_class.id === machineNode.machine_class.id &&
            node.name === machineNode.name,
    );

    return {
        data: { recipe: machineNode },
        machine: machineNode.machine_class,
        allowedIn: [],
        allowedOut: [],
        instance: upgrades[0],
        upgradeTypes: upgrades,
    };
}

// Storage node (Logistics menu): a Container machine holding one item type,
// used either as a sink (shows items/min flowing in) or as a source (emits
// an item at a configurable rate). See ./storage.js.
export function buildStorageNodePayload(tables, config = {}, instanceId = null) {
    const upgrades = tables.machine_node
        .filter((node) => isContainerClass(node.machine_class))
        .sort(byTierRank);
    const instance =
        (instanceId != null && upgrades.find((node) => node.id === instanceId)) ||
        upgrades[0];

    const node = {
        data: { storage: true },
        machine: instance.machine_class,
        allowedIn: [],
        allowedOut: [],
        instance,
        upgradeTypes: upgrades,
        storage: normalizeStorageConfig(config),
    };
    return applyStorageConfig(node, tables.item);
}
