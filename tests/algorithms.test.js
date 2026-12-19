import { describe, expect, it } from 'vitest';
import { stronglyConnectedComponents } from '../src/graph/algorithms.js';

describe('stronglyConnectedComponents', () => {
    it('finds loops and emits components after their successors', () => {
        const graph = {
            1: new Set(['2']),
            2: new Set(['3']),
            3: new Set(['2', '4']),
            4: new Set(['5']),
        };
        expect(stronglyConnectedComponents(graph)).toEqual([['5'], ['4'], ['3', '2'], ['1']]);
    });

    it('handles very long chains without overflowing the stack', () => {
        const n = 200000;
        const graph = {};
        for (let i = 0; i < n; i++) graph[i] = [String(i + 1)];
        const result = stronglyConnectedComponents(graph);
        expect(result).toHaveLength(n + 1);
        expect(result[0]).toEqual([String(n)]);
        expect(result[n]).toEqual(['0']);
    });
});
