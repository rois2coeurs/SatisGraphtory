import { describe, expect, it } from 'vitest';
import { filterCatalog } from '../src/components/palette/paletteFilter.js';
import {
    groupRecipes,
    isAlternateRecipe,
    shortRecipeName,
} from '../src/components/palette/recipeGroups.js';

const entry = (name, sublabel = 'Constructors', keywords = '') => ({ key: name, name, sublabel, keywords });

describe('filterCatalog', () => {
    const catalog = [
        entry('Alternate: Stitched Iron Plate', 'Assemblers', 'Reinforced Iron Plate'),
        entry('Reinforced Iron Plate', 'Assemblers', 'Reinforced Iron Plate'),
        entry('Iron Plate', 'Constructors', 'Iron Plate'),
        entry('Copper Ore', 'Miners', ''),
    ];

    it('returns nothing for an empty query', () => {
        expect(filterCatalog(catalog, '  ')).toEqual({ matches: [], total: 0 });
    });

    it('puts names starting with the query first, then word starts', () => {
        const names = filterCatalog(catalog, 'iron').matches.map((e) => e.name);
        expect(names).toEqual(['Iron Plate', 'Alternate: Stitched Iron Plate', 'Reinforced Iron Plate']);
    });

    it('needs every word, in any field', () => {
        expect(filterCatalog(catalog, 'plate assem').total).toBe(2);
        expect(filterCatalog(catalog, 'miners').matches[0].name).toBe('Copper Ore');
    });

    it('caps the matches but counts them all', () => {
        const result = filterCatalog(catalog, 'plate', 1);
        expect(result.matches).toHaveLength(1);
        expect(result.total).toBe(3);
    });
});

describe('groupRecipes', () => {
    const item = (name, key = `Desc_${name}_C`) => ({ name, key });
    const recipe = (name, product, inputs = ['Ore']) => ({
        name,
        item: item(product),
        inputs: inputs.map((n) => ({ item: item(n), quantity: 1 })),
    });

    it('splits standard, alternate and event/alien recipes', () => {
        const groups = groupRecipes([
            recipe('Alternate: Cast Screw', 'Screws'),
            recipe('Screws', 'Screws'),
            recipe('Iron Rod', 'Iron Rod'),
            recipe('Hog Protein', 'Alien Protein', ['HogParts']),
            recipe('Candy Cane', 'Candy Cane', ['Gift']),
        ]);
        expect(groups.standard.map((r) => r.name)).toEqual(['Iron Rod', 'Screws']);
        expect(groups.alternate.map((r) => r.name)).toEqual(['Alternate: Cast Screw']);
        expect(groups.special.map((r) => r.name)).toEqual(['Hog Protein', 'Candy Cane']);
    });

    it('goes by the name, not the unlock', () => {
        expect(isAlternateRecipe({ name: 'Turbofuel' })).toBe(false);
        expect(shortRecipeName({ name: 'Alternate: Pure Aluminum Ingot' })).toBe('Pure Aluminum Ingot');
    });
});
