// Old share links and autosaves must keep loading the same way. The codes in
// fixtures/saveCodes.js were produced by earlier versions of the app; the
// snapshot pins what they decode to (recorded before format 0.03).
import { beforeAll, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useDatabaseStore } from '../src/stores/database.js';
import {
    buildShareCode, decodeDocument, decodeShareCode, FORMAT_VERSION, makeDocument,
} from '../src/graph/codec.js';
import { fromDocument, toCompact } from '../src/graph/snapshot.js';
import { loadDefaultGraph } from '../src/data/defaultGraph.js';
import * as codes from './fixtures/saveCodes.js';

let tables;

beforeAll(() => {
    setActivePinia(createPinia());
    const db = useDatabaseStore();
    db.load();
    tables = db.tables;
});

const row = (r) => (r ? [r.id, r.name || (r.item && r.item.name)] : null);

const summarizeNode = (n) => ({
    id: n.id,
    position: [n.x, n.y, n.fx, n.fy],
    overclock: n.overclock,
    transportType: n.transportType ?? null,
    machine: row(n.machine),
    instance: row(n.instance),
    upgradeTypes: (n.upgradeTypes || []).map((u) => u.id),
    recipe: row(n.data && n.data.recipe),
    purity: (n.data && n.data.purity) || null,
    storage: n.storage || null,
    allowedIn: n.allowedIn,
    allowedOut: n.allowedOut,
});

const summarizeLink = (l) => ({
    link: `${l.source.id}->${l.target.id}`,
    instance: row(l.instance),
    upgradeTypes: (l.upgradeTypes || []).map((u) => u.id),
    carriesItem: l.carriesItem ?? null,
});

const summarize = (doc) => {
    const { nodes, links } = fromDocument(doc, tables);
    return {
        version: doc.satisgraphtory.version,
        nodes: nodes.map(summarizeNode),
        links: links.map(summarizeLink),
    };
};

describe('old saves still load', () => {
    it('0.02 default graph share code', () => {
        expect(summarize(decodeShareCode(codes.defaultShare))).toMatchSnapshot();
    });
    it('0.02 default graph autosave', () => {
        expect(summarize(decodeDocument(codes.defaultAutosave)))
            .toEqual(summarize(decodeShareCode(codes.defaultShare)));
    });
    it('0.02 mixed graph share code', () => {
        expect(summarize(decodeShareCode(codes.mixedShare))).toMatchSnapshot();
    });
    it('0.02 mixed graph autosave', () => {
        expect(summarize(decodeDocument(codes.mixedAutosave)))
            .toEqual(summarize(decodeShareCode(codes.mixedShare)));
    });
    it('0.01 legacy autosave', () => {
        expect(summarize(decodeDocument(codes.legacyAutosave))).toMatchSnapshot();
    });
});

// Decode, re-encode in the current format (share code), decode again.
const reencode = (doc) => {
    const { nodes, links } = fromDocument(doc, tables);
    return decodeShareCode(buildShareCode(toCompact({ nodes, links }, tables)));
};

describe('current format (rows by key)', () => {
    // [document, what it must load as after one save in the current format]
    const fixtures = {
        '0.02 default': () => [decodeShareCode(codes.defaultShare), decodeShareCode(codes.defaultShare)],
        '0.02 mixed': () => [decodeShareCode(codes.mixedShare), decodeShareCode(codes.mixedShare)],
        // re-saving normalises the embedded rows, as re-saving in 0.02 did
        '0.01 legacy': () => [decodeDocument(codes.legacyAutosave), decodeDocument(codes.legacyResavedAutosave)],
    };
    for (const [name, load] of Object.entries(fixtures)) {
        it(`${name} survives a re-save in the current format`, () => {
            const [original, expected] = load();
            const doc = reencode(original);
            expect(doc.satisgraphtory.version).toBe(FORMAT_VERSION);
            expect({ ...summarize(doc), version: null })
                .toEqual({ ...summarize(expected), version: null });
        });
    }

    it('stores keys, not ids', () => {
        const compact = reencode(decodeShareCode(codes.mixedShare)).graphData;
        const recipe = compact.nodes.find((n) => n.kind === 'recipe');
        expect(recipe.recipeKey).toBe('Recipe_AluminaSolution_C');
        expect(recipe.instanceKey).toBe('Build_OilRefinery_C');
        expect(recipe).not.toHaveProperty('recipeId');
        const miner = compact.nodes.find((n) => n.kind === 'miner');
        expect(miner.springKey).toBe('Water Extractor:Desc_Water_C');
        const pipe = compact.links[0];
        expect(pipe.instanceKey).toBe('Build_PipelineMK2_C');
        expect(pipe.carriesItemKey).toBe('Desc_Water_C');
    });

    it('the shipped default graph matches its 0.02 version', () => {
        const doc = loadDefaultGraph();
        expect(doc.satisgraphtory.version).toBe(FORMAT_VERSION);
        expect({ ...summarize(doc), version: null })
            .toEqual({ ...summarize(decodeShareCode(codes.defaultShare)), version: null });
    });
});

describe('missing rows are skipped and reported', () => {
    const base = { x: 0, y: 0, fx: 0, fy: 0, overclock: 100, transportType: null };

    it('0.02 save with unknown ids', () => {
        const doc = {
            satisgraphtory: { version: 0.02 },
            graphData: {
                nodes: [
                    { ...base, id: 1, kind: 'recipe', recipeId: 0, instanceId: null },
                    { ...base, id: 2, kind: 'recipe', recipeId: 9999, instanceId: null },
                    { ...base, id: 3, kind: 'miner', springId: 9999, purity: 'Pure', instanceId: null },
                ],
                links: [
                    { sourceId: 1, targetId: 2, instanceId: 0, carriesItem: null },
                    { sourceId: 3, targetId: 1, instanceId: 0, carriesItem: null },
                ],
            },
        };
        const { nodes, links, problems } = fromDocument(doc, tables);
        expect(nodes.map((n) => n.id)).toEqual([1]);
        expect(links).toEqual([]);
        expect(problems).toEqual([
            'node 2: unknown recipe "#9999"',
            'node 3: unknown resource node "#9999"',
            'link 1->2: missing node',
            'link 3->1: missing node',
        ]);
    });

    it('current-format save with unknown keys', () => {
        const doc = makeDocument({
            nodes: [
                { ...base, id: 1, kind: 'recipe', recipeKey: 'Recipe_IronPlate_C', instanceKey: 'Build_Nope_C' },
                { ...base, id: 2, kind: 'logistic', nodeKey: 'Build_Nope_C', instanceKey: null },
                { ...base, id: 3, kind: 'storage', mode: 'sink', itemKey: 'Desc_Nope_C', rate: 60, instanceKey: null },
                { ...base, id: 4, kind: 'miner', springKey: 'Miner:Desc_OreIron_C', purity: 'Nope', instanceKey: null },
                { ...base, id: 5, kind: 'storage', mode: 'sink', itemKey: null, rate: 60, instanceKey: null },
            ],
            links: [
                { sourceId: 1, targetId: 5, instanceKey: 'Build_Nope_C', carriesItemKey: 'Desc_Nope_C' },
            ],
        });
        const { nodes, links, problems } = fromDocument(doc, tables);
        expect(nodes.map((n) => n.id)).toEqual([1, 5]);
        // unknown tiers fall back to the lowest one, as before
        expect(nodes[0].instance.key).toBe('Build_ConstructorMk1_C');
        expect(links[0].instance.key).toBe('Build_ConveyorBeltMk1_C');
        expect(links[0].carriesItem).toBe(null);
        expect(problems).toEqual([
            'node 2: unknown logistic building "Build_Nope_C"',
            'node 3: unknown item "Desc_Nope_C"',
            'node 4: unknown purity "Nope"',
            'link 1->5: unknown item "Desc_Nope_C"',
        ]);
    });
});
