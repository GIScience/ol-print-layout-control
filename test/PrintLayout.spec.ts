import {Options, ORIENTATION, PrintLayout} from '../src/ol-print-layout-control'
import Control from 'ol/control/Control';
import {Map, View} from 'ol';
import {fromLonLat, get as getProjection, toLonLat} from 'ol/proj';
import {getDistance} from 'ol/sphere';
import Projection from 'ol/proj/Projection';
import {Tile} from 'ol/layer';
import {OSM} from 'ol/source';
import 'ol/ol.css';
import {beforeEach, describe, expect, it, vi} from 'vitest'


let map: Map,
    printLayoutInstanceWithDefaultOptions: PrintLayout,
    customOptions: Readonly<Options>,
    printLayoutInstanceWithCustomOptions: PrintLayout;

beforeEach(() => {

    (PrintLayout.prototype as any).computeBbox = vi.fn().mockReturnValue([964998.5777272603,6343844.076207236,967054.8931096965,6345565.183274685]);

    const mapDiv = document.createElement('div');
    mapDiv.style.width = '300px';
    mapDiv.style.height = '400px';
    document.body.appendChild(mapDiv);

    map = new Map({
        target: mapDiv,
        view: new View({
            center: fromLonLat([8.667, 49.417]),
            zoom: 15
        })
    });

    const osmCartoLayer = new Tile({
        source: new OSM()
    });
    map.addLayer(osmCartoLayer);

    printLayoutInstanceWithDefaultOptions = new PrintLayout();

    customOptions = Object.freeze({
        orientation: ORIENTATION.LANDSCAPE,
        format: 'A0',
        margin: {top: 3, bottom: 2, left: 1, right: 0}
    });


    printLayoutInstanceWithCustomOptions = new PrintLayout(customOptions);
})

describe('PrintLayout class', () => {
    it('Is instance of ol.control.Control', () => {
        expect(printLayoutInstanceWithDefaultOptions).to.be.instanceof(Control);
    });
});

describe('PrintLayout Instance', () => {
    it('Can be added to a map', () => {
        expect(() => map.addControl(printLayoutInstanceWithDefaultOptions)).not.toThrow();
    });

    it('Can be removed from a map', () => {
        map.addControl(printLayoutInstanceWithDefaultOptions);
        expect(() => map.removeControl(printLayoutInstanceWithDefaultOptions)).not.toThrow();
    });
});

describe('PrintLayout initialize with properties', () => {

    it('has expected properties', () => {

        map.addControl(printLayoutInstanceWithCustomOptions);

        //test values
        const getter = {
            format: printLayoutInstanceWithCustomOptions.getFormat(),
            orientation: printLayoutInstanceWithCustomOptions.getOrientation(),
            margin: printLayoutInstanceWithCustomOptions.getMargin().getProperties()
        }

        //assert
        expect(getter).to.deep.equals(customOptions);
    })
});

describe('getScaleDenominator', () => {
    it('measures along the bottom edge', () => {
        map.addControl(printLayoutInstanceWithDefaultOptions);
        const printWidthInMM = 190;
        vi.spyOn(printLayoutInstanceWithDefaultOptions, 'getPrintBoxSizeInMM').mockReturnValue({width: printWidthInMM, height: 277});
        const printWidthInM = printWidthInMM / 1000;

        // bbox mocked in beforeEach (EPSG:3857)
        const [minx, miny, maxx] = (PrintLayout.prototype as any).computeBbox();
        const lowerLeft = toLonLat([minx, miny]);
        const lowerRight = toLonLat([maxx, miny]);

        const scale = printLayoutInstanceWithDefaultOptions.getScaleDenominator();
        expect(scale).toBeCloseTo(getDistance(lowerLeft, lowerRight) / printWidthInM, 6);
    });
});

describe('normalizeBboxX', () => {
    const prinLayoutControl = new PrintLayout();
    const epsg4326 = getProjection('EPSG:4326')!;
    const epsg3857 = getProjection('EPSG:3857')!;
    const HALF_WORLD_3857 = 20037508.342789244;

    it('leaves a bbox inside the world unchanged', () => {
        expect((prinLayoutControl as any).normalizeBboxX([8, 49, 9, 50], epsg4326)).toEqual([8, 49, 9, 50]);
    });

    it('shifts a bbox located entirely in another world copy back into the world', () => {
        expect((prinLayoutControl as any).normalizeBboxX([8 + 360, 49, 9 + 360, 50], epsg4326)).toEqual([8, 49, 9, 50]);
        expect((prinLayoutControl as any).normalizeBboxX([8 - 720, 49, 9 - 720, 50], epsg4326)).toEqual([8, 49, 9, 50]);
    });

    it('keeps a bbox crossing 180° continuous (maxx > 180)', () => {
        expect((prinLayoutControl as any).normalizeBboxX([170, -10, 190, 10], epsg4326)).toEqual([170, -10, 190, 10]);
    });

    it('moves a bbox crossing -180° so that minx lies inside the world', () => {
        expect((prinLayoutControl as any).normalizeBboxX([-190, -10, -170, 10], epsg4326)).toEqual([170, -10, 190, 10]);
    });

    it('normalizes in EPSG:3857', () => {
        const x = 1000;
        const bbox = (prinLayoutControl as any).normalizeBboxX([x + 2 * HALF_WORLD_3857, 0, x + 2 * HALF_WORLD_3857 + 500, 100], epsg3857);
        expect(bbox[0]).toBeCloseTo(x, 3);
        expect(bbox[2]).toBeCloseTo(x + 500, 3);
        expect(bbox[1]).toBe(0);
        expect(bbox[3]).toBe(100);
    });

    it('leaves bboxes of non-wrapping projections unchanged', () => {
        const local = new Projection({code: 'LOCAL', units: 'm', extent: [0, 0, 1000, 1000]});
        expect((prinLayoutControl as any).normalizeBboxX([1500, 0, 1600, 100], local)).toEqual([1500, 0, 1600, 100]);
    });
});
