// Output ports (ports.js) and the belts drawn from them (linkView.js).
import { beforeAll, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useDatabaseStore } from '../src/stores/database.js';
import { buildRecipeNodePayload } from '../src/graph/nodePayloads.js';
import { PORT_X, outputPorts, portPosition, portY } from '../src/graph/ports.js';
import { linkGeometry } from '../src/graph/render/linkView.js';

let tables;

beforeAll(() => {
    setActivePinia(createPinia());
    const db = useDatabaseStore();
    db.load();
    tables = db.tables;
});

const itemId = (name) => tables.item.find((i) => i.name === name).id;
const machine = (recipeName, at = {}) => ({
    ...buildRecipeNodePayload(tables.recipe.find((r) => r.name === recipeName), tables),
    x: 0,
    y: 0,
    ...at,
});

describe('outputPorts', () => {
    it('lists the main product, then the byproducts', () => {
        expect(outputPorts(machine('Plastic')).map((p) => p.name))
            .toEqual(['Plastic', 'Heavy Oil Residue']);
    });

    it('is empty for a machine with one output', () => {
        expect(outputPorts(machine('Iron Ingot'))).toEqual([]);
    });

    it('stacks the ports on the right edge', () => {
        const refinery = machine('Plastic');
        const top = portPosition(refinery, itemId('Plastic'));
        const bottom = portPosition(refinery, itemId('Heavy Oil Residue'));
        expect(top.x).toBe(PORT_X);
        expect(top.y).toBeLessThan(bottom.y);
        expect(bottom.y).toBe(portY(1, 2));
        expect(portPosition(refinery, itemId('Iron Ore'))).toBeNull();
    });
});

describe('linkGeometry from an output port', () => {
    it('starts at the port of the item the link carries', () => {
        const source = machine('Plastic');
        const target = machine('Petroleum Coke', { x: 600, y: 0 });
        const link = { source, target, carriesItem: itemId('Heavy Oil Residue') };
        const { x1, y1, x2 } = linkGeometry(link);
        expect(y1).toBe(portY(1, 2));
        expect(x1).toBeGreaterThanOrEqual(PORT_X);
        expect(x2).toBeLessThan(600);
    });

    it('starts at the main product port for a link naming no item', () => {
        const source = machine('Plastic');
        const target = machine('Iron Plate', { x: 600, y: 0 });
        expect(linkGeometry({ source, target, carriesItem: null }).y1).toBe(portY(0, 2));
    });

    it('is unchanged for a machine without ports', () => {
        const source = machine('Iron Ingot');
        const target = machine('Iron Plate', { x: 600, y: 0 });
        expect(linkGeometry({ source, target, carriesItem: null }).y1).toBe(0);
    });
});

describe('linkGeometry for nodes without a recipe item', () => {
    it('does not throw for a source whose recipe has no item', () => {
        const source = { data: { recipe: {} }, x: 0, y: 0 };
        const target = machine('Iron Plate', { x: 600, y: 0 });
        expect(() => linkGeometry({ source, target, carriesItem: null })).not.toThrow();
    });
});
