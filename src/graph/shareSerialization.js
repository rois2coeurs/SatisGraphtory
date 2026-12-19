// Compact form of a graph, used by saves (share links, autosaves), undo
// history and the clipboard.
//
// Since format 0.03 table rows are referenced by their stable `key` (the
// game ClassName, see tools/README.md), so regenerating the data cannot remap
// a save to other rows:
//   node: { id, x, y, fx, fy, overclock, instanceKey, transportType, kind, ... }
//     kind 'recipe'   recipeKey
//     kind 'miner'    springKey, purity (purity name)
//     kind 'logistic' nodeKey (machine_node)
//     kind 'storage'  mode, itemKey, rate
//     kind 'raw'      raw (a whole node object, from legacy 0.01 documents)
//     instanceKey: machine_node key of the node's tier
//   link: { sourceId, targetId, instanceKey (path_type key), carriesItemKey }
//
// Format 0.02 stored positional ids instead (recipeId, springId, nodeId,
// itemId, instanceId, carriesItem); migrateCompactFromIds converts it.
import { buildRecipeNodePayload, buildMinerNodePayload, buildLogisticNodePayload, buildStorageNodePayload } from './nodePayloads';
import { isLogistic } from './nodeKinds';
import { rowById, rowByKey } from './tableIndex';
import { round2 } from './util';

const round = (n) => (n == null ? null : round2(n));

// Key of `row` in `table`. Rows embedded by legacy documents have no key:
// they are matched by id, which is what reloading them used to do.
const keyOf = (table, row) => {
    if (!row) return null;
    if (row.key != null) return row.key;
    const current = rowById(table, row.id);
    return current ? current.key : null;
};

const keyOfId = (table, id) => {
    if (id == null) return null;
    const row = rowById(table, id);
    return row ? row.key : null;
};

export function serializeGraphForShare(graphData, tables) {
    const nodes = graphData.nodes.map(node => {
        const base = {
            id: node.id,
            x: round(node.x),
            y: round(node.y),
            fx: round(node.fx),
            fy: round(node.fy),
            overclock: node.overclock,
            instanceKey: keyOf(tables.machine_node, node.instance),
            transportType: node.transportType || null,
        };

        if (node.storage) {
            return {
                ...base,
                kind: 'storage',
                mode: node.storage.mode,
                itemKey: keyOfId(tables.item, node.storage.itemId),
                rate: node.storage.rate,
            };
        }
        if (node.data && node.data.node) {
            return { ...base, kind: 'miner', springKey: keyOf(tables.spring, node.data.recipe), purity: node.data.purity };
        }
        if (isLogistic(node)) {
            return { ...base, kind: 'logistic', nodeKey: keyOf(tables.machine_node, node.data.recipe) };
        }
        if (node.data && node.data.recipe) {
            return { ...base, kind: 'recipe', recipeKey: keyOf(tables.recipe, node.data.recipe) };
        }

        return { ...base, kind: 'raw', raw: node };
    });

    const links = graphData.links.map(link => ({
        sourceId: link.source.id,
        targetId: link.target.id,
        instanceKey: keyOf(tables.path_type, link.instance),
        carriesItemKey: keyOfId(tables.item, link.carriesItem),
    }));

    return { nodes, links };
}

// Format 0.02 compact graph (positional ids) -> current compact form. An id
// that matches no row becomes an unknown key: the node is then skipped (and
// reported) by deserializeGraphFromShare.
export function migrateCompactFromIds(compact, tables) {
    const missing = (id) => (id == null ? null : `#${id}`);
    const toKey = (table, id) => keyOfId(table, id) ?? missing(id);

    const nodes = compact.nodes.map(entry => {
        const { instanceId, recipeId, springId, nodeId, itemId, ...rest } = entry;
        const node = { ...rest, instanceKey: keyOfId(tables.machine_node, instanceId) };
        if (entry.kind === 'storage') node.itemKey = toKey(tables.item, itemId);
        else if (entry.kind === 'miner') node.springKey = toKey(tables.spring, springId);
        else if (entry.kind === 'logistic') node.nodeKey = toKey(tables.machine_node, nodeId);
        else if (entry.kind === 'recipe') node.recipeKey = toKey(tables.recipe, recipeId);
        return node;
    });

    const links = compact.links.map(entry => ({
        sourceId: entry.sourceId,
        targetId: entry.targetId,
        instanceKey: keyOfId(tables.path_type, entry.instanceId),
        carriesItemKey: keyOfId(tables.item, entry.carriesItem),
    }));

    return { nodes, links };
}

// Payload of one compact node, or a string saying why it can't be rebuilt.
function buildNode(entry, tables) {
    if (entry.kind === 'storage') {
        let itemId = null;
        if (entry.itemKey != null) {
            const item = rowByKey(tables.item, entry.itemKey);
            if (!item) return `unknown item "${entry.itemKey}"`;
            itemId = item.id;
        }
        const instance = rowByKey(tables.machine_node, entry.instanceKey);
        return buildStorageNodePayload(
            tables,
            { mode: entry.mode, itemId, rate: entry.rate },
            instance ? instance.id : null,
        );
    }
    if (entry.kind === 'miner') {
        const spring = rowByKey(tables.spring, entry.springKey);
        if (!spring) return `unknown resource node "${entry.springKey}"`;
        if (!spring.purities.some(p => p.name === entry.purity)) {
            return `unknown purity "${entry.purity}"`;
        }
        return buildMinerNodePayload(spring, entry.purity, tables);
    }
    if (entry.kind === 'logistic') {
        const machineNode = rowByKey(tables.machine_node, entry.nodeKey);
        if (!machineNode) return `unknown logistic building "${entry.nodeKey}"`;
        return buildLogisticNodePayload(machineNode, tables);
    }
    if (entry.kind === 'recipe') {
        const recipe = rowByKey(tables.recipe, entry.recipeKey);
        if (!recipe) return `unknown recipe "${entry.recipeKey}"`;
        return buildRecipeNodePayload(recipe, tables);
    }
    if (entry.raw) return entry.raw;
    return `unknown node kind "${entry.kind}"`;
}

// Compact graph -> { nodes, links, problems }. Nodes whose rows can't be
// found are skipped, with the links touching them; `problems` lists what was
// skipped (empty when everything loaded).
export function deserializeGraphFromShare(compact, tables) {
    const nodeById = new Map();
    const problems = [];

    const nodes = [];
    compact.nodes.forEach(entry => {
        const node = buildNode(entry, tables);
        if (typeof node === 'string') {
            problems.push(`node ${entry.id}: ${node}`);
            return;
        }

        node.id = entry.id;
        node.x = entry.x;
        node.y = entry.y;
        node.fx = entry.fx;
        node.fy = entry.fy;
        node.overclock = entry.overclock;
        if (entry.transportType) {
            node.transportType = entry.transportType;
        }

        if (entry.instanceKey != null && node.upgradeTypes) {
            node.instance = node.upgradeTypes.find(u => u.key === entry.instanceKey) || node.instance;
        }

        nodeById.set(node.id, node);
        nodes.push(node);
    });

    const pathTypes = tables.path_type.slice().sort((a, b) => a.rank - b.rank).filter(p => p.rank >= 0);
    const defaultPathType = pathTypes[0];

    const links = [];
    compact.links.forEach(entry => {
        const source = nodeById.get(entry.sourceId);
        const target = nodeById.get(entry.targetId);
        if (!source || !target) {
            problems.push(`link ${entry.sourceId}->${entry.targetId}: missing node`);
            return;
        }
        const found = entry.instanceKey != null ? pathTypes.find(p => p.key === entry.instanceKey) : null;
        const instance = found || defaultPathType;
        const upgradeTypes = pathTypes.filter(
            p => p.transport_type === instance.transport_type,
        );
        let carriesItem = null;
        if (entry.carriesItemKey != null) {
            const item = rowByKey(tables.item, entry.carriesItemKey);
            if (item) carriesItem = item.id;
            else problems.push(`link ${entry.sourceId}->${entry.targetId}: unknown item "${entry.carriesItemKey}"`);
        }
        links.push({
            source,
            target,
            instance,
            upgradeTypes: upgradeTypes.length ? upgradeTypes : pathTypes,
            carriesItem,
        });
    });

    return { nodes, links, problems };
}
