// Characterization test for the rate calculation (analyzeGraph) and the
// allowed-item propagation (recalculateStorageContainers). Snapshots were
// recorded before the T07 refactor: every computed node/link field must stay
// identical.
import { beforeAll, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useDatabaseStore } from '../src/stores/database.js';
import { loadDefaultGraph } from '../src/data/defaultGraph.js';
import { fromDocument } from '../src/graph/snapshot.js';
import { deserializeGraphFromShare, migrateCompactFromIds } from '../src/graph/shareSerialization.js';
import { assignMissingIds, nextFreeId } from '../src/graph/nodeActions.js';
import { analyzeGraph } from '../src/graph/graphActions.js';
import { recalculateStorageContainers } from '../src/graph/edgeActions.js';
import { rebuildAdjacency } from '../src/graph/algorithms.js';

let tables;

beforeAll(() => {
    setActivePinia(createPinia());
    const db = useDatabaseStore();
    db.load();
    tables = db.tables;
});

const recipe = (name) => {
    const found = tables.recipe.find((r) => r.name === name);
    if (!found) throw new Error('no recipe ' + name);
    return found.id;
};
const spring = (itemName) => tables.spring.find((s) => s.item.name === itemName).id;
const machineNode = (name) => tables.machine_node.find((m) => m.name === name).id;
const item = (name) => tables.item.find((i) => i.name === name).id;
const pathType = (name) => tables.path_type.find((p) => p.name === name).id;

// Tiny DSL for compact graphs, in format 0.02 (positional ids): loadCompact
// migrates them to keys first, like an old save.
const miner = (id, itemName, purity = 'Normal', overclock = 100, instance = null) =>
    ({ id, kind: 'miner', springId: spring(itemName), purity, overclock, instanceId: instance });
const machine = (id, recipeName, overclock = 100) =>
    ({ id, kind: 'recipe', recipeId: recipe(recipeName), overclock });
const splitter = (id) => ({ id, kind: 'logistic', nodeId: machineNode('Splitter'), overclock: 100 });
const merger = (id) => ({ id, kind: 'logistic', nodeId: machineNode('Merger'), overclock: 100 });
const sink = (id, itemName = null) =>
    ({ id, kind: 'storage', mode: 'sink', itemId: itemName && item(itemName), rate: 60, overclock: 100 });
const source = (id, itemName, rate) =>
    ({ id, kind: 'storage', mode: 'source', itemId: item(itemName), rate, overclock: 100 });
const link = (sourceId, targetId, belt = 'Item Belt Mk 1', carries = null) =>
    ({ sourceId, targetId, instanceId: pathType(belt), carriesItem: carries && item(carries) });
const pipe = (sourceId, targetId, carries = null) =>
    link(sourceId, targetId, 'Pipeline Mk.1', carries);

const compactGraphs = () => ({
    chain: {
        nodes: [miner(1, 'Iron Ore'), machine(2, 'Iron Ingot'), machine(3, 'Iron Plate'), sink(4)],
        links: [link(1, 2), link(2, 3), link(3, 4)],
    },
    splitterMerger: {
        nodes: [
            miner(1, 'Iron Ore', 'Pure', 100, machineNode('Miner Mk.2')),
            splitter(2),
            machine(3, 'Iron Ingot'), machine(4, 'Iron Ingot'), machine(5, 'Iron Ingot'),
            merger(6), machine(7, 'Iron Rod'), sink(8),
        ],
        links: [
            link(1, 2, 'Item Belt Mk 3'), link(2, 3), link(2, 4), link(2, 5, 'Item Belt Mk 2'),
            link(3, 6), link(4, 6), link(5, 6), link(6, 7), link(7, 8),
        ],
    },
    loop: {
        nodes: [miner(1, 'Iron Ore', 'Pure'), merger(2), splitter(3), machine(4, 'Iron Ingot'), sink(5)],
        links: [link(1, 2, 'Item Belt Mk 2'), link(2, 3, 'Item Belt Mk 2'), link(3, 2), link(3, 4), link(4, 5)],
    },
    machineLoop: {
        // merger -> splitter -> splitter -> merger cycle fed by a machine, draining to two consumers
        nodes: [
            miner(1, 'Iron Ore'), machine(2, 'Iron Ingot'), merger(3), splitter(4), splitter(5),
            machine(6, 'Iron Plate'), sink(7),
        ],
        links: [
            link(1, 2), link(2, 3), link(3, 4), link(4, 5), link(5, 3), link(4, 6), link(5, 7),
            link(6, 7),
        ],
    },
    storage: {
        nodes: [
            source(1, 'Iron Ingot', 45), machine(2, 'Iron Plate'), sink(3, 'Iron Plate'),
            source(4, 'Iron Ingot', 200), machine(5, 'Iron Rod'), sink(6),
            source(7, 'Iron Plate', 30), source(8, 'Screws', 80), machine(9, 'Reinforced Iron Plate'),
            sink(10),
        ],
        links: [
            link(1, 2), link(2, 3), link(4, 5, 'Item Belt Mk 3'), link(5, 6),
            link(7, 9), link(8, 9, 'Item Belt Mk 2'), link(9, 10),
        ],
    },
    fluids: {
        nodes: [
            miner(1, 'Water', 'Normal'), miner(2, 'Bauxite', 'Pure', 100, machineNode('Miner Mk.2')),
            machine(3, 'Alumina Solution'), sink(4), machine(5, 'Aluminum Scrap'),
            miner(6, 'Coal', 'Normal'), sink(7), sink(8),
            miner(9, 'Crude Oil', 'Pure'), machine(10, 'Plastic'), machine(11, 'Residual Fuel'), sink(12),
            sink(13),
        ],
        links: [
            pipe(1, 3), link(2, 3, 'Item Belt Mk 3'),
            link(3, 4, 'Item Belt Mk 1', 'Silica'), pipe(3, 5, 'Alumina Solution'),
            link(6, 5), link(5, 7, 'Item Belt Mk 2', 'Aluminum Scrap'), pipe(5, 8, 'Water'),
            pipe(9, 10), link(10, 12, 'Item Belt Mk 1', 'Plastic'),
            pipe(10, 11, 'Heavy Oil Residue'), pipe(11, 13),
        ],
    },
    overclocked: {
        nodes: [
            miner(1, 'Iron Ore', 'Normal', 250), machine(2, 'Iron Ingot', 50), machine(3, 'Iron Rod', 150),
            machine(4, 'Screws', 37.5), sink(5),
        ],
        links: [link(1, 2, 'Item Belt Mk 3'), link(2, 3), link(3, 4), link(4, 5)],
    },
    resourceLimited: {
        nodes: [
            miner(1, 'Iron Ore', 'Impure'), splitter(2), machine(3, 'Iron Ingot'), machine(4, 'Iron Ingot'),
            merger(5), machine(6, 'Iron Plate'), machine(7, 'Reinforced Iron Plate'), sink(8),
            machine(9, 'Screws'),
        ],
        links: [
            link(1, 2), link(2, 3), link(2, 4), link(3, 5), link(4, 5), link(5, 6), link(6, 7),
            link(7, 8),
        ],
    },
    longChain: {
        nodes: [
            miner(0, 'Iron Ore', 'Pure'),
            ...Array.from({ length: 40 }, (_, i) => (i % 2 ? merger(i + 1) : splitter(i + 1))),
            machine(41, 'Iron Ingot'),
        ],
        links: Array.from({ length: 41 }, (_, i) => link(i, i + 1)),
    },
});

// Engine stand-in: just the fields analyzeGraph / recalculateStorageContainers read.
const makeEngine = (nodes, links) => {
    const t = {
        graphData: { nodes, links },
        tables: () => tables,
    };
    t.id = nextFreeId(nodes);
    assignMissingIds(t, nodes);
    rebuildAdjacency(t);
    return t;
};

const ids = (list) => (list || []).map((x) => (x && typeof x === 'object' ? x.id : x));

const snapNodes = (t) =>
    Object.fromEntries(t.graphData.nodes.map((n) => [n.id, {
        efficiency: n.efficiency,
        overclock: n.overclock,
        optimumOverclock: n.optimumOverclock,
        itemsPerMinute: n.itemsPerMinute,
        itemThroughPut: n.itemThroughPut,
        internalError: n.internalError,
        allowedIn: n.allowedIn,
        allowedOut: n.allowedOut,
        containedItems: ids(n.containedItems),
        childProvides: (n.childProvides || []).map((p) => [p.item.item.id, p.source]),
        hasSources: n.hasSources && n.hasSources.size,
        hasIconLookup: !!n.itemIconLookup,
    }]));

const snapLinks = (t) =>
    t.graphData.links.map((l) => ({
        link: `${l.source.id}->${l.target.id}`,
        itemThroughPut: l.itemThroughPut,
        forceOverwritable: l.forceOverwritable,
        tempIndex: l.tempIndex,
        hasIconLookup: !!l.itemIconLookup,
    }));

// The app's sequence: updateGraph (recalculateStorageContainers), then
// analyze (analyzeGraph), then updateGraph again.
const run = (t, optimize) => {
    const out = {};
    try {
        recalculateStorageContainers(t);
        analyzeGraph(t, optimize);
        out.afterAnalyze = { nodes: snapNodes(t), links: snapLinks(t), groups: t.singleToGroupNodeLookup };
        recalculateStorageContainers(t);
        out.afterUpdate = { nodes: snapNodes(t) };
    } catch (e) {
        out.error = String(e && e.message);
    }
    return out;
};

const loadCompact = (name) => {
    const compact = compactGraphs()[name];
    const { nodes, links } = deserializeGraphFromShare(migrateCompactFromIds(compact, tables), tables);
    return makeEngine(nodes, links);
};

const loadDefault = () => {
    const { nodes, links } = fromDocument(loadDefaultGraph(), tables);
    return makeEngine(nodes, links);
};

const GRAPH_NAMES = [
    'chain', 'splitterMerger', 'loop', 'machineLoop', 'storage', 'fluids',
    'overclocked', 'resourceLimited', 'longChain',
];

describe('rate calculation (characterization)', () => {
    for (const optimize of [false, true]) {
        it(`default graph, optimize=${optimize}`, () => {
            expect(run(loadDefault(), optimize)).toMatchSnapshot();
        });
        for (const name of GRAPH_NAMES) {
            it(`${name}, optimize=${optimize}`, () => {
                expect(run(loadCompact(name), optimize)).toMatchSnapshot();
            });
        }
    }

    it('solves a loop through a machine (byproduct fed back to its own input)', () => {
        // 30 acid/min from outside + the blender's 10/min byproduct = the 40
        // it needs: it runs at 100 % and makes 25 cells/min.
        const merger = (id) => ({ id, kind: 'logistic', nodeId: machineNode('Merger'), overclock: 100 });
        const compact = {
            nodes: [
                source(1, 'Sulfuric Acid', 30), source(2, 'Uranium', 50), source(3, 'Concrete', 15),
                merger(4), machine(5, 'Encased Uranium Cell'), sink(6),
            ],
            links: [
                pipe(1, 4), pipe(4, 5), link(2, 5, 'Item Belt Mk 2'), link(3, 5),
                link(5, 6, 'Item Belt Mk 2', 'Encased Uranium Cell'), pipe(5, 4, 'Sulfuric Acid'),
            ],
        };
        const { nodes, links } = deserializeGraphFromShare(migrateCompactFromIds(compact, tables), tables);
        const t = makeEngine(nodes, links);
        recalculateStorageContainers(t);
        analyzeGraph(t, false);
        const byId = Object.fromEntries(t.graphData.nodes.map((n) => [n.id, n]));
        const cell = item('Encased Uranium Cell');
        const acid = item('Sulfuric Acid');
        expect(byId[5].efficiency).toBeCloseTo(1, 6);
        expect(byId[5].itemsPerMinute[cell]).toBeCloseTo(25, 6);
        expect(byId[5].itemsPerMinute[acid]).toBeCloseTo(10, 6);
        expect(byId[4].itemsPerMinute[acid]).toBeCloseTo(40, 6);
        const toSink = t.graphData.links.find((l) => l.source.id === 5 && l.target.id === 6);
        expect(Object.keys(toSink.itemThroughPut)).toEqual([String(cell)]);
        expect(toSink.itemThroughPut[cell].actual).toBeCloseTo(25, 6);
    });

    it('is stable when analyzed twice', () => {
        const t = loadCompact('splitterMerger');
        const first = run(t, false);
        const second = run(t, false);
        expect(second).toEqual(first);
    });
});
