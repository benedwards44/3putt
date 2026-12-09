import assert from 'node:assert/strict';
import { test } from 'node:test';

import { courseFromGolfCore, importableLayouts, layoutLabel, milesToKm } from './golfcore.ts';
import type { GolfCoreCourse, GolfCoreHole, GolfCoreLayout, GolfCoreTee } from './golfcore.ts';

const swatches = [
  { name: 'Blue', color: '#blue' },
  { name: 'White', color: '#white' },
  { name: 'Yellow', color: '#yellow' },
  { name: 'Red', color: '#red' },
];

let n = 0;
const makeId = () => `id${++n}`;

const PARS = [5, 4, 4, 4, 3, 4, 4, 3, 5, 4, 4, 4, 3, 5, 5, 3, 4, 4]; // par 72
const SIS = [8, 14, 6, 2, 16, 10, 4, 18, 12, 13, 3, 11, 17, 1, 7, 15, 5, 9];
const card = (count = 18): GolfCoreHole[] =>
  Array.from({ length: count }, (_, i) => ({ position: i + 1, par: PARS[i], stroke_index: count === 9 ? i + 1 : SIS[i], yards: 300 }));

const tee = (patch: Partial<GolfCoreTee>): GolfCoreTee => ({
  name: 'White',
  gender: 'M',
  yards: 6000,
  par: 72,
  rating: 68.6,
  slope: 112,
  holes: card(),
  ...patch,
});

const course = (layouts: GolfCoreLayout[]): GolfCoreCourse => ({
  slug: 'waverley-golf-club',
  name: 'Waverley Golf Club',
  url: 'https://www.golfcore.org/courses/waverley-golf-club/',
  city: 'Waverley',
  region: 'Taranaki',
  country: 'nz',
  lat: -39.78,
  lng: 174.61,
  hole_count: 18,
  par_total: 72,
  layouts,
});

const layout = (patch: Partial<GolfCoreLayout> = {}): GolfCoreLayout => ({
  name: 'Waverley Golf Club',
  par: 72,
  yards: 5789,
  holes: card(),
  tees: [tee({}), tee({ name: 'Yellow', gender: 'F', rating: 69, slope: 110 })],
  ...patch,
});

test('imports the reference card, tees, ratings and source', () => {
  const gc = course([layout()]);
  const { course: c, warnings } = courseFromGolfCore(gc, gc.layouts[0], swatches, makeId);
  assert.equal(c.name, 'Waverley Golf Club');
  assert.equal(c.holes.length, 18);
  assert.deepEqual(c.holes[0], { number: 1, par: 5, strokeIndex: 8 });
  assert.equal(c.holes.reduce((s, h) => s + h.par, 0), 72);
  assert.deepEqual(
    c.tees.map((t) => [t.name, t.color, t.courseRating, t.slopeRating, t.par]),
    [
      ['White', '#white', 68.6, 112, undefined],
      ['Yellow (Women)', '#yellow', 69, 110, undefined],
    ]
  );
  assert.deepEqual(c.source, { provider: 'golfcore', slug: 'waverley-golf-club', url: gc.url });
  assert.deepEqual(warnings, []);
});

test('men’s and women’s ratings of the same tee get distinct names', () => {
  const gc = course([
    layout({
      tees: [tee({ name: 'Yellow', gender: 'M' }), tee({ name: 'Yellow', gender: 'F', rating: 71.7 }), tee({ name: 'Yellow', gender: null })],
    }),
  ]);
  const names = courseFromGolfCore(gc, gc.layouts[0], swatches, makeId).course.tees.map((t) => t.name);
  assert.deepEqual(names, ['Yellow', 'Yellow (Women)', 'Yellow 2']);
});

test('a tee playing to a different par keeps its own par', () => {
  const gc = course([layout({ tees: [tee({ par: 72 }), tee({ name: 'Red', gender: 'F', par: 70, rating: 71.7, slope: 116 })] })]);
  const { course: c, warnings } = courseFromGolfCore(gc, gc.layouts[0], swatches, makeId);
  assert.equal(c.tees[0].par, undefined);
  assert.equal(c.tees[1].par, 70);
  assert.equal(warnings.length, 1);
});

test('falls back to a men’s tee card when the reference card is incomplete', () => {
  const broken = card().map((h, i) => (i === 3 ? { ...h, stroke_index: null } : h));
  const gc = course([layout({ holes: broken })]);
  const { course: c, warnings } = courseFromGolfCore(gc, gc.layouts[0], swatches, makeId);
  assert.equal(c.holes[3].strokeIndex, 2);
  assert.deepEqual(warnings, []);
});

test('rejects a card with duplicate stroke indexes and warns', () => {
  const dup = card().map((h) => (h.position === 2 ? { ...h, stroke_index: 8 } : h));
  const gc = course([layout({ holes: dup, tees: [tee({ holes: [] })] })]);
  const { course: c, warnings } = courseFromGolfCore(gc, gc.layouts[0], swatches, makeId);
  assert.deepEqual(c.holes.map((h) => h.strokeIndex), Array.from({ length: 18 }, (_, i) => i + 1));
  assert.equal(c.holes[0].par, 5); // pars are still kept
  assert.match(warnings[0], /incomplete/);
});

test('skips unrated tees and ratings outside the allowed range', () => {
  const gc = course([
    layout({ tees: [tee({ rating: null }), tee({ name: 'Blue', rating: 34 }), tee({ name: 'Red', gender: 'F', rating: 72 })] }),
  ]);
  const { course: c, warnings } = courseFromGolfCore(gc, gc.layouts[0], swatches, makeId);
  assert.deepEqual(c.tees.map((t) => t.name), ['Red (Women)']);
  assert.match(warnings[0], /Skipped the Blue tee/);
});

test('9-hole layouts use 9-hole rating limits; other hole counts are not importable', () => {
  const nine = layout({ name: 'Front 9', holes: card(9), tees: [tee({ rating: 34.5, slope: 110, par: 36, holes: card(9) })] });
  const twelve = layout({ name: 'Twelve', holes: Array.from({ length: 12 }, (_, i) => ({ position: i + 1, par: 4, stroke_index: i + 1, yards: 1 })), tees: [] });
  const gc = course([layout(), nine, twelve]);
  assert.deepEqual(importableLayouts(gc).map((l) => l.name), ['Waverley Golf Club', 'Front 9']);
  assert.equal(layoutLabel(gc, gc.layouts[0]), '18 holes');
  assert.equal(layoutLabel(gc, nine), 'Front 9');
  const { course: c } = courseFromGolfCore(gc, nine, swatches, makeId);
  assert.equal(c.name, 'Waverley Golf Club – Front 9');
  assert.equal(c.holes.length, 9);
  assert.equal(c.tees[0].courseRating, 34.5);
  assert.equal(c.tees[0].par, undefined); // matches the card's par 36
});

test('unknown tee colours fall back to the swatch list', () => {
  const gc = course([layout({ tees: [tee({ name: 'Championship' }), tee({ name: 'Back White' })] })]);
  const colors = courseFromGolfCore(gc, gc.layouts[0], swatches, makeId).course.tees.map((t) => t.color);
  assert.deepEqual(colors, ['#blue', '#white']);
});

test('converts miles to kilometres', () => {
  assert.equal(Math.round(milesToKm(2.8) * 10) / 10, 4.5);
});
