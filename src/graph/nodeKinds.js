// Node-kind predicates. One place for the machine-class / machine-node name
// checks that tell recipe machines apart from containers, storages and
// splitters/mergers.
//
// Graph nodes carry their machine_class row as `node.machine` and their
// machine_node row (tier) as `node.instance`; machine_node rows in the
// database carry their class as `row.machine_class`.

export const CONTAINER_CLASS = 'Container';
export const LOGISTIC_CLASS = 'Logistic';
export const SPLITTER_NAME = 'Splitter';
export const MERGER_NAME = 'Merger';

// --- machine_class rows ---------------------------------------------------

export const isContainerClass = (machineClass) =>
    !!machineClass && machineClass.name === CONTAINER_CLASS;

export const isLogisticClass = (machineClass) =>
    !!machineClass && machineClass.name === LOGISTIC_CLASS;

// --- graph nodes ------------------------------------------------------------

// Storage node placed from the Logistics menu (see ./storage.js).
export const isStorageNode = (node) => !!(node && node.storage);

export const isContainer = (node) => !!node && isContainerClass(node.machine);

// Splitter or merger.
export const isLogistic = (node) => !!node && isLogisticClass(node.machine);

// Container or splitter/merger: nodes without a recipe, whose items are
// derived from their links. Includes storage nodes.
export const isLogisticOrContainer = (node) =>
    isContainer(node) || isLogistic(node);

// Like isLogisticOrContainer, but excluding storage nodes (whose item is
// fixed by their own configuration).
export const isPassThrough = (node) =>
    !isStorageNode(node) && isLogisticOrContainer(node);

// A recipe machine (not a miner / extractor, not a logistic node).
export const isProducer = (node) =>
    !!node && !isLogisticOrContainer(node) && !!(node.data && node.data.recipe) && !node.data.node;

export const isSplitter = (node) =>
    isLogistic(node) && !!node.instance && node.instance.name === SPLITTER_NAME;

export const isMerger = (node) =>
    isLogistic(node) && !!node.instance && node.instance.name === MERGER_NAME;

// 'storage' | 'container' | 'splitter' | 'merger' | 'logistic' | 'machine'
export const nodeKind = (node) => {
    if (isStorageNode(node)) return 'storage';
    if (isContainer(node)) return 'container';
    if (isSplitter(node)) return 'splitter';
    if (isMerger(node)) return 'merger';
    if (isLogistic(node)) return 'logistic';
    return 'machine';
};
