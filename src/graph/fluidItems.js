// Items transported by pipe in-game, and whose recipe quantities in
// globalData.js are stored 1000x too large (see database.js's
// normalizeFluidRecipeQuantities). Matched by name since the dataset has
// no explicit item "form" (solid/fluid) field.
import { rowById } from './tableIndex';

const FLUID_ITEM_NAMES = new Set([
    "Water",
    "Crude Oil",
    "Heavy Oil Residue",
    "Fuel",
    "Liquid Biofuel",
    "Turbofuel",
    "Rocket Fuel",
    "Ionized Fuel",
    "Nitric Acid",
    "Sulfuric Acid",
    "Alumina Solution",
    "Dissolved Silica",
    "Nitrogen Gas",
]);

export const isFluidItem = (item) => !!item && FLUID_ITEM_NAMES.has(item.name);

export const isFluidItemId = (itemId, itemsTable) =>
    isFluidItem(rowById(itemsTable, itemId));

// Link transport family carrying `item`: 'pipe' for fluids, else 'belt'.
export const transportTypeForItem = (item) =>
    isFluidItem(item) ? 'pipe' : 'belt';
