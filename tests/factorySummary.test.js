// Factory summary (src/graph/factorySummary.js) on analysed graphs.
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
import { groupProblems, summarizeFactory } from '../src/graph/factorySummary.js';

let tables;

beforeAll(() => {
    setActivePinia(createPinia());
    const db = useDatabaseStore();
    db.load();
    tables = db.tables;
});

const byName = (table, name) => {
    const row = tables[table].find((r) => r.name === name);
    if (!row) throw new Error(`no ${table} ${name}`);
    return row.id;
};
const itemId = (name) => byName('item', name);
const spring = (itemName) => tables.spring.find((s) => s.item.name === itemName).id;

// compact graph DSL in format 0.02, like tests/rateSolver.test.js
const miner = (id, itemName, purity = 'Normal', instance = null) =>
    ({ id, kind: 'miner', springId: spring(itemName), purity, overclock: 100, instanceId: instance });
const machine = (id, recipeName, overclock = 100) =>
    ({ id, kind: 'recipe', recipeId: byName('recipe', recipeName), overclock });
const splitter = (id) => ({ id, kind: 'logistic', nodeId: byName('machine_node', 'Splitter'), overclock: 100 });
const sink = (id) => ({ id, kind: 'storage', mode: 'sink', itemId: null, rate: 60, overclock: 100 });
const link = (sourceId, targetId, belt = 'Item Belt Mk 1') =>
    ({ sourceId, targetId, instanceId: byName('path_type', belt), carriesItem: null });

const analyse = ({ nodes, links }) => {
    const t = { graphData: { nodes, links }, tables: () => tables };
    t.id = nextFreeId(nodes);
    assignMissingIds(t, nodes);
    rebuildAdjacency(t);
    recalculateStorageContainers(t);
    analyzeGraph(t);
    recalculateStorageContainers(t);
    return summarizeFactory(t.graphData);
};

const fromCompact = (compact) =>
    analyse(deserializeGraphFromShare(migrateCompactFromIds(compact, tables), tables));

const round = (rows) => rows.map((row) => ({ ...row, rate: Math.round(row.rate * 100) / 100 }));
const kinds = (summary) => summary.problems.map((p) => [p.kind, p.status, p.nodeId]);

describe('summarizeFactory', () => {
    it('summarises the default graph', () => {
        const summary = analyse(fromDocument(loadDefaultGraph(), tables));

        // only the Modular Frame leaves: surplus that backs up on belts is
        // not an output
        expect(round(summary.outputs)).toEqual([{ item: itemId('Modular Frame'), rate: 0.14 }]);
        expect(summary.inputs).toHaveLength(1);
        expect(summary.inputs[0].item).toBe(itemId('Iron Ore'));
        expect(summary.inputs[0].rate).toBeCloseTo(120);
        expect(summary.inputs[0].used).toBeCloseTo(60.3);

        const counts = Object.fromEntries(summary.machines.map((m) => [m.instance.name, m.count]));
        expect(counts).toEqual({
            'Miner Mk.1': 1,
            'Assembler Mk.1': 2,
            'Constructor Mk.1': 4,
            'Smelter Mk.1': 3,
            Merger: 1,
            Splitter: 2,
        });
        expect(summary.machines[0].category).toBe('extractor');
        expect(summary.machineCount).toBe(10);

        // the Iron Rod constructor (54%) and the Reinforced Iron Plate
        // assembler (90%) are underfed
        expect(kinds(summary)).toEqual([
            ['underfed', 'under', 1],
            ['underfed', 'under', 2],
        ]);
        const rod = summary.problems[0];
        expect(rod.items).toEqual([itemId('Iron Ingot')]);
        expect(rod.efficiency).toBeCloseTo(0.536);
        expect(rod.actual).toBeCloseTo(20.1);
        expect(rod.max).toBeCloseTo(37.5);
    });

    it('lists the problems of a hand-built graph', () => {
        const summary = fromCompact({
            nodes: [
                // pure Mk.2 miner (240/min) on a Mk.1 belt (60/min)
                miner(1, 'Iron Ore', 'Pure', byName('machine_node', 'Miner Mk.2')),
                machine(2, 'Iron Ingot'),
                machine(3, 'Iron Plate'),
                sink(4),
                // nothing feeds its screws
                machine(5, 'Reinforced Iron Plate'),
                // no links at all
                machine(6, 'Iron Rod'),
                // a splitter going nowhere, a sink receiving nothing
                splitter(7),
                sink(8),
                miner(9, 'Limestone'),
            ],
            links: [
                link(1, 2), link(2, 3), link(3, 4), link(3, 5), link(9, 7), link(5, 8),
            ],
        });

        expect(kinds(summary)).toEqual([
            ['missingInput', 'idle', 5],
            ['overCapacity', 'over', 2],
            ['unconnected', 'idle', 6],
            ['noOutput', 'idle', 7],
            ['sinkEmpty', 'idle', 8],
        ]);
        expect(summary.problems[0].items).toEqual([itemId('Screws')]);
        const belt = summary.problems[1];
        expect(belt.link.source.id).toBe(1);
        expect(belt.items).toEqual([itemId('Iron Ore')]);
        expect(belt.max).toBe(60);
        expect(belt.actual).toBeGreaterThan(60);

        // plates go to the sink (and the starved assembler), limestone ends
        // in the dead-end splitter
        const outputs = Object.fromEntries(round(summary.outputs).map((o) => [o.item, o.rate]));
        expect(Object.keys(outputs).map(Number).sort()).toEqual(
            [itemId('Iron Plate'), itemId('Limestone')].sort(),
        );
        expect(summary.inputs.map((i) => i.item).sort()).toEqual(
            [itemId('Iron Ore'), itemId('Limestone')].sort(),
        );
        expect(summary.machineCount).toBe(6);
    });

    it('is empty for an empty graph', () => {
        expect(summarizeFactory({ nodes: [], links: [] })).toEqual({
            outputs: [], inputs: [], machines: [], machineCount: 0, problems: [], problemGroups: [],
        });
    });
});

describe('groupProblems', () => {
    it('groups alike problems of a graph', () => {
        const summary = fromCompact({
            nodes: [
                // three unconnected Iron Rod constructors, one overclocked:
                // same recipe, same group
                machine(1, 'Iron Rod'),
                machine(2, 'Iron Rod', 150),
                machine(3, 'Iron Rod'),
                machine(4, 'Iron Plate'),
                // two plate machines fed by one miner: both underfed alike
                miner(5, 'Iron Ore'),
                machine(6, 'Iron Ingot'),
                splitter(7),
                machine(8, 'Iron Plate'),
                machine(9, 'Iron Plate'),
            ],
            links: [link(5, 6), link(6, 7), link(7, 8), link(7, 9)],
        });

        const groups = summary.problemGroups;
        expect(groups.map((g) => [g.kind, g.count, g.problems.map((p) => p.nodeId)])).toEqual([
            ['underfed', 2, [8, 9]],
            ['unconnected', 3, [1, 2, 3]],
            ['unconnected', 1, [4]],
        ]);
        expect(groups[0].items).toEqual([itemId('Iron Ingot')]);
        expect(groups[0].efficiency.min).toBeCloseTo(groups[0].efficiency.max);
        expect(groups[1].efficiency).toBeUndefined();
        // every problem is in exactly one group
        expect(groups.reduce((n, g) => n + g.count, 0)).toBe(summary.problems.length);
    });

    it('keeps kind order, biggest group first, and ranges the numbers', () => {
        const p = (kind, subject, efficiency) =>
            ({ kind, status: 'under', subject, items: [1], efficiency });
        const groups = groupProblems([
            p('missingInput', 'recipe:9', 0),
            p('underfed', 'recipe:1', 0.5),
            p('underfed', 'recipe:2', 0.7),
            p('underfed', 'recipe:2', 0.4),
        ]);
        expect(groups.map((g) => [g.kind, g.subject, g.count])).toEqual([
            ['missingInput', 'recipe:9', 1],
            ['underfed', 'recipe:2', 2],
            ['underfed', 'recipe:1', 1],
        ]);
        expect(groups[1].efficiency).toEqual({ min: 0.4, max: 0.7 });
        expect(groups[1].actual).toBeUndefined();
    });
});
