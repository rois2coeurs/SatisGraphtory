// Splits a machine's recipes into the palette's groups.
//
// Alternate recipes: the game names every alternate "Alternate: ...". The
// dataset's player_unlock link is not a reliable flag: Turbofuel has one (it
// is unlocked through the MAM) but is a standard recipe, and "Alternate: Pure
// Aluminum Ingot" has none.
export const isAlternateRecipe = (recipe) => /^Alternate:/.test(recipe.name);

// The name without the "Alternate: " prefix (the group header says it).
export const shortRecipeName = (recipe) => recipe.name.replace(/^Alternate:\s*/, '');

// Items only found in the world (FICSMAS gifts, creature remains, alien
// protein, power slugs): recipes using them are event or alien recipes,
// listed last behind a toggle.
const SPECIAL_INPUT_KEYS = new Set([
    'Desc_Gift_C',
    'Desc_HogParts_C',
    'Desc_SpitterParts_C',
    'Desc_StingerParts_C',
    'Desc_HatcherParts_C',
    'Desc_AlienProtein_C',
    'Desc_Crystal_C',
    'Desc_Crystal_mk2_C',
    'Desc_Crystal_mk3_C',
]);

export const isSpecialRecipe = (recipe) =>
    (recipe.inputs || []).some((input) => SPECIAL_INPUT_KEYS.has(input.item.key));

const byProductThenName = (a, b) =>
    a.item.name.localeCompare(b.item.name) || a.name.localeCompare(b.name);

// { standard, alternate, special }: each sorted by product name, then name.
// Special recipes go to `special` even when they are alternates.
export function groupRecipes(recipes) {
    const groups = { standard: [], alternate: [], special: [] };
    recipes.forEach((recipe) => {
        if (isSpecialRecipe(recipe)) groups.special.push(recipe);
        else if (isAlternateRecipe(recipe)) groups.alternate.push(recipe);
        else groups.standard.push(recipe);
    });
    Object.values(groups).forEach((list) => list.sort(byProductThenName));
    return groups;
}
