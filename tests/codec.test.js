// Compatibility test for the share-link / autosave encoding (codec.js).
// tests/fixtures/codec.json was recorded with the pre-T11 dependencies
// (Base64 1.1, pako 1, flatted 2): stored strings must keep decoding to the
// same documents, and new encodings should stay byte-identical.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import {
    buildShareCode,
    decodeDocument,
    decodeShareCode,
    encodeDocument,
    makeDocument,
} from '../src/graph/codec.js';
import { documentCases } from './codecCases.js';
import fixtures from './fixtures/codec.json';

const cases = Object.entries(documentCases());

// The share fixtures were made when makeDocument wrote format 0.02; since
// T12 it writes 0.03. Old codes must still decode to exactly the 0.02
// document they were made from.
const makeDocument02 = (graphData) => ({
    ...makeDocument(graphData),
    satisgraphtory: { version: 0.02 },
});

// Share-code alphabet of codec.js (URL-safe base64, no padding).
const toBase64Url = (base64) =>
    base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

describe('codec compatibility', () => {
    it.each(cases)('decodes the stored autosave of %s', (name, doc) => {
        expect(decodeDocument(fixtures.autosave[name])).toEqual(doc);
    });

    it.each(cases)('decodes the stored share code of %s', (name, doc) => {
        expect(decodeShareCode(fixtures.share[name])).toEqual(makeDocument02(doc.graphData));
    });

    it.each(cases)('decodes a percent-encoded share code of %s', (name, doc) => {
        expect(decodeShareCode(encodeURIComponent(fixtures.share[name])))
            .toEqual(makeDocument02(doc.graphData));
    });

    it.each(cases)('encodes %s to the same autosave string', (name, doc) => {
        expect(encodeDocument(doc)).toBe(fixtures.autosave[name]);
    });

    // buildShareCode now writes version 0.03, so its output can't match the
    // 0.02 fixtures: the byte-identity check encodes the 0.02 document the
    // way buildShareCode does, and buildShareCode itself is checked to only
    // differ in the version.
    it.each(cases)('encodes %s to the same share code', (name, doc) => {
        expect(toBase64Url(encodeDocument(makeDocument02(doc.graphData))))
            .toBe(fixtures.share[name]);
        expect(decodeShareCode(buildShareCode(doc.graphData)))
            .toEqual(makeDocument(doc.graphData));
    });

    it.each(cases)('round-trips %s', (name, doc) => {
        expect(decodeShareCode(buildShareCode(doc.graphData)).graphData).toEqual(doc.graphData);
        expect(decodeDocument(encodeDocument(doc))).toEqual(doc);
    });

    it('decodes the legacy 0.01 default graph blob', () => {
        const doc = decodeDocument(fixtures.legacy.autosave);
        expect(doc.satisgraphtory.version).toBe(0.01);
        expect(doc.graphData.nodes).toHaveLength(14);
        const hash = createHash('sha256').update(JSON.stringify(doc)).digest('hex');
        expect(hash).toBe(fixtures.legacy.sha256);
    });

    it('round-trips a document larger than one base64 chunk', () => {
        let seed = 1;
        const noise = Array.from({ length: 20000 }, () => {
            seed = (seed * 48271) % 2147483647;
            return seed.toString(36);
        });
        const doc = { ...documentCases().empty, playerData: { noise } };
        const encoded = encodeDocument(doc);
        expect(encoded.length).toBeGreaterThan(0x10000);
        expect(decodeDocument(encoded)).toEqual(doc);
    });

    it('throws on malformed input', () => {
        expect(() => decodeShareCode('not a share code')).toThrow();
        expect(() => decodeDocument('AAAA')).toThrow();
    });
});
