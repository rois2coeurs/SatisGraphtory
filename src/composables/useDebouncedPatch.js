// Debounces edits typed into a side-panel field: queue(node, patch) merges
// the patches of quick successive edits and calls apply(node, patch) once
// they pause for `wait` ms. Queuing for another node first applies the
// pending patch of the previous one.
export function useDebouncedPatch(apply, wait = 200) {
    let timer = null;
    let pendingNode = null;
    let pendingPatch = null;

    function flush() {
        clearTimeout(timer);
        timer = null;
        if (!pendingNode) return;
        const node = pendingNode;
        const patch = pendingPatch;
        pendingNode = null;
        pendingPatch = null;
        apply(node, patch);
    }

    return function queue(node, patch) {
        if (pendingNode && pendingNode !== node) flush();
        pendingNode = node;
        pendingPatch = { ...pendingPatch, ...patch };
        clearTimeout(timer);
        timer = setTimeout(flush, wait);
    };
}
