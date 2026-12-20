import { describe, expect, it } from 'vitest';
import { ZOOM_THRESHOLDS, zoomLevelFor } from '../src/graph/render/semanticZoom';
import constants from '../src/graph/constants';

describe('zoomLevelFor', () => {
    it('maps the zoom range to far / mid / full', () => {
        expect(zoomLevelFor(constants.zoomExtent[0])).toBe('far');
        expect(zoomLevelFor(ZOOM_THRESHOLDS.mid - 0.01)).toBe('far');
        expect(zoomLevelFor(ZOOM_THRESHOLDS.mid)).toBe('mid');
        expect(zoomLevelFor(ZOOM_THRESHOLDS.full - 0.01)).toBe('mid');
        expect(zoomLevelFor(1)).toBe('full');
        expect(zoomLevelFor(constants.zoomExtent[1])).toBe('full');
    });

    it('shows text from 8px on screen: the compact rate at mid, input rows at full', () => {
        // compact rate font 20 graph units, full rows 14
        expect(20 * ZOOM_THRESHOLDS.mid).toBeGreaterThanOrEqual(8);
        expect(14 * ZOOM_THRESHOLDS.full).toBeGreaterThanOrEqual(11);
    });
});
