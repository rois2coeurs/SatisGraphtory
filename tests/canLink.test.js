// canLink: whether a link can be added, and why not (edgeActions.js).
import { beforeAll, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useDatabaseStore } from '../src/stores/database.js';
import { addPath, canLink, linkCandidates, recalculateStorageContainers } from '../src/graph/edgeActions.js';
import { rebuildAdjacency } from '../src/graph/algorithms.js';
import {
    buildLogisticNodePayload,
    buildMinerNodePayload,
    buildRecipeNodePayload,
    buildStorageNodePayload,
} from '../src/graph/nodePayloads.js';

let tables;

beforeAll(() => {
    setActivePinia(createPinia());
    const db = useDatabaseStore();
    db.load();
    tables = db.tables;
});

const itemId = (name) => tables.item.find((i) => i.name === name).id;

// Engine stand-in: the fields canLink / addPath read, and an
// updateGraphHelper that derives what updateGraph would (adjacency,
// splitter/merger items) without rendering.
const makeEngine = () => {
    const engine = {
        graphData: { nodes: [], links: [] },
        nodeIn: {},
        nodeOut: {},
        tables: () => tables,
        nextId: 1,
    };
    engine.updateGraphHelper = () => {
        rebuildAdjacency(engine);
        recalculateStorageContainers(engine);
    };
    engine.add = (payload) => {
        const node = { id: engine.nextId++, overclock: 100, ...payload };
        engine.graphData.nodes.push(node);
        engine.updateGraphHelper();
        return node;
    };
    engine.recipe = (name) =>
        engine.add(buildRecipeNodePayload(tables.recipe.find((r) => r.name === name), tables));
    engine.miner = (itemName) =>
        engine.add(buildMinerNodePayload(
            tables.spring.find((s) => s.item.name === itemName), 'Normal', tables));
    engine.logistic = (name) =>
        engine.add(buildLogisticNodePayload(tables.machine_node.find((m) => m.name === name), tables));
    engine.storage = (config) => engine.add(buildStorageNodePayload(tables, config));
    return engine;
};

describe('canLink', () => {
    it('accepts a matching link and names the item it carries', () => {
        const e = makeEngine();
        const miner = e.miner('Iron Ore');
        const smelter = e.recipe('Iron Ingot');
        expect(canLink(e, miner, smelter)).toMatchObject({
            ok: true, item: itemId('Iron Ore'), transportType: 'belt',
        });
    });

    it('refuses a self-link', () => {
        const e = makeEngine();
        const smelter = e.recipe('Iron Ingot');
        expect(canLink(e, smelter, smelter)).toEqual({
            ok: false, reason: "Can't connect a node to itself",
        });
    });

    it('refuses a link that already exists', () => {
        const e = makeEngine();
        const miner = e.miner('Iron Ore');
        const smelter = e.recipe('Iron Ingot');
        expect(addPath(e, miner, smelter).ok).toBe(true);
        expect(canLink(e, miner, smelter)).toEqual({
            ok: false, reason: 'Miner is already connected to Smelter',
        });
    });

    it('refuses when the source has no free output', () => {
        const e = makeEngine();
        const rods = e.recipe('Iron Rod');
        addPath(e, rods, e.recipe('Screws'));
        expect(canLink(e, rods, e.recipe('Screws')).reason).toBe('No free output on Constructor');
    });

    it('refuses when the target has no free input', () => {
        const e = makeEngine();
        const smelter = e.recipe('Iron Ingot');
        addPath(e, e.miner('Iron Ore'), smelter);
        expect(canLink(e, e.miner('Iron Ore'), smelter).reason).toBe('No free input on Smelter');
    });

    it('refuses when the target does not use what the source makes', () => {
        const e = makeEngine();
        expect(canLink(e, e.recipe('Iron Rod'), e.recipe('Iron Ingot')).reason)
            .toBe("Smelter doesn't use Iron Rod");
    });

    it('refuses to join belts and pipes', () => {
        const e = makeEngine();
        const beltSplitter = e.logistic('Splitter');
        const beltMerger = e.logistic('Merger');
        const pipeSplitter = e.logistic('Splitter');
        const pipeMerger = e.logistic('Merger');
        addPath(e, e.miner('Iron Ore'), beltSplitter);
        addPath(e, e.miner('Iron Ore'), beltMerger);
        addPath(e, e.miner('Water'), pipeSplitter);
        addPath(e, e.miner('Water'), pipeMerger);
        expect(pipeSplitter.transportType).toBe('pipe');
        expect(canLink(e, beltSplitter, pipeMerger).reason).toBe("Can't connect a belt to a pipe");
        expect(canLink(e, pipeSplitter, beltMerger).reason).toBe("Can't connect a pipe to a belt");
    });

    it('refuses to feed an infinite source', () => {
        const e = makeEngine();
        const source = e.storage({ mode: 'source', itemId: itemId('Iron Ore'), rate: 60 });
        expect(canLink(e, e.miner('Iron Ore'), source).reason).toBe("Storage sources can't receive items");

        const container = e.storage({ mode: 'sink' });
        delete container.storage;
        container.infiniteSource = true;
        expect(canLink(e, e.miner('Iron Ore'), container).reason).toBe("Infinite sources can't receive items");
    });

    it('refuses items a restricted sink does not take', () => {
        const e = makeEngine();
        const sink = e.storage({ mode: 'sink', itemId: itemId('Iron Plate') });
        expect(canLink(e, e.miner('Iron Ore'), sink).reason).toBe('Storage only takes Iron Plate');
    });

    it('addPath leaves the graph unchanged when refused', () => {
        const e = makeEngine();
        const rods = e.recipe('Iron Rod');
        const smelter = e.recipe('Iron Ingot');
        expect(addPath(e, rods, smelter)).toMatchObject({ ok: false });
        expect(e.graphData.links).toHaveLength(0);
    });

    it('addPath replaces the reverse link', () => {
        const e = makeEngine();
        const a = e.logistic('Splitter');
        const b = e.logistic('Merger');
        addPath(e, a, b);
        expect(addPath(e, b, a).ok).toBe(true);
        expect(e.graphData.links.map((l) => [l.source.id, l.target.id])).toEqual([[b.id, a.id]]);
    });
});

describe('linkCandidates', () => {
    it('lists the nodes that can feed a missing input, nearest first', () => {
        const e = makeEngine();
        const rods = e.recipe('Iron Rod');
        Object.assign(rods, { x: 0, y: 0 });
        const far = Object.assign(e.recipe('Iron Ingot'), { x: 500, y: 0 });
        const near = Object.assign(e.recipe('Iron Ingot'), { x: 100, y: 0 });
        const busy = Object.assign(e.recipe('Iron Ingot'), { x: 50, y: 0 });
        addPath(e, busy, e.recipe('Iron Plate')); // no free output left
        e.recipe('Copper Ingot');

        const found = linkCandidates(e, rods, itemId('Iron Ingot'), 'in');
        expect(found.map((c) => c.node)).toEqual([near, far]);
        expect(found[0].distance).toBe(100);
    });

    it('lists the nodes that can take a missing output', () => {
        const e = makeEngine();
        const ingots = e.recipe('Iron Ingot');
        const plates = e.recipe('Iron Plate');
        e.recipe('Wire');
        expect(linkCandidates(e, ingots, itemId('Iron Ingot'), 'out').map((c) => c.node))
            .toEqual([plates]);
    });
});
