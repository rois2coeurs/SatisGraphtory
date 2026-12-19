import { isContainer, isStorageNode } from "./nodeKinds";
import { rowById } from "./tableIndex";

// "Infinite source": a Container with no input that emits the items listed
// in `allowedOut` (quantityPerInfinite of each every timePerInfinite
// seconds). Its allowed inputs are put aside in allowedInClobbered while
// the mode is on.

// The infinite-source mode of `node` can be switched (an unconnected
// Container, or one already in that mode).
export const canToggleInfiniteSource = (node) => {
    if (isStorageNode(node)) return false;
    return (isContainer(node) && node.open_in_slots === 1)
        || (!!node.infiniteSource && node.open_in_slots === 0);
};

// `node` is a machine in infinite-source mode (storage nodes use these
// fields internally but are edited as storage).
export const isInfiniteSource = (node) =>
    !!(node.machine && node.infiniteSource && !isStorageNode(node));

const refreshContainedItems = (node, itemsTable) => {
    node.containedItems = (node.allowedOut || []).map((id) =>
        rowById(itemsTable, id),
    );
};

// Turn the infinite-source mode of `node` on or off.
export function setInfiniteSource(node, enabled, itemsTable) {
    if (enabled) {
        node.allowedInClobbered = node.allowedIn;
        node.allowedIn = [];
        node.infiniteSource = true;
        refreshContainedItems(node, itemsTable);
    } else {
        delete node.infiniteSource;
        delete node.quantityPerInfinite;
        delete node.timePerInfinite;
        node.allowedIn = node.allowedInClobbered;
    }
}

// Patch an infinite source: { itemIds, quantity, time } (each optional).
export function setInfiniteSourceConfig(node, patch, itemsTable) {
    if (patch.itemIds !== undefined) {
        node.allowedOut = patch.itemIds;
        refreshContainedItems(node, itemsTable);
    }
    if (patch.quantity !== undefined) {
        node.quantityPerInfinite = parseInt(patch.quantity, 10) || 0;
    }
    if (patch.time !== undefined) {
        node.timePerInfinite = parseInt(patch.time, 10) || 1;
    }
}
