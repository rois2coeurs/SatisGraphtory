import { applyStorageConfig, normalizeStorageConfig } from './storage';

// Mirrors the addNode payload construction inlined in SidebarButton.jsx's
// onClick handler (recovered-source/src/components/SidebarButton.jsx).
export function buildRecipeNodePayload(recipe, tables) {
    const machineNodes = tables.machine_node
        .slice()
        .sort((a, b) => (a.rank || 0) - (b.rank || 0));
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

// Mirrors InnerNestedSidebarButton.jsx's onClick handler (miners/extractors -
// spring rows placed at a chosen purity).
export function buildMinerNodePayload(spring, purityName, tables) {
    const machineNodes = tables.machine_node
        .slice()
        .sort((a, b) => (a.rank || 0) - (b.rank || 0));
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

// Mirrors the 'Logistic'-key branch of SimpleSidebarButton.jsx's onClick
// handler (splitters/mergers, placed directly with no purity/recipe choice).
export function buildLogisticNodePayload(machineNode, tables) {
    const machineNodes = tables.machine_node
        .slice()
        .sort((a, b) => (a.rank || 0) - (b.rank || 0));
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
        .filter((node) => node.machine_class.name === 'Container')
        .sort(
            (a, b) =>
                ((a.machine_version && a.machine_version.rank) || 0) -
                ((b.machine_version && b.machine_version.rank) || 0),
        );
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
