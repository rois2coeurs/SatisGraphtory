// Old share links and autosaves must keep loading the same way. The codes in
// fixtures/saveCodes.js were produced by earlier versions of the app; the
// snapshot pins what they decode to (recorded before format 0.03).
import { beforeAll, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useDatabaseStore } from '../src/stores/database.js';
import { decodeDocument, decodeShareCode } from '../src/graph/codec.js';
import { fromDocument } from '../src/graph/snapshot.js';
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
