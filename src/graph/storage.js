// Storage nodes: a "Container" machine placed from the Logistics menu that
// holds a single item type and acts either as
//  - a sink (output): accepts one item type and shows the total items/min
//    flowing into it, or
//  - a source (input): emits one configurable item at a configurable
//    items/min rate.
//
// The rate calculation re-uses the legacy Container "infiniteSource" fields
// (infiniteSource / quantityPerInfinite / timePerInfinite) that
// analyzeGraph already understands; node.storage is the source of truth
// and everything else is derived from it by applyStorageConfig.
import { isFluidItem } from './fluidItems';
import { removePath } from './edgeActions';

export const STORAGE_MODE_SINK = 'sink';
export const STORAGE_MODE_SOURCE = 'source';

export const DEFAULT_STORAGE_RATE = 60;

export const isStorageNode = (node) => !!(node && node.storage);

export const isStorageSource = (node) =>
    isStorageNode(node) && node.storage.mode === STORAGE_MODE_SOURCE;

export const isStorageSink = (node) =>
    isStorageNode(node) && node.storage.mode !== STORAGE_MODE_SOURCE;

// Item id a sink storage is restricted to, or null when it accepts anything.
export const storageSinkItemId = (node) =>
    isStorageSink(node) && node.storage.itemId != null
        ? node.storage.itemId
        : null;

export const normalizeStorageConfig = (config = {}) => {
    const rate = Number(config.rate);
    return {
        mode:
            config.mode === STORAGE_MODE_SOURCE
                ? STORAGE_MODE_SOURCE
                : STORAGE_MODE_SINK,
        itemId: config.itemId == null ? null : config.itemId,
        rate: Number.isFinite(rate) && rate >= 0 ? rate : DEFAULT_STORAGE_RATE,
    };
};

const isConnected = (node, t) =>
    !!t &&
    ((t.nodeIn && (t.nodeIn[node.id] || []).length > 0) ||
        (t.nodeOut && (t.nodeOut[node.id] || []).length > 0));

// Derive the graph-engine fields of a storage node from node.storage.
// `t` (the graph engine) is optional; when given, a connected node keeps the
// transport type its links committed it to.
export function applyStorageConfig(node, itemsTable, t = null) {
    node.storage = normalizeStorageConfig(node.storage);
    const { mode, itemId, rate } = node.storage;
    const item =
        itemId == null
            ? null
            : (itemsTable || []).find((entry) => entry.id === itemId) || null;

    if (mode === STORAGE_MODE_SOURCE) {
        node.infiniteSource = true;
        node.allowedIn = [];
        node.allowedOut = item ? [item.id] : [];
        // analyzeGraph computes quantity / time * 60 items per minute
        node.quantityPerInfinite = rate;
        node.timePerInfinite = 60;
        node.containedItems = item ? [item] : [];
    } else {
        delete node.infiniteSource;
        delete node.quantityPerInfinite;
        delete node.timePerInfinite;
        delete node.allowedInClobbered;
        node.allowedOut = [];
        if (!isConnected(node, t)) {
            node.allowedIn = [];
            node.containedItems = item ? [item] : [];
        }
    }

    if (item) {
        node.transportType = isFluidItem(item) ? 'pipe' : 'belt';
    } else if (!isConnected(node, t)) {
        delete node.transportType;
    }

    return node;
}

const isPassThrough = (node) =>
    !isStorageNode(node) &&
    (node.machine.name === 'Container' || node.machine.name === 'Logistic');

// Links of `node` that can't survive the given storage config.
function incompatibleLinks(node, config, itemsTable, t) {
    const item =
        config.itemId == null
            ? null
            : (itemsTable || []).find((entry) => entry.id === config.itemId);
    const transport = item ? (isFluidItem(item) ? 'pipe' : 'belt') : null;

    return t.graphData.links.filter((link) => {
        const incoming = link.target.id === node.id;
        const outgoing = link.source.id === node.id;
        if (!incoming && !outgoing) return false;

        // sources have no inputs, sinks have no outputs
        if (config.mode === STORAGE_MODE_SOURCE && incoming) return true;
        if (config.mode === STORAGE_MODE_SINK && outgoing) return true;

        if (!item) return false;

        if (
            transport &&
            link.instance &&
            link.instance.transport_type &&
            link.instance.transport_type !== transport
        ) {
            return true;
        }

        const other = incoming ? link.source : link.target;
        if (isPassThrough(other)) return false;

        if (incoming) {
            if (link.carriesItem != null) return link.carriesItem !== item.id;
            return !(other.allowedOut || []).includes(item.id);
        }
        return !(other.allowedIn || []).includes(item.id);
    });
}

// Change a storage node's mode / item / rate from the UI: drops links that
// no longer make sense, re-derives the node, and redraws the graph.
export function setStorageConfig(t, node, patch) {
    const itemsTable = t.props.parentAccessor.state.recipe.item;
    const next = normalizeStorageConfig({ ...node.storage, ...patch });

    incompatibleLinks(node, next, itemsTable, t).forEach((link) =>
        removePath(link, t),
    );

    node.storage = next;
    applyStorageConfig(node, itemsTable, t);
    t.updateGraphHelper();
}
