// Inputs for tests/codec.test.js. The encoded strings for these inputs were
// recorded with the pre-T11 dependencies (Base64 1.1, pako 1, flatted 2) in
// tests/fixtures/codec.json.
// The default graph as shipped in format 0.02 (src/data/defaultGraph.js is
// 0.03 since T12), so these inputs stay the ones the fixtures were made from.
import defaultGraph02 from './fixtures/defaultGraph-0.02.json';

const shared = { name: 'shared object', list: [1, 2, 3] };

export const documentCases = () => ({
    // The graph first-time visitors saw (format 0.02).
    defaultGraph: JSON.parse(JSON.stringify(defaultGraph02)),
    empty: {
        satisgraphtory: { version: 0.02 },
        graphData: { nodes: [], links: [] },
        playerData: {},
        secret: {},
    },
    // Non-ASCII text goes through pako's UTF-8 handling.
    unicode: {
        satisgraphtory: { version: 0.02 },
        graphData: { nodes: [], links: [] },
        playerData: { note: 'Fer, usine électrique ✓ 工場 🏭', quote: '"\'\\' },
        secret: {},
    },
    // Repeated references exercise flatted's back-references.
    sharedRefs: {
        satisgraphtory: { version: 0.02 },
        graphData: { nodes: [shared, shared, { child: shared }], links: [] },
        playerData: { a: shared },
        secret: {},
    },
});
