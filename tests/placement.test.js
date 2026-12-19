import { describe, expect, it } from 'vitest';
import { findFreeSpot } from '../src/graph/placement.js';

describe('findFreeSpot', () => {
    it('uses the snapped centre when it is free', () => {
        expect(findFreeSpot([], [130, -40])).toEqual([100, 0]);
    });

    it('never returns a spot on top of an existing node', () => {
        const nodes = [];
        for (let n = 0; n < 12; n++) {
            const [x, y] = findFreeSpot(nodes, [0, 0]);
            nodes.forEach((other) => {
                const far = Math.abs(other.fx - x) >= 200 || Math.abs(other.fy - y) >= 200;
                expect(far).toBe(true);
            });
            nodes.push({ fx: x, fy: y });
        }
    });

    it('stays near the centre', () => {
        const nodes = [{ fx: 0, fy: 0 }];
        const [x, y] = findFreeSpot(nodes, [0, 0]);
        expect(Math.hypot(x, y)).toBe(200);
    });

    it('reads x/y when a node is not pinned', () => {
        const nodes = [{ x: 0, y: 0, fx: null, fy: null }];
        expect(findFreeSpot(nodes, [0, 0])).not.toEqual([0, 0]);
    });
});
