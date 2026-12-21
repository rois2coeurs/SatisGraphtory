// Rate solver: computes how many items per minute every machine produces
// and every belt / pipe carries. No DOM, no d3: results are written on the
// node and link objects (efficiency, overclock, optimumOverclock (percent,
// like overclock),
// itemsPerMinute, itemThroughPut, internalError on nodes; itemThroughPut,
// forceOverwritable on links) and the renderer reads them from there.
//
// The graph is walked one strongly connected component ("group") at a time,
// in topological order of the condensation. A group of one node is solved by
// its kind (calc* below) and its output split over its outgoing links
// (distributeToLinks); a loop is solved by fixed-point iteration
// (solveCycle, or solveMachineCycle when it contains machines). Every group pushes throughput entries (see rateMath.js) to
// the nodes it feeds, in `ctx.provided[nodeId]`.
import {
    buildCondensation,
    connectedNodes,
    forEachInTopoOrder,
    resetDerivedItemFields,
} from "./algorithms";
import { isContainer, isMerger, isSplitter } from "./nodeKinds";
import {
    addThroughput,
    clone,
    entryRate,
    itemsPerMinute,
    rawEntryRate,
    sumProvidedByItem,
    throughputCounter,
} from "./rateMath";

// Extractors (miners, pumps...) can be overclocked up to 250 %.
const MAX_OVERCLOCK = 2.5;
// Safety bound of the loop solver's fixed-point iteration.
const MAX_LOOP_ITERATIONS = 999;

// --- lookups --------------------------------------------------------------

const pairKey = (sourceId, targetId) => `${sourceId}->${targetId}`;

// (source id, target id) -> links between them, in graphData order.
export const buildLinkByPair = (links) => {
    const byPair = new Map();
    links.forEach((link) => {
        const key = pairKey(link.source.id, link.target.id);
        if (!byPair.has(key)) byPair.set(key, []);
        byPair.get(key).push(link);
    });
    return byPair;
};

const linksBetween = (ctx, sourceId, targetId) =>
    ctx.linkByPair.get(pairKey(sourceId, targetId)) || [];

// The single link between two nodes; null when there is none.
const optionalLink = (ctx, sourceId, targetId) => {
    const links = linksBetween(ctx, sourceId, targetId);
    if (links.length > 1) {
        throw new Error(
            `Too many links found from node ${sourceId} to node ${targetId} (${links.length})`,
        );
    }
    return links[0] || null;
};

// The loop solver expects exactly one link per (source, target) pair.
const singleLink = (ctx, sourceId, targetId) => {
    const links = linksBetween(ctx, sourceId, targetId);
    if (links.length !== 1) {
        throw new Error(
            `${links.length ? "Too many" : "No"} links found from node ${sourceId} to node ${targetId} (${links.length})`,
        );
    }
    return links[0];
};

const outCount = (ctx, nodeId) => (ctx.nodeOut[nodeId] || []).length || 1;

const sum = (values) => values.reduce((a, b = 0) => a + b, 0);

// --- one function per node kind -------------------------------------------
// Each returns the entries the node outputs and writes the node's results.

// Miner, pump, well...: fixed output from the resource node's purity.
const calcExtractor = (node, origin, nodeSpeed, overclock) => {
    const spring = node.data.recipe;
    const purity = node.data.purity;
    const purities = spring.purities.filter((item) => item.name === purity);
    if (purities.length !== 1) {
        throw new Error(
            `Expected one purity named "${purity}" on spring ${spring.id}, found ${purities.length}`,
        );
    }

    const throughput = {
        speed: nodeSpeed,
        overclock,
        quantity: purities[0].quantity,
        item: spring.item.id,
        time: 60,
        power: node.instance.power,
        inputs: [],
    };
    const maxThroughput = itemsPerMinute(
        throughput.quantity,
        throughput.time,
        node.instance.speed,
        throughput.overclock,
    );

    node.efficiency = 1;
    node.itemsPerMinute = { [throughput.item]: maxThroughput };
    node.optimumOverclock = MAX_OVERCLOCK * 100;
    node.itemThroughPut = {
        [throughput.item]: { max: maxThroughput, actual: maxThroughput },
    };
    return [{ throughput, efficiency: 1, source: origin }];
};

// Splitter, merger, plain container: outputs what it receives. Splitters and
// mergers copy the entries (see clone in rateMath.js); a splitter also caps
// each entry at what it received.
const calcPassthrough = (node, provided, { copy, capAtReceived }) => {
    const entries = provided.map((entry) => {
        const out = copy ? clone(entry) : entry;
        if (capAtReceived) {
            out.maxItemsPerSecLimiter = out.calculatedItemPerSecond;
        }
        return out;
    });

    const { items, perMinute } = sumProvidedByItem(entries);
    node.efficiency = 1;
    node.itemsPerMinute = {};
    node.itemThroughPut = {};
    items.forEach((item) => {
        node.itemsPerMinute[item] = perMinute[item];
        node.itemThroughPut[item] = {
            max: perMinute[item],
            actual: perMinute[item],
        };
    });
    return entries;
};

// Storage source: quantityPerInfinite items every timePerInfinite seconds of
// each item it outputs.
const calcInfiniteSource = (node, origin) => {
    const entries = [];
    let efficiency = null;
    let ratePerMinute = 0;
    (node.allowedOut || []).forEach((item) => {
        const throughput = {
            speed: 1,
            overclock: 1,
            quantity: node.quantityPerInfinite || 0,
            item,
            time: node.timePerInfinite || 1,
            power: 0,
            inputs: [],
        };
        efficiency = 1;
        ratePerMinute = (throughput.quantity / throughput.time) * 60;
        entries.push({ throughput, efficiency, source: origin });
    });

    // Every item shows the rate of the last one (all items of a source share
    // one rate).
    const itemsPerMinuteByItem = {};
    const itemThroughPut = {};
    entries.forEach((entry) => {
        itemThroughPut[entry.throughput.item] = {
            max: ratePerMinute,
            actual: ratePerMinute,
        };
        itemsPerMinuteByItem[entry.throughput.item] = ratePerMinute;
    });

    node.efficiency = efficiency;
    node.itemsPerMinute = itemsPerMinuteByItem;
    node.optimumOverclock = 100;
    node.itemThroughPut = itemThroughPut;
    return entries;
};

// Recipe machine: output limited by the scarcest input. With `optimize`,
// the overclock is set to the lowest one that the inputs can feed.
const calcProducer = (node, origin, provided, nodeSpeed, overclock, optimize) => {
    const recipe = node.data.recipe;
    const throughput = {
        speed: nodeSpeed,
        overclock,
        quantity: recipe.quantity,
        item: recipe.item.id,
        time: recipe.time,
        power: recipe.power,
        inputs: recipe.inputs.map((elem) => ({
            item: elem.item.id,
            quantity: elem.quantity,
        })),
    };

    const { items: providedSet, perMinute: resources } =
        sumProvidedByItem(provided);

    const throughputWithoutOverclock = itemsPerMinute(
        throughput.quantity,
        throughput.time,
        node.instance.speed,
        1,
    );
    const overclocks = [MAX_OVERCLOCK];
    throughput.inputs.forEach(({ item, quantity }) => {
        const providedQuantity = resources[item] || 0;
        overclocks.push(
            Math.min(
                (providedQuantity / (throughputWithoutOverclock || 1)) *
                    (throughput.quantity / (quantity || 1)),
                MAX_OVERCLOCK,
            ),
        );
    });
    const optimumOverclock = Math.round(Math.ceil(Math.min(...overclocks) * 100));
    if (optimize) {
        throughput.overclock = optimumOverclock / 100;
    }

    const maxThroughput = itemsPerMinute(
        throughput.quantity,
        throughput.time,
        node.instance.speed,
        throughput.overclock,
    );

    const missing = new Set();
    const efficiencies = [Infinity];
    throughput.inputs.forEach(({ item, quantity }) => {
        const providedQuantity = resources[item] || 0;
        if (!providedSet.has(item)) {
            missing.add(item);
        }
        const needed = maxThroughput * (quantity / throughput.quantity);
        const calculatedThroughput =
            maxThroughput * (Math.min(needed, providedQuantity) / needed);
        addThroughput(node, item, needed, providedQuantity);
        efficiencies.push(Math.min(1, calculatedThroughput / maxThroughput));
    });
    const efficiency = missing.size > 0 ? 0 : Math.min(...efficiencies);

    const entries = [{ throughput, efficiency, source: origin }];
    node.efficiency = efficiency;
    node.overclock = throughput.overclock * 100;
    node.optimumOverclock = optimumOverclock;
    node.itemsPerMinute = { [throughput.item]: maxThroughput * efficiency };

    (recipe.byproducts || []).forEach((byproduct) => {
        const byproductThroughput = {
            speed: nodeSpeed,
            overclock: throughput.overclock,
            quantity: byproduct.quantity,
            item: byproduct.item.id,
            time: throughput.time,
            power: 0,
            inputs: [],
        };
        const byproductMax = itemsPerMinute(
            byproductThroughput.quantity,
            byproductThroughput.time,
            node.instance.speed,
            byproductThroughput.overclock,
        );
        entries.push({ throughput: byproductThroughput, efficiency, source: origin });
        node.itemsPerMinute[byproduct.item.id] = byproductMax * efficiency;
    });
    return entries;
};

const calcNode = (ctx, node, origin) => {
    const nodeSpeed = node.instance.speed / 100;
    const overclock = node.overclock / 100;
    const provided = ctx.provided[node.id] || [];

    if (node.data.node) {
        return calcExtractor(node, origin, nodeSpeed, overclock);
    }
    if (isSplitter(node)) {
        return calcPassthrough(node, provided, { copy: true, capAtReceived: true });
    }
    if (isMerger(node)) {
        return calcPassthrough(node, provided, { copy: true, capAtReceived: false });
    }
    if (isContainer(node)) {
        if (node.infiniteSource) return calcInfiniteSource(node, origin);
        return calcPassthrough(node, provided, { copy: false, capAtReceived: false });
    }
    return calcProducer(node, origin, provided, nodeSpeed, overclock, ctx.optimize);
};

// --- belts ----------------------------------------------------------------

// Splits the entries of a single-node group over its outgoing links, item by
// item, limited by belt speeds, and pushes the resulting entries to the
// targets.
const distributeToLinks = (ctx, node, origin, entries) => {
    const allLinkPairs = [];
    (ctx.condensation.outgoing[origin] || []).forEach((outgoingGroup) => {
        ctx.condensation.groups[outgoingGroup].forEach((targetNode) => {
            const link = optionalLink(ctx, node.id, targetNode.id);
            if (!link) return;
            allLinkPairs.push({
                target: targetNode.id,
                speed: link.instance.speed,
                link,
            });
        });
    });
    splitOverLinks(entries, allLinkPairs, (pair, entry) => {
        ctx.provided[pair.target] = ctx.provided[pair.target] || [];
        ctx.provided[pair.target].push(entry);
    });
};

// Splits `entries` over the links of `allLinkPairs` ({ target, speed, link }),
// item by item, limited by belt speeds: writes the links' throughput and
// hands each resulting entry to deliver(pair, entry).
const splitOverLinks = (entries, allLinkPairs, deliver) => {
    const itemsProduced = Array.from(
        new Set(entries.map((entry) => entry.throughput.item)),
    );

    itemsProduced.forEach((item) => {
        const itemEntries = entries.filter(
            (entry) => entry.throughput.item === item,
        );
        const linkPairs = allLinkPairs.filter(
            (pair) => !pair.link.carriesItem || pair.link.carriesItem === item,
        );

        const totalLinkThroughput = sum(linkPairs.map((pair) => pair.speed));
        const totalItemThroughput = sum(itemEntries.map(entryRate));

        linkPairs.sort((a, b) => a.speed - b.speed);

        // Fraction of the item that goes on each link: proportional to belt
        // speed when the belts are saturated, otherwise filled evenly,
        // slowest belt first.
        const fractions = new Map();
        const saturated = totalItemThroughput * 60 > totalLinkThroughput;
        let remaining = totalItemThroughput * 60;
        let remainingLinks = linkPairs.length;
        linkPairs.forEach((pair) => {
            if (saturated) {
                fractions.set(pair, pair.speed / totalLinkThroughput);
            } else if (remaining / remainingLinks > pair.speed) {
                remaining -= pair.speed;
                fractions.set(pair, pair.speed / (totalItemThroughput * 60));
            } else {
                const used = remaining / remainingLinks;
                remaining -= used;
                fractions.set(pair, used / (totalItemThroughput * 60));
            }
            remainingLinks -= 1;
        });

        linkPairs.forEach((pair) => {
            const fraction = fractions.get(pair) || 1;
            const beltPerSecond = pair.speed / 60;
            const beltPerMinute = beltPerSecond * 60;

            itemEntries.forEach((itemEntry) => {
                const entry = clone(itemEntry);
                const limiter =
                    entry.maxItemsPerSecLimiter === undefined
                        ? Infinity
                        : entry.maxItemsPerSecLimiter;
                const beforeBelt = entryRate(entry);

                entry.maxItemsPerSecLimiter = Math.min(
                    beltPerSecond * (limiter / totalItemThroughput),
                    beltPerMinute * (limiter / totalItemThroughput),
                    beltPerSecond,
                    limiter,
                    beforeBelt * fraction,
                );
                entry.calculatedItemPerSecond = entry.maxItemsPerSecLimiter;

                addThroughput(
                    pair.link,
                    entry.throughput.item,
                    (beforeBelt / (totalItemThroughput || 1)) * beltPerMinute,
                    beforeBelt * 60 * fraction,
                );
                deliver(pair, entry);
            });
        });
    });
};

// --- loops ----------------------------------------------------------------

// Follows `entry` (received by startNode) around the loop until the amount
// coming back to startNode stops changing. Returns items per minute passing
// through each loop node.
const iterateLoop = (ctx, startNode, entry, loopNodes, hasOutgoingGroups) => {
    const startId = startNode.id;
    const initial = entry.calculatedItemPerSecond * 60;
    let resources = { [startId]: initial };
    const previousOutput = { [startId]: initial };
    const outputIterator = { [startId]: initial };

    for (let i = 0; i < MAX_LOOP_ITERATIONS; i++) {
        const visited = new Set([startId]);
        const stack = [startNode];
        while (stack.length) {
            const node = stack.pop();
            let share = resources[node.id];
            if (isSplitter(node)) {
                share = share / outCount(ctx, node.id);
            }

            ctx.nodeOut[node.id].forEach((outNode) => {
                if (!loopNodes.has(outNode.id)) return;
                singleLink(ctx, node.id, outNode.id);
                resources[outNode.id] = resources[outNode.id] || 0;
                resources[outNode.id] += share;
            });

            (ctx.nodeOut[node.id] || []).forEach((outNode) => {
                if (!visited.has(outNode.id) && loopNodes.has(outNode.id)) {
                    visited.add(outNode.id);
                    stack.push(outNode);
                }
            });
        }

        const delta = resources[startId] - previousOutput[startId];
        if (
            !hasOutgoingGroups ||
            delta > previousOutput[startId] ||
            Math.round(delta * 1000000) === 0 ||
            i === MAX_LOOP_ITERATIONS - 1
        ) {
            Object.keys(resources).forEach((key) => {
                outputIterator[key] = Math.round(100 * outputIterator[key]) / 100;
            });
            return outputIterator;
        }

        resources[startId] -= previousOutput[startId];
        Object.keys(resources).forEach((key) => {
            outputIterator[key] = outputIterator[key] || 0;
            outputIterator[key] += resources[key];
        });
        previousOutput[startId] = delta; // rabbit and the hare.
        resources = { [startId]: delta };
    }
};

// Link throughput of a link leaving a loop node that carries
// `itemsAtNode` (item -> items per minute), shared over its outputs.
// `guardEmpty` avoids dividing by zero when nothing passes through
// (only done for links inside the loop).
const writeLoopLinkThroughput = (ctx, link, sourceId, itemsAtNode, guardEmpty) => {
    const speed = link.instance.speed;
    const totalItems = sum(Object.keys(itemsAtNode).map((item) => itemsAtNode[item]));
    Object.keys(itemsAtNode).forEach((item) => {
        const quantity = itemsAtNode[item];
        const counter = throughputCounter(link, item);
        counter.max =
            (quantity / (guardEmpty ? totalItems || 1 : totalItems)) * speed;
        counter.actual += quantity / outCount(ctx, sourceId);
        link.forceOverwritable = true;
    });
};

// Solves a group of several nodes that are all splitters / mergers.
const solveCycle = (ctx, group, origin) => {
    const loopNodes = new Set(group.map((node) => node.id));
    const outgoingGroups = ctx.condensation.outgoing[origin] || [];
    const hasOutgoingGroups = Array.from(outgoingGroups).length > 0;

    // items per minute passing through each loop node, by item
    const itemPerNode = {};
    group.forEach((node) => {
        clone(ctx.provided[node.id] || []).forEach((entry) => {
            const result = iterateLoop(ctx, node, entry, loopNodes, hasOutgoingGroups);
            const item = entry.throughput.item;
            Object.keys(result || []).forEach((nodeId) => {
                itemPerNode[nodeId] = itemPerNode[nodeId] || {};
                itemPerNode[nodeId][item] = itemPerNode[nodeId][item] || 0;
                itemPerNode[nodeId][item] += result[nodeId];
            });
        });
    });

    group.forEach((node) => {
        ctx.nodeOut[node.id].forEach((outNode) => {
            if (!loopNodes.has(outNode.id)) return;
            const link = singleLink(ctx, node.id, outNode.id);
            writeLoopLinkThroughput(ctx, link, node.id, itemPerNode[node.id] || {}, true);
        });
    });

    group.forEach((outerNode) => {
        outerNode.itemsPerMinute = {};
        outerNode.efficiency = 1;
        group.forEach((node) => {
            (ctx.provided[node.id] || []).forEach((entry) => {
                const item = entry.throughput.item;
                outerNode.itemsPerMinute[item] = itemPerNode[outerNode.id][item] || 0;
            });
        });
    });

    outgoingGroups.forEach((outgoingGroup) => {
        group.forEach((sourceNode) => {
            const source = sourceNode.id;
            ctx.condensation.groups[outgoingGroup].forEach((targetNode) => {
                const target = targetNode.id;
                const link = optionalLink(ctx, source, target);
                if (!link) return;
                const linkSpeed = link.instance.speed;
                writeLoopLinkThroughput(ctx, link, source, itemPerNode[source] || {}, false);

                group.forEach((node) => {
                    const provideByItem = {};
                    (ctx.provided[node.id] || []).forEach((entry) => {
                        const item = entry.throughput.item;
                        provideByItem[item] = provideByItem[item] || [];
                        provideByItem[item].push(entry);
                    });

                    Object.keys(provideByItem).forEach((item) => {
                        const itemEntries = provideByItem[item];
                        const totalCalculated = sum(
                            itemEntries.map((entry) => entry.calculatedItemPerSecond),
                        );
                        itemEntries.forEach((itemEntry) => {
                            const entry = clone(itemEntry);
                            const share = entry.calculatedItemPerSecond / totalCalculated;
                            entry.calculatedItemPerSecond = Math.min(
                                (share / 60) *
                                    (itemPerNode[source][item] / outCount(ctx, source)),
                                linkSpeed / 60,
                            );
                            entry.maxItemsPerSecLimiter = entry.calculatedItemPerSecond;
                            if (rawEntryRate(entry) < entry.calculatedItemPerSecond) {
                                entry.throughput.overclock = Infinity;
                            }
                            ctx.provided[target] = ctx.provided[target] || [];
                            ctx.provided[target].push(entry);
                        });
                    });
                });
            });
        });
    });
};

// Relative change below which a loop with machines counts as settled.
const MACHINE_LOOP_TOLERANCE = 1e-9;

// Solves a group containing machines (e.g. a byproduct fed back into the
// machine that makes it, or into an earlier one). Every node is computed by
// its kind, as in a single-node group, again and again in a fixed order,
// each time with what came from upstream groups plus what the loop's own
// links carried on the last pass, until nothing changes any more.
const solveMachineCycle = (ctx, group, origin) => {
    const loopNodes = new Set(group.map((node) => node.id));
    const external = {};
    group.forEach((node) => {
        external[node.id] = ctx.provided[node.id] || [];
    });

    // Outgoing links of every loop node, inside and outside the loop.
    const linkPairsOf = {};
    group.forEach((node) => {
        linkPairsOf[node.id] = (ctx.nodeOut[node.id] || []).map((target) => {
            const link = singleLink(ctx, node.id, target.id);
            return { target: target.id, speed: link.instance.speed, link };
        });
    });

    // Starting with the nodes fed from outside, so a pass carries the
    // incoming items as far as it can.
    const order = [];
    const queue = group.filter((node) => external[node.id].length);
    const seen = new Set(queue.map((node) => node.id));
    group.forEach((node) => {
        if (!queue.length && !seen.has(node.id)) {
            queue.push(node);
            seen.add(node.id);
        }
        while (queue.length) {
            const current = queue.shift();
            order.push(current);
            (ctx.nodeOut[current.id] || []).forEach((next) => {
                if (!loopNodes.has(next.id) || seen.has(next.id)) return;
                seen.add(next.id);
                queue.push(group.find((n) => n.id === next.id));
            });
        }
    });

    // link -> entries it carried on the last pass (links inside the loop)
    let carried = new Map();
    let leaving = [];
    const state = () =>
        order.map((node) => node.itemsPerMinute || {});
    const settled = (before, after) =>
        before.every((rates, index) => {
            const next = after[index];
            const items = new Set([...Object.keys(rates), ...Object.keys(next)]);
            return Array.from(items).every((item) => {
                const a = rates[item] || 0;
                const b = next[item] || 0;
                return Math.abs(a - b) <= MACHINE_LOOP_TOLERANCE * Math.max(1, Math.abs(a), Math.abs(b));
            });
        });

    for (let i = 0; i < MAX_LOOP_ITERATIONS; i++) {
        const before = state();
        leaving = [];
        order.forEach((node) => {
            const fromLoop = [];
            (ctx.nodeIn[node.id] || []).forEach((source) => {
                if (!loopNodes.has(source.id)) return;
                const link = singleLink(ctx, source.id, node.id);
                fromLoop.push(...(carried.get(link) || []));
            });
            ctx.provided[node.id] = [...external[node.id], ...fromLoop];
            delete node.itemThroughPut;
            const entries = calcNode(ctx, node, origin);

            const pairs = linkPairsOf[node.id];
            pairs.forEach((pair) => {
                delete pair.link.itemThroughPut;
                if (loopNodes.has(pair.target)) carried.set(pair.link, []);
            });
            splitOverLinks(entries, pairs, (pair, entry) => {
                if (loopNodes.has(pair.target)) {
                    carried.get(pair.link).push(entry);
                } else {
                    leaving.push([pair.target, entry]);
                }
            });
        });
        if (i > 0 && settled(before, state())) break;
    }

    // What each loop node received on the final pass stays readable, as for
    // any other node; what leaves the loop goes to the next groups.
    leaving.forEach(([target, entry]) => {
        ctx.provided[target] = ctx.provided[target] || [];
        ctx.provided[target].push(entry);
    });
};

// --- entry point ----------------------------------------------------------

// Clears and recomputes the rate fields of all nodes and links.
// graph: { nodes, links, nodeIn, nodeOut } (nodeIn / nodeOut: node id ->
// neighbour nodes, see updateGraph). Returns the condensation
// (groupOf: node id -> group index).
export const solveRates = (graph, { optimize = false } = {}) => {
    const groupNodes = connectedNodes(graph.nodes, graph.nodeIn, graph.nodeOut);
    groupNodes.forEach(resetDerivedItemFields);
    const condensation = buildCondensation(graph.nodeOut, groupNodes);

    graph.nodes.forEach((node) => {
        delete node.efficiency;
        delete node.itemThroughPut;
        delete node.itemsPerMinute;
        delete node.internalError;
    });
    graph.links.forEach((link) => {
        delete link.itemThroughPut;
        delete link.tempIndex;
        delete link.forceOverwritable;
    });

    const ctx = {
        nodeIn: graph.nodeIn,
        nodeOut: graph.nodeOut,
        linkByPair: buildLinkByPair(graph.links),
        condensation,
        optimize,
        // node id -> entries received from upstream groups
        provided: {},
    };

    forEachInTopoOrder(condensation, (origin) => {
        const group = condensation.groups[origin];
        if (group.length === 1) {
            const entries = calcNode(ctx, group[0], origin);
            distributeToLinks(ctx, group[0], origin, entries);
        } else if (group.every((node) => isSplitter(node) || isMerger(node))) {
            solveCycle(ctx, group, origin);
        } else {
            solveMachineCycle(ctx, group, origin);
        }
    });

    return condensation;
};
