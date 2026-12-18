import { buildRecipeNodePayload, buildMinerNodePayload, buildLogisticNodePayload, buildStorageNodePayload } from './nodePayloads';
import { isLogistic } from './nodeKinds';
import { rowById } from './tableIndex';
import { round2 } from './util';

const round = (n) => (n == null ? null : round2(n));

export function serializeGraphForShare(graphData) {
    const nodes = graphData.nodes.map(node => {
        const base = {
            id: node.id,
            x: round(node.x),
            y: round(node.y),
            fx: round(node.fx),
            fy: round(node.fy),
            overclock: node.overclock,
            instanceId: node.instance ? node.instance.id : null,
            transportType: node.transportType || null,
        };

        if (node.storage) {
            return {
                ...base,
                kind: 'storage',
                mode: node.storage.mode,
                itemId: node.storage.itemId ?? null,
                rate: node.storage.rate,
            };
        }
        if (node.data && node.data.node) {
            return { ...base, kind: 'miner', springId: node.data.recipe.id, purity: node.data.purity };
        }
        if (isLogistic(node)) {
            return { ...base, kind: 'logistic', nodeId: node.data.recipe.id };
        }
        if (node.data && node.data.recipe) {
            return { ...base, kind: 'recipe', recipeId: node.data.recipe.id };
        }

        return { ...base, kind: 'raw', raw: node };
    });

    const links = graphData.links.map(link => ({
        sourceId: link.source.id,
        targetId: link.target.id,
        instanceId: link.instance ? link.instance.id : null,
        carriesItem: link.carriesItem ?? null,
    }));

    return { nodes, links };
}

export function deserializeGraphFromShare(compact, tables) {
    const nodeById = new Map();

    const nodes = compact.nodes.map(entry => {
        let node;
        if (entry.kind === 'storage') {
            node = buildStorageNodePayload(
                tables,
                { mode: entry.mode, itemId: entry.itemId, rate: entry.rate },
                entry.instanceId,
            );
        } else if (entry.kind === 'miner') {
            const spring = rowById(tables.spring, entry.springId);
            node = buildMinerNodePayload(spring, entry.purity, tables);
        } else if (entry.kind === 'logistic') {
            const machineNode = rowById(tables.machine_node, entry.nodeId);
            node = buildLogisticNodePayload(machineNode, tables);
        } else if (entry.kind === 'recipe') {
            const recipe = rowById(tables.recipe, entry.recipeId);
            node = buildRecipeNodePayload(recipe, tables);
        } else {
            node = entry.raw;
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

        if (entry.instanceId != null && node.upgradeTypes) {
            node.instance = node.upgradeTypes.find(u => u.id === entry.instanceId) || node.instance;
        }

        nodeById.set(node.id, node);
        return node;
    });

    const pathTypes = tables.path_type.slice().sort((a, b) => a.rank - b.rank).filter(p => p.rank >= 0);
    const defaultPathType = pathTypes[0];

    const links = compact.links.map(entry => {
        const found = entry.instanceId != null ? pathTypes.find(p => p.id === entry.instanceId) : null;
        const instance = found || defaultPathType;
        const upgradeTypes = pathTypes.filter(
            p => p.transport_type === instance.transport_type,
        );
        return {
            source: nodeById.get(entry.sourceId),
            target: nodeById.get(entry.targetId),
            instance,
            upgradeTypes: upgradeTypes.length ? upgradeTypes : pathTypes,
            carriesItem: entry.carriesItem ?? null,
        };
    });

    return { nodes, links };
}
