// Plain-language tooltip text of nodes and belts (render/describe.js).
import { describe, expect, it } from 'vitest';
import { describeLink, describeNode } from '../src/graph/render/describe.js';

const names = { 1: 'Iron Ore', 2: 'Iron Ingot', 3: 'Iron Rod' };
const itemName = (id) => names[id];
const mk1 = { name: 'Mk.1', representation: 'I' };

const smelter = (actual, max, efficiency = 1) => ({
    machine: { name: 'Smelter' },
    instance: { name: 'Smelter Mk.1', machine_version: mk1 },
    data: { recipe: { name: 'Iron Ingot', item: { id: 2, name: 'Iron Ingot' } } },
    overclock: 67,
    efficiency,
    itemsPerMinute: { 2: 20.1 },
    itemThroughPut: { 1: { actual, max } },
});

describe('describeNode', () => {
    it('explains a surplus input', () => {
        const { title, lines } = describeNode(smelter(40, 20.1), itemName);
        expect(title).toBe('Smelter Mk.1 · Iron Ingot');
        expect(lines[0]).toEqual({ text: 'Overclock 67% · running at 100%', status: 'ok' });
        expect(lines[1].text).toBe('Makes 20.1/min Iron Ingot');
        expect(lines[2]).toEqual({
            text: 'Receives 40/min Iron Ore, uses 20.1/min (+19.9 surplus)',
            status: 'over',
        });
    });

    it('explains an underfed and a missing input', () => {
        expect(describeNode(smelter(10, 20.1, 0.5), itemName).lines[2]).toEqual({
            text: 'Receives 10/min Iron Ore, needs 20.1/min (−10.1 short)',
            status: 'under',
        });
        const idle = describeNode(smelter(0, 20.1, 0), itemName).lines;
        expect(idle[0].status).toBe('idle');
        expect(idle[2].text).toBe('Receives no Iron Ore, needs 20.1/min');
    });

    it('says a balanced input is used up', () => {
        expect(describeNode(smelter(20.1, 20.1), itemName).lines[2])
            .toEqual({ text: 'Receives 20.1/min Iron Ore, uses all of it', status: 'ok' });
    });
});

describe('describeLink', () => {
    const belt = (actual, max, extra = {}) => ({
        instance: { transport_type: 'belt', machine_version: mk1 },
        itemThroughPut: { 2: { actual, max } },
        ...extra,
    });

    it('describes a belt within capacity', () => {
        expect(describeLink(belt(20.1, 60), itemName)).toEqual({
            title: 'Belt Mk.1',
            lines: [{ text: 'Carries 20.1/min Iron Ingot, max 60/min', status: 'ok' }],
        });
    });

    it('describes an overloaded belt, approximate in a loop', () => {
        const { lines } = describeLink(belt(80, 60, { forceOverwritable: true }), itemName);
        expect(lines[0]).toEqual({
            text: 'Asked to carry 80/min Iron Ingot, max 60/min (20 over capacity), approximate (in a loop)',
            status: 'over',
        });
    });

    it('describes an empty pipe', () => {
        const pipe = { instance: { transport_type: 'pipe', machine_version: mk1 } };
        expect(describeLink(pipe, itemName)).toEqual({
            title: 'Pipe Mk.1',
            lines: [{ text: 'Carries nothing yet', status: 'idle' }],
        });
    });
});
