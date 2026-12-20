// Keyboard navigation of the canvas (graph/nodeFocus.js) and the nodes'
// accessible names (render/describe.js).
import { describe, expect, it } from 'vitest';
import { DIRECTIONS, nearestInDirection, nodeInDirection, readingOrder } from '../src/graph/nodeFocus.js';
import { nodeAriaLabel } from '../src/graph/render/describe.js';

const node = (id, x, y) => ({ id, x, y, fx: x, fy: y });

describe('readingOrder', () => {
    it('reads rows top to bottom, each left to right, tolerating small offsets', () => {
        const nodes = [node(1, 300, 0), node(2, 0, 20), node(3, 150, -10), node(4, 0, 200), node(5, -50, 210)];
        expect(readingOrder(nodes).map((n) => n.id)).toEqual([2, 3, 1, 5, 4]);
    });
    it('uses the pinned position first', () => {
        const a = { id: 1, x: 0, y: 0, fx: 500, fy: 0 };
        const b = node(2, 100, 0);
        expect(readingOrder([a, b]).map((n) => n.id)).toEqual([2, 1]);
    });
});

describe('nearestInDirection', () => {
    const from = node(0, 0, 0);
    it('picks the closest node within the cone', () => {
        const nodes = [node(1, 300, 0), node(2, 150, 40), node(3, -100, 0), node(4, 20, 200)];
        expect(nearestInDirection(from, nodes, DIRECTIONS.ArrowRight).id).toBe(2);
        expect(nearestInDirection(from, nodes, DIRECTIONS.ArrowLeft).id).toBe(3);
        expect(nearestInDirection(from, nodes, DIRECTIONS.ArrowDown).id).toBe(4);
        expect(nearestInDirection(from, nodes, DIRECTIONS.ArrowUp)).toBeNull();
    });
    it('prefers linked nodes, else any node', () => {
        const near = node(1, 100, 0);
        const linked = node(2, 400, 50);
        const engine = { nodeIn: {}, nodeOut: { 0: [linked] }, graphData: { nodes: [from, near, linked] } };
        expect(nodeInDirection(engine, from, 'ArrowRight')).toBe(linked);
        expect(nodeInDirection(engine, from, 'ArrowDown')).toBeNull();
        engine.nodeOut = {};
        expect(nodeInDirection(engine, from, 'ArrowRight')).toBe(near);
    });
});

describe('nodeAriaLabel', () => {
    const itemName = (id) => ({ 1: 'Iron Ore' })[id];
    const constructor = (efficiency) => ({
        instance: { name: 'Constructor Mk.1' },
        data: { recipe: { name: 'Iron Rod', item: { id: 3 } } },
        overclock: 134,
        efficiency,
    });
    it('names the machine, recipe and overclock', () => {
        expect(nodeAriaLabel(constructor(1), itemName)).toBe('Constructor Mk.1, Iron Rod, 134%');
    });
    it('says when it is underfed or idle', () => {
        expect(nodeAriaLabel(constructor(0.54), itemName)).toBe('Constructor Mk.1, Iron Rod, 134%, underfed (54%)');
        expect(nodeAriaLabel(constructor(0), itemName)).toBe('Constructor Mk.1, Iron Rod, 134%, not running');
    });
    it('names what a miner extracts', () => {
        const miner = { instance: { name: 'Miner Mk.1' }, data: { node: {} }, overclock: 100, efficiency: 1, itemsPerMinute: { 1: 60 } };
        expect(nodeAriaLabel(miner, itemName)).toBe('Miner Mk.1, Iron Ore, 100%');
    });
});
