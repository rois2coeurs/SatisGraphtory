// Text encoding of a saved graph, shared by autosave (localStorage) and
// share links (URL hash).
//
// A document is { satisgraphtory: { version }, graphData, playerData, secret }
// where graphData is the compact form from shareSerialization.js. It is
// flatted-stringified, deflated and base64-encoded. Share links use the
// URL-safe base64 alphabet without padding; autosaves use plain base64.
import { parse, stringify } from 'flatted/esm';
import pako from 'pako';
import Base64 from 'Base64';

export const FORMAT_VERSION = 0.02;

export const documentVersion = (doc) =>
    (doc && doc.satisgraphtory && doc.satisgraphtory.version) || 0;

// Wrap a compact graph in a document of the current format version.
export const makeDocument = (compact) => ({
    satisgraphtory: { version: FORMAT_VERSION },
    graphData: compact,
    playerData: {},
    secret: {},
});

const toBase64Url = (base64) =>
    base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const fromBase64Url = (base64url) => {
    let base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4;
    if (pad) base64 += '='.repeat(4 - pad);
    return base64;
};

// Document -> uncompressed text, and that text -> stored string.
export const serializeDocument = (doc) => stringify(doc);
export const compressText = (text) =>
    Base64.btoa(pako.deflate(text, { to: 'string' }));

// Document -> stored string (autosave format).
export const encodeDocument = (doc) => compressText(serializeDocument(doc));

// Stored string -> document. Throws on malformed input.
export const decodeDocument = (encoded) =>
    parse(pako.inflate(Base64.atob(encoded), { to: 'string' }));

// Compact graph -> share code (the part of a share link after '#').
export const buildShareCode = (compact) =>
    toBase64Url(encodeDocument(makeDocument(compact)));

// Share code (possibly percent-encoded) -> document. Throws on malformed
// input.
export const decodeShareCode = (code) =>
    decodeDocument(fromBase64Url(decodeURIComponent(code)));
