// Text encoding of a saved graph, shared by autosave (localStorage) and
// share links (URL hash).
//
// A document is { satisgraphtory: { version }, graphData, playerData, secret }
// where graphData is the compact form from shareSerialization.js. It is
// flatted-stringified, deflated and base64-encoded. Share links use the
// URL-safe base64 alphabet without padding; autosaves use plain base64.
import { parse, stringify } from 'flatted';
import { deflate, inflate } from 'pako';

// 0.03: rows referenced by stable key. 0.02: by positional id (still
// loaded, see snapshot.js fromDocument). Older: nodes embed their rows.
export const FORMAT_VERSION = 0.03;
export const IDS_FORMAT_VERSION = 0.02;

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

// btoa/atob work on "binary strings" (one char per byte).
const bytesToBase64 = (bytes) => {
    let binary = '';
    const chunk = 0x8000; // stay below the argument-count limit
    for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
};

const base64ToBytes = (base64) => {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
};

// Document -> stored string (autosave format). pako encodes the string as
// UTF-8 before deflating.
export const encodeDocument = (doc) =>
    bytesToBase64(deflate(stringify(doc)));

// Stored string -> document. Throws on malformed input.
export const decodeDocument = (encoded) =>
    parse(inflate(base64ToBytes(encoded), { to: 'string' }));

// Compact graph -> share code (the part of a share link after '#').
export const buildShareCode = (compact) =>
    toBase64Url(encodeDocument(makeDocument(compact)));

// Share code (possibly percent-encoded) -> document. Throws on malformed
// input.
export const decodeShareCode = (code) =>
    decodeDocument(fromBase64Url(decodeURIComponent(code)));
