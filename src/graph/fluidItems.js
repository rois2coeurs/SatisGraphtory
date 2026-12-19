// Items transported by pipe in-game. Item rows carry their `form` ('solid',
// 'liquid' or 'gas', from the game data); fluid recipe quantities in
// globalData.js are already in m³ (see tools/README.md).
import { rowById } from './tableIndex';

export const isFluidItem = (item) => !!item && !!item.form && item.form !== 'solid';

export const isFluidItemId = (itemId, itemsTable) =>
    isFluidItem(rowById(itemsTable, itemId));

// Link transport family carrying `item`: 'pipe' for fluids, else 'belt'.
export const transportTypeForItem = (item) =>
    isFluidItem(item) ? 'pipe' : 'belt';
