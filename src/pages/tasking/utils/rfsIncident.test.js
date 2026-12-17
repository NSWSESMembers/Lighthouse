import { describe, it, expect } from 'vitest';
import { rfsAlertLevel, rfsIncidentRows, rfsIncidentShapes } from './rfsIncident.js';

const feature = (properties, geometry) => ({ type: 'Feature', properties, geometry });

describe('rfsAlertLevel', () => {
  it('reads the level from category', () => {
    const level = rfsAlertLevel(feature({ category: 'Watch and Act' }));
    expect(level.name).toBe('Watch and Act');
    expect(level.shape).toBe('triangle');
  });

  it('ranks the levels lowest to highest', () => {
    const ranks = ['Not Applicable', 'Advice', 'Watch and Act', 'Emergency Warning'].map(
      (category) => rfsAlertLevel(feature({ category })).rank,
    );
    expect(ranks).toEqual([0, 1, 2, 3]);
  });

  it('treats a missing or unknown level as Not Applicable', () => {
    expect(rfsAlertLevel(feature({}))).toMatchObject({ name: 'Not Applicable', rank: 0 });
    expect(rfsAlertLevel(feature({ category: 'Something New' }))).toMatchObject({
      name: 'Something New',
      rank: 0,
      shape: 'diamond',
    });
    expect(rfsAlertLevel(undefined).rank).toBe(0);
  });
});

describe('rfsIncidentShapes', () => {
  it('reads a Point as [lat, lng]', () => {
    const shapes = rfsIncidentShapes(feature({}, { type: 'Point', coordinates: [151.1, -33.8] }));
    expect(shapes).toEqual({ points: [[-33.8, 151.1]], areas: [] });
  });

  it('walks the nested GeometryCollection of fire areas', () => {
    const ring = [[151, -33], [151.1, -33], [151.1, -33.1], [151, -33]];
    const shapes = rfsIncidentShapes(
      feature({}, {
        type: 'GeometryCollection',
        geometries: [
          { type: 'Point', coordinates: [151.05, -33.05] },
          { type: 'GeometryCollection', geometries: [
            { type: 'Polygon', coordinates: [ring] },
            { type: 'Polygon', coordinates: [ring] },
          ] },
        ],
      }),
    );
    expect(shapes.points).toEqual([[-33.05, 151.05]]);
    expect(shapes.areas).toHaveLength(2);
    expect(shapes.areas[0][0][0]).toEqual([-33, 151]);
  });

  it('reads MultiPolygons and skips broken geometry', () => {
    const ring = [[151, -33], [151.1, -33], [151.1, -33.1], [151, -33]];
    const shapes = rfsIncidentShapes(
      feature({}, {
        type: 'GeometryCollection',
        geometries: [
          { type: 'MultiPolygon', coordinates: [[ring], [ring]] },
          { type: 'Polygon', coordinates: [[[151, -33]]] },
          { type: 'Point', coordinates: [null, null] },
          { type: 'Point' },
          null,
        ],
      }),
    );
    expect(shapes.points).toEqual([]);
    expect(shapes.areas).toHaveLength(2);
  });

  it('copes with no geometry', () => {
    expect(rfsIncidentShapes(feature({}, null))).toEqual({ points: [], areas: [] });
    expect(rfsIncidentShapes(undefined)).toEqual({ points: [], areas: [] });
  });
});

describe('rfsIncidentRows', () => {
  it('splits the description into rows, without the alert level', () => {
    const rows = rfsIncidentRows(
      feature({
        description:
          'ALERT LEVEL: Advice <br />LOCATION: Example Rd, Demo Flats 2999 <br />COUNCIL AREA: Demo Shire <br />STATUS: Being controlled <br />TYPE: Grass Fire <br />FIRE: Yes <br />SIZE: 12 ha <br />RESPONSIBLE AGENCY: Rural Fire Service <br />UPDATED: 5 Oct 2026 14:31',
      }),
    );
    expect(rows).toEqual([
      ['Location', 'Example Rd, Demo Flats 2999'],
      ['Council area', 'Demo Shire'],
      ['Status', 'Being controlled'],
      ['Type', 'Grass Fire'],
      ['Fire', 'Yes'],
      ['Size', '12 ha'],
      ['Responsible agency', 'Rural Fire Service'],
      ['Updated', '5 Oct 2026 14:31'],
    ]);
  });

  it('moves the time of a major fire update into the value, with its link', () => {
    const rows = rfsIncidentRows(
      feature({
        description:
          "SIZE: 17 ha <br />MAJOR FIRE UPDATE AS AT 5 Oct 2026 3:36AM: <a href='https://example.invalid/mfu?id=1' target='_blank'> More information</a><br />UPDATED: 5 Oct 2026 13:49",
      }),
    );
    expect(rows[1]).toEqual([
      'Major fire update',
      "5 Oct 2026 3:36AM: <a href='https://example.invalid/mfu?id=1' target='_blank'> More information</a>",
    ]);
    expect(rows[2]).toEqual(['Updated', '5 Oct 2026 13:49']);
  });

  it('leaves out empty values and keeps text with no label', () => {
    expect(rfsIncidentRows(feature({ description: 'SIZE: <br />Crews are on scene<br>' }))).toEqual([
      ['Details', 'Crews are on scene'],
    ]);
    expect(rfsIncidentRows(feature({}))).toEqual([]);
  });
});
