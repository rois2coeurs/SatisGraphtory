import TinyQueue from "./TinyQueue";
import { isLogisticOrContainer } from "./nodeKinds";

// Strongly connected components (Tarjan), iterative so long chains cannot
// overflow the call stack. `graph` maps a node id to an iterable of successor
// ids (ids are strings). Successors that are not keys of `graph` are nodes
// without outgoing links. Components come out in Tarjan order (a component
// is emitted after every component reachable from it), each listing its
// nodes in stack-pop order.
export const stronglyConnectedComponents = (graph) => {
    const index = new Map();
    const lowlink = new Map();
    const stack = [];
    const onStack = new Set();
    const result = [];
    let counter = 0;

    const enter = (node) => {
        index.set(node, counter);
        lowlink.set(node, counter);
        counter += 1;
        stack.push(node);
        onStack.add(node);
        return { node, successors: (graph[node] || [])[Symbol.iterator]() };
    };

    Object.keys(graph).forEach((root) => {
        if (index.has(root)) return;
        const frames = [enter(root)];
        while (frames.length) {
            const frame = frames[frames.length - 1];
            const next = frame.successors.next();
            if (!next.done) {
                const successor = next.value;
                if (!index.has(successor)) {
                    frames.push(enter(successor));
                } else if (onStack.has(successor)) {
                    lowlink.set(
                        frame.node,
                        Math.min(lowlink.get(frame.node), index.get(successor)),
                    );
                }
                continue;
            }

            const { node } = frame;
            frames.pop();
            if (frames.length) {
                const parent = frames[frames.length - 1].node;
                lowlink.set(
                    parent,
                    Math.min(lowlink.get(parent), lowlink.get(node)),
                );
            }
            if (lowlink.get(node) === index.get(node)) {
                const component = [];
                let member;
                do {
                    member = stack.pop();
                    onStack.delete(member);
                    component.push(member);
                } while (member !== node);
                result.push(component);
            }
        }
    });

    return result;
};

// --- condensation (graph of strongly connected components) ---------------
//
// analyzeGraph and recalculateStorageContainers both walk the graph one
// strongly connected component ("group") at a time, in topological order of
// the condensed graph, so loops are handled as a single unit.

// Adjacency of `links`: nodeOut[id] / nodeIn[id] list the downstream /
// upstream neighbour nodes of node `id`, one entry per link, in link order.
// Only nodes with links appear.
export const buildAdjacency = (links) => {
    const nodeIn = {};
    const nodeOut = {};
    links.forEach((link) => {
        const outgoing = link.source.id;
        const incoming = link.target.id;
        nodeOut[outgoing] = nodeOut[outgoing] || [];
        nodeIn[incoming] = nodeIn[incoming] || [];
        nodeOut[outgoing].push(link.target);
        nodeIn[incoming].push(link.source);
    });
    return { nodeIn, nodeOut };
};

// Recomputes engine.nodeIn / engine.nodeOut from engine.graphData.links.
// removePath keeps them up to date incrementally; anything that replaces
// or adds links calls this (updateGraph does, before rendering).
export const rebuildAdjacency = (engine) => {
    const { nodeIn, nodeOut } = buildAdjacency(engine.graphData.links);
    engine.nodeIn = nodeIn;
    engine.nodeOut = nodeOut;
};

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

// node id -> its outgoing links, in graphData order.
export const linksBySource = (links) => {
    const bySource = new Map();
    links.forEach((link) => {
        const id = link.source.id;
        if (!bySource.has(id)) bySource.set(id, []);
        bySource.get(id).push(link);
    });
    return bySource;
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
    stronglyConnectedComponents(nodeOutWithSets).forEach(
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
