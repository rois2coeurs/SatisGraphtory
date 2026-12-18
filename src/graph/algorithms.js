import TinyQueue from "./TinyQueue";
import { isLogisticOrContainer } from "./nodeKinds";

export const strongly_connected_components_standalone = function (graph) {
    const index_counter = ["0"];
    const stack = [];
    const lowlink = {};
    const index = {};
    const result = [];

    const _strong_connect = function (node) {
        index[node] = index_counter[0];
        lowlink[node] = index_counter[0];
        index_counter[0] = (parseInt(index_counter[0], 10) + 1).toString();
        stack.push(node);

        const successors = graph[node] || [];
        successors.forEach((successor) => {
            if (!Object.keys(index).includes(successor)) {
                _strong_connect(successor);
                if (
                    lowlink[node] === undefined ||
                    lowlink[successor] === undefined
                ) {
                    throw new Error(
                        "Not defined: " +
                            node +
                            " " +
                            successor +
                            " " +
                            JSON.stringify(lowlink),
                    );
                }
                lowlink[node] = Math.min(
                    parseInt(lowlink[node], 10),
                    parseInt(lowlink[successor], 10),
                ).toString();
            } else if (stack.includes(successor)) {
                if (
                    lowlink[node] === undefined ||
                    lowlink[successor] === undefined
                ) {
                    throw new Error(
                        "Not defined: " +
                            node +
                            " " +
                            successor +
                            " " +
                            JSON.stringify(lowlink) +
                            " " +
                            JSON.stringify(index),
                    );
                }
                lowlink[node] = Math.min(
                    parseInt(lowlink[node], 10),
                    parseInt(index[successor], 10),
                ).toString();
            }
        });

        if (lowlink[node] === index[node]) {
            const connected_component = [];
            while (true) {
                const successor = stack.pop();
                connected_component.push(successor);
                if (successor === node) break;
            }
            result.push(connected_component.slice());
        }
    };
    Object.keys(graph).forEach((node) => {
        if (!Object.keys(index).includes(node)) {
            _strong_connect(node);
        }
    });

    return result;
};

// --- condensation (graph of strongly connected components) ---------------
//
// analyzeGraph and recalculateStorageContainers both walk the graph one
// strongly connected component ("group") at a time, in topological order of
// the condensed graph, so loops are handled as a single unit.

// Nodes that have at least one link (keys of nodeIn / nodeOut), resolved to
// node objects. Ids are compared as strings, first matching node wins.
export const connectedNodes = (nodes, nodeIn, nodeOut) => {
    const byId = new Map();
    nodes.forEach((node) => {
        const key = node.id.toString();
        if (!byId.has(key)) byId.set(key, node);
    });
    const ids = new Set(Object.keys(nodeIn));
    Object.keys(nodeOut).forEach((id) => ids.add(id));
    return Array.from(ids).map((id) => byId.get(id));
};

// Item fields derived from the links, recomputed by every pass. Infinite
// sources (storage sources) keep the items their configuration gives them.
export const resetDerivedItemFields = (node) => {
    node.childProvides = [];
    node.hasSources = new Set();
    if (!node.infiniteSource) {
        node.containedItems = [];
    }
    if (isLogisticOrContainer(node)) {
        node.allowedIn = [];
        if (!node.infiniteSource) {
            node.allowedOut = [];
        }
    }
};

// Condenses the graph given as nodeOut (node id -> target nodes).
// Returns:
//  - groups: group index -> node objects of that component
//  - groupOf: node id -> group index
//  - outgoing / incoming: group index -> Set of neighbouring group indexes
//    (self-loops excluded). Every group with an outgoing link has an
//    `incoming` entry, possibly empty.
export const buildCondensation = (nodeOut, nodes) => {
    const nodeById = {};
    nodes.forEach((node) => {
        nodeById[node.id] = node;
    });

    const nodeOutWithSets = {};
    Object.keys(nodeOut).forEach((key) => {
        nodeOutWithSets[key] = new Set(
            nodeOut[key].map((elem) => elem.id.toString()),
        );
    });

    const groups = {};
    const groupOf = {};
    strongly_connected_components_standalone(nodeOutWithSets).forEach(
        (list, index) => {
            groups[index] = list.map((id) => nodeById[id]);
            list.forEach((id) => {
                groupOf[id] = index;
            });
        },
    );

    const outgoing = {};
    const incoming = {};
    Object.keys(nodeOut).forEach((node) => {
        const group = groupOf[node];
        outgoing[group] = outgoing[group] || new Set();
        incoming[group] = incoming[group] || new Set();
        nodeOut[node].forEach((target) => {
            const targetGroup = groupOf[target.id];
            if (targetGroup === group) return;
            outgoing[group].add(targetGroup);
            incoming[targetGroup] = incoming[targetGroup] || new Set();
            incoming[targetGroup].add(group);
        });
    });

    return { groups, groupOf, outgoing, incoming };
};

// Calls visit(groupKey) for every group of the condensation, sources first
// (fewest unvisited predecessors first). Group keys are strings. Returns the
// visit order.
export const forEachInTopoOrder = (condensation, visit) => {
    const incoming = {};
    Object.keys(condensation.incoming).forEach((key) => {
        incoming[key] = new Set(condensation.incoming[key]);
    });

    const queue = new TinyQueue(
        Array.from(
            new Set([
                ...Object.keys(condensation.outgoing),
                ...Object.keys(incoming),
            ]),
        ),
        (a, b) => (incoming[a] || []).size - (incoming[b] || []).size,
    );

    const order = [];
    while (queue.size()) {
        const group = queue.pop();
        order.push(group);
        visit(group);
        Object.keys(incoming).forEach((key) => {
            incoming[key].delete(parseInt(group, 10));
        });
        queue.reheapify();
    }
    return order;
};
