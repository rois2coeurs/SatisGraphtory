// Factory summary: what the whole graph makes, what it takes in, which
// machines it uses and what is wrong with it. Pure: reads only the fields
// the rate solver (rateSolver.js) writes on nodes and links (itemsPerMinute,
// itemThroughPut, efficiency), so it must run after an analysis. Item ids
// are returned as numbers; names and icons are left to the caller.
//
// Definitions:
//  - Outputs: items that leave the graph, i.e. a recipe product (or
//    byproduct) that no outgoing belt carries, and whatever ends in a node
//    with no way out (a storage sink, a dead-end splitter / merger).
//    Surplus that backs up on a belt is not an output.
//  - Inputs: what the extractors (miners, pumps...) and storage sources
//    supply, with how much of it the machines use.
//  - Problems: underfed machines (and machines missing an input), belts
//    over capacity, nodes without any link, splitters / mergers missing an
//    input or output, storage sinks receiving nothing.
//  - Problem groups: problems of the same kind about the same thing (same
//    recipe, miner, splitter / merger type, or belt tier into the same
//    recipe) and the same items, e.g. 22 underfed Iron Rod constructors.
import { isContainer, isLogistic } from "./nodeKinds";
import { efficiencyStatus, isApproximate, linkItemStatus } from "./render/status";

// Rates below this (items per minute) count as zero.
const EPSILON = 0.005;

const isExtractor = (node) => !!(node.data && node.data.node);
const isSource = (node) => !!node.infiniteSource;
const isRecipeMachine = (node) =>
    !isExtractor(node) && !isContainer(node) && !isLogistic(node);

const add = (map, item, value) => map.set(item, (map.get(item) || 0) + value);

const sortedRates = (map) =>
    [...map.entries()]
        .filter(([, rate]) => rate > EPSILON)
        .map(([item, rate]) => ({ item, rate }))
        .sort((a, b) => b.rate - a.rate || a.item - b.item);

// node -> 'machine' | 'extractor' | 'logistic' | 'storage'
const category = (node) => {
    if (isExtractor(node)) return "extractor";
    if (isLogistic(node)) return "logistic";
    if (isContainer(node)) return "storage";
    return "machine";
};
const CATEGORY_ORDER = ["extractor", "machine", "logistic", "storage"];

// What a problem is about, for grouping: same recipe (any tier), same
// miner resource and purity, same splitter / merger type, or storage.
const subjectOf = (node) => {
    const data = node.data || {};
    if (node.storage) return "storage";
    if (isExtractor(node)) return `extractor:${data.recipe?.id}:${data.purity}`;
    if (isLogistic(node) || isContainer(node)) return `logistic:${node.instance?.id}`;
    if (data.recipe) return `recipe:${data.recipe.id}`;
    return `instance:${node.instance?.id}`;
};

// Problem kinds, in the order they are listed.
const KIND_ORDER = [
    "missingInput",
    "underfed",
    "overCapacity",
    "unconnected",
    "noInput",
    "noOutput",
    "sinkEmpty",
];

// graphData: { nodes, links } after an analysis. Returns
//   outputs:  [{ item, rate }]           items/min leaving, biggest first
//   inputs:   [{ item, rate, used }]     supplied and used items/min
//   machines: [{ key, instance, category, count }]
//   machineCount: number of nodes that aren't splitters / mergers / storage
//   problems: [{ key, kind, status, nodeId, subject, link, items,
//                efficiency, actual, max }]  (link only for overCapacity;
//                nodeId of the node to show, the belt's target for a belt)
//   problemGroups: groupProblems(problems)
export function summarizeFactory(graphData) {
    const nodes = (graphData && graphData.nodes) || [];
    const links = (graphData && graphData.links) || [];

    const incoming = new Map();
    const outgoing = new Map();
    nodes.forEach((node) => {
        incoming.set(node.id, []);
        outgoing.set(node.id, []);
    });
    links.forEach((link) => {
        if (outgoing.has(link.source.id)) outgoing.get(link.source.id).push(link);
        if (incoming.has(link.target.id)) incoming.get(link.target.id).push(link);
    });

    const outputs = new Map();
    const supplied = new Map();
    const consumed = new Map();
    const problems = [];
    const machines = new Map();

    const problem = (kind, status, node, extra = {}) =>
        problems.push({
            key: `${kind}:${node.id}${extra.link ? ":" + extra.link.target.id : ""}`,
            kind,
            status,
            nodeId: node.id,
            subject: subjectOf(node),
            link: null,
            items: [],
            ...extra,
        });

    nodes.forEach((node) => {
        const ins = incoming.get(node.id);
        const outs = outgoing.get(node.id);
        const perMinute = node.itemsPerMinute || {};
        const throughput = node.itemThroughPut || {};

        const instanceKey = node.storage ? "storage" : node.instance && node.instance.id;
        const group = machines.get(instanceKey) || {
            key: String(instanceKey),
            instance: node.instance || null,
            category: category(node),
            count: 0,
        };
        group.count += 1;
        machines.set(instanceKey, group);

        if (!ins.length && !outs.length) {
            problem("unconnected", "idle", node);
            return;
        }

        // what leaves the graph here
        const carried = (item) => outs.some((link) => link.itemThroughPut && link.itemThroughPut[item]);
        if (isRecipeMachine(node)) {
            Object.keys(perMinute).forEach((item) => {
                if (!carried(item)) add(outputs, Number(item), perMinute[item]);
            });
        } else if ((isContainer(node) || isLogistic(node)) && !isSource(node) && !outs.length) {
            Object.keys(perMinute).forEach((item) => add(outputs, Number(item), perMinute[item]));
        }

        if (isExtractor(node) || isSource(node)) {
            Object.keys(perMinute).forEach((item) => add(supplied, Number(item), perMinute[item]));
        }

        if (isRecipeMachine(node)) {
            const efficiency = node.efficiency || 0;
            Object.keys(throughput).forEach((item) => {
                add(consumed, Number(item), throughput[item].max * efficiency);
            });
            const missing = Object.keys(throughput)
                .filter((item) => !(throughput[item].actual > EPSILON))
                .map(Number);
            const status = efficiencyStatus(node.efficiency);
            if (missing.length) {
                problem("missingInput", "idle", node, { items: missing, efficiency });
            } else if (status !== "ok") {
                // the scarcest input
                const limiting = Object.keys(throughput)
                    .map((item) => ({ item: Number(item), ...throughput[item] }))
                    .filter((row) => row.max > 0)
                    .sort((a, b) => a.actual / a.max - b.actual / b.max)[0];
                problem("underfed", status, node, {
                    items: limiting ? [limiting.item] : [],
                    efficiency,
                    actual: limiting ? limiting.actual : undefined,
                    max: limiting ? limiting.max : undefined,
                });
            }
        } else if (isLogistic(node)) {
            if (!ins.length) problem("noInput", "idle", node);
            if (!outs.length) problem("noOutput", "idle", node);
        } else if (isContainer(node) && !isSource(node) && ins.length) {
            const total = Object.values(perMinute).reduce((a, b) => a + b, 0);
            if (!(total > EPSILON)) problem("sinkEmpty", "idle", node);
        } else if ((isExtractor(node) || isSource(node)) && !outs.length) {
            problem("noOutput", "idle", node);
        }
    });

    links.forEach((link) => {
        const throughput = link.itemThroughPut || {};
        const over = Object.keys(throughput).filter(
            (item) =>
                linkItemStatus(throughput[item]) === "over" &&
                !isApproximate(throughput[item], link),
        );
        if (!over.length) return;
        const first = throughput[over[0]];
        problems.push({
            key: `overCapacity:${link.source.id}:${link.target.id}`,
            kind: "overCapacity",
            status: "over",
            nodeId: link.target.id,
            subject: `${link.instance?.id}>${subjectOf(link.target)}`,
            link,
            items: over.map(Number),
            actual: first.actual,
            max: first.max,
        });
    });

    problems.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));

    const inputs = sortedRates(supplied).map(({ item, rate }) => ({
        item,
        rate,
        used: Math.min(rate, consumed.get(item) || 0),
    }));

    const machineList = [...machines.values()].sort(
        (a, b) =>
            CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) ||
            (a.instance?.name || "").localeCompare(b.instance?.name || ""),
    );

    return {
        outputs: sortedRates(outputs),
        inputs,
        machines: machineList,
        machineCount: machineList
            .filter((group) => group.category === "machine" || group.category === "extractor")
            .reduce((total, group) => total + group.count, 0),
        problems,
        problemGroups: groupProblems(problems),
    };
}

// { min, max } of a numeric field over problems (undefined when none has it).
const range = (problems, field) => {
    const values = problems.map((p) => p[field]).filter((v) => typeof v === "number");
    if (!values.length) return undefined;
    return { min: Math.min(...values), max: Math.max(...values) };
};

// Problems (as summarizeFactory lists them) -> groups of alike problems,
// in kind order, biggest group first within a kind:
//   [{ key, kind, status, subject, items, count, problems,
//      efficiency, actual, max }]
// where efficiency / actual / max are { min, max } over the group.
export function groupProblems(problems) {
    const groups = new Map();
    problems.forEach((p) => {
        const key = `${p.kind}|${p.status}|${p.subject}|${p.items.join(",")}`;
        let group = groups.get(key);
        if (!group) {
            group = { key, kind: p.kind, status: p.status, subject: p.subject, items: p.items, problems: [] };
            groups.set(key, group);
        }
        group.problems.push(p);
    });
    return [...groups.values()]
        .map((group) => ({
            ...group,
            count: group.problems.length,
            efficiency: range(group.problems, "efficiency"),
            actual: range(group.problems, "actual"),
            max: range(group.problems, "max"),
        }))
        .sort(
            (a, b) =>
                KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || b.count - a.count,
        );
}
