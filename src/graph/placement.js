// Where to put a node added from the menu or search: the free spot nearest
// to the view centre, so new nodes never stack on existing ones.

// A spot is free when every node is at least `spacing` away from it along
// x or along y (nodes are about 200 units wide with their labels).
const isFree = (nodes, x, y, spacing) =>
    nodes.every((node) => {
        const nx = node.fx ?? node.x ?? 0;
        const ny = node.fy ?? node.y ?? 0;
        return Math.abs(nx - x) >= spacing || Math.abs(ny - y) >= spacing;
    });

// Searches outwards from `center` ([x, y]) in square rings of `step`, nearest
// candidates first, and returns the first free [x, y]. With `snap`, the
// centre (and so every candidate) is on the `step` grid. Falls back to the
// centre when nothing within `maxRings` rings is free.
export const findFreeSpot = (
    nodes,
    center,
    { step = 100, spacing = 200, snap = true, maxRings = 50 } = {},
) => {
    const [cx, cy] = snap
        ? center.map((v) => Math.round(v / step) * step || 0)
        : center;
    for (let ring = 0; ring <= maxRings; ring++) {
        const candidates = [];
        for (let i = -ring; i <= ring; i++) {
            for (let j = -ring; j <= ring; j++) {
                if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
                candidates.push([cx + i * step, cy + j * step]);
            }
        }
        candidates.sort(
            (a, b) => Math.hypot(a[0] - center[0], a[1] - center[1])
                - Math.hypot(b[0] - center[0], b[1] - center[1]),
        );
        const free = candidates.find(([x, y]) => isFree(nodes, x, y, spacing));
        if (free) return free;
    }
    return [cx, cy];
};
