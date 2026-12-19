// Every row a save can reference has a stable key (the game ClassName where
// there is one), unique within its table. Saves (format 0.03+) store these
// keys instead of positional ids.
import { describe, expect, it } from 'vitest';
import globalData from '../src/data/globalData.js';

const KEYED_TABLES = ['item', 'recipe', 'machine_node', 'path_type', 'spring'];

describe('stable row keys', () => {
    for (const table of KEYED_TABLES) {
        it(`${table} rows have unique keys`, () => {
            const keys = globalData[table].map((row) => row.key);
            keys.forEach((key) => expect(typeof key === 'string' && key.length > 0).toBe(true));
            expect(new Set(keys).size).toBe(keys.length);
        });
    }

    it('item keys match their icon class names', () => {
        globalData.item.forEach((item) => {
            expect(item.icon).toBe(`icons/${item.key}.png`);
        });
    });

    it('a few well-known keys', () => {
        const byKey = (table, key) => globalData[table].find((row) => row.key === key);
        expect(byKey('recipe', 'Recipe_IronPlate_C').name).toBe('Iron Plate');
        expect(byKey('item', 'Desc_IronPlate_C').name).toBe('Iron Plate');
        expect(byKey('machine_node', 'Build_SmelterMk1_C').name).toBe('Smelter Mk.1');
        expect(byKey('path_type', 'Build_ConveyorBeltMk1_C').name).toBe('Item Belt Mk 1');
        expect(byKey('spring', 'Miner:Desc_OreIron_C')).toBeTruthy();
    });
});
