// Inputs for tests/codec.test.js. The encoded strings for these inputs were
// recorded with the pre-T11 dependencies (Base64 1.1, pako 1, flatted 2) in
// tests/fixtures/codec.json.
import { loadDefaultGraph } from '../src/data/defaultGraph.js';

const shared = { name: 'shared object', list: [1, 2, 3] };

export const documentCases = () => ({
    // The graph first-time visitors see (format 0.02).
    defaultGraph: loadDefaultGraph(),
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
