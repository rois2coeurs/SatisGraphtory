// The recipe of a node as rows per cycle, and per-minute rates from it.

// { time, outputs, inputs } of the node's recipe (rows of { item,
// quantityPerCycle }, the main product first), or null when it has none
// (splitters, mergers, storage).
export function recipeInfo(node) {
    const data = node.data;
    if (!data) return null;

    if (data.node) {
        const purity = (data.recipe.purities || []).find(p => p.name === data.purity);
        if (!purity) return null;
        return {
            time: 60,
            outputs: [{ item: data.recipe.item, quantityPerCycle: purity.quantity }],
            inputs: [],
        };
    }

    const recipe = data.recipe;
    if (!recipe || recipe.quantity == null || !recipe.time) return null;
    return {
        time: recipe.time,
        outputs: [
            { item: recipe.item, quantityPerCycle: recipe.quantity },
            ...(recipe.byproducts || []).map(b => ({ item: b.item, quantityPerCycle: b.quantity })),
        ],
        inputs: (recipe.inputs || []).map(inp => ({ item: inp.item, quantityPerCycle: inp.quantity })),
    };
}

// Items per minute of `quantityPerCycle` of recipe `info` on `node`'s tier,
// at 100% overclock.
export function baseRatePerMinute(node, info, quantityPerCycle) {
    const speed = (node.instance && node.instance.speed) || 100;
    return (quantityPerCycle / info.time) * 60 * (speed / 100);
}
