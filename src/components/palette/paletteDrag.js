// Drag and drop from the palette to the canvas (HTML5 drag and drop, so
// desktop only; touch adds with a tap). The drag carries a small entry
// reference, { kind, id, purity }, that useAddNode().addAt() turns into a
// node payload.

export const PALETTE_MIME = 'application/x-satisgraphtory-entry';

export function startPaletteDrag(event, entryRef) {
    if (!event.dataTransfer) return;
    event.dataTransfer.setData(PALETTE_MIME, JSON.stringify(entryRef));
    event.dataTransfer.effectAllowed = 'copy';
}

// Whether a drag over the canvas comes from the palette.
export const isPaletteDrag = (event) =>
    !!event.dataTransfer && Array.from(event.dataTransfer.types || []).includes(PALETTE_MIME);

// The entry reference of a drop, or null.
export function readPaletteDrop(event) {
    const raw = event.dataTransfer && event.dataTransfer.getData(PALETTE_MIME);
    if (!raw) return null;
    try {
        const entryRef = JSON.parse(raw);
        return entryRef && typeof entryRef.kind === 'string' ? entryRef : null;
    } catch {
        return null;
    }
}
