import type { Course, HoleInfo, Tee } from '../types';

/**
 * Types and pure mapping for the GolfCore Course Data API
 * (https://www.golfcore.org/developers/docs/). The network client lives in
 * golfcore-api.ts; this file has no runtime imports so Node's test runner can
 * load it directly.
 */

export interface GolfCoreCoverage {
  scorecard?: boolean;
  rated?: boolean;
}

export interface GolfCoreCourseSummary {
  slug: string;
  name: string;
  url: string;
  city: string | null;
  region: string | null;
  country: string | null;
  lat: number | null;
  lng: number | null;
  hole_count: number | null;
  par_total: number | null;
  /** Only present on searches made with `near` */
  miles?: number;
  coverage?: GolfCoreCoverage;
}

export interface GolfCoreCourseList {
  total: number;
  count: number;
  offset: number;
  courses: GolfCoreCourseSummary[];
}

export interface GolfCoreHole {
  position: number;
  par: number | null;
  stroke_index: number | null;
  yards: number | null;
}

export interface GolfCoreTee {
  name: string;
  gender: 'M' | 'F' | null;
  yards: number | null;
  par: number | null;
  rating: number | null;
  slope: number | null;
  holes: GolfCoreHole[];
}

export interface GolfCoreLayout {
  /** Routing name; null when the club has a single course */
  name: string | null;
  par: number | null;
  yards: number | null;
  /** The club's reference card, not tee-specific */
  holes: GolfCoreHole[];
  tees: GolfCoreTee[];
}

export interface GolfCoreCourse extends GolfCoreCourseSummary {
  layouts: GolfCoreLayout[];
}

export interface TeeSwatch {
  name: string;
  color: string;
}

export interface ImportedCourse {
  course: Omit<Course, 'id'>;
  /** Things the user should check before saving */
  warnings: string[];
}

/** Hole count of a layout, from its reference card or its longest tee card. */
export function layoutHoleCount(layout: GolfCoreLayout): number {
  return Math.max(layout.holes.length, ...layout.tees.map((t) => t.holes.length));
}

/** Layouts 3putt can import: 9 or 18 holes. */
export function importableLayouts(course: GolfCoreCourse): GolfCoreLayout[] {
  return course.layouts.filter((l) => [9, 18].includes(layoutHoleCount(l)));
}

/** Name to show for a layout when a club has more than one. */
export function layoutLabel(course: GolfCoreCourse, layout: GolfCoreLayout): string {
  const name = layout.name?.trim();
  if (!name || name === course.name) return `${layoutHoleCount(layout)} holes`;
  return name;
}

/** A card is usable when every hole has a par and the stroke indexes are exactly 1..n. */
function completeCard(holes: GolfCoreHole[], count: number): HoleInfo[] | null {
  if (holes.length !== count) return null;
  const sorted = [...holes].sort((a, b) => a.position - b.position);
  const card: HoleInfo[] = [];
  for (let i = 0; i < count; i++) {
    const h = sorted[i];
    if (h.position !== i + 1 || h.par == null || h.par < 3 || h.par > 6 || h.stroke_index == null) return null;
    card.push({ number: i + 1, par: h.par, strokeIndex: h.stroke_index });
  }
  const si = new Set(card.map((h) => h.strokeIndex));
  if (si.size !== count || card.some((h) => h.strokeIndex < 1 || h.strokeIndex > count)) return null;
  return card;
}

function swatchFor(teeName: string, index: number, swatches: readonly TeeSwatch[]): string {
  const words = teeName.toLowerCase().split(/[^a-z]+/);
  const match = swatches.find((s) => words.includes(s.name.toLowerCase()));
  return (match ?? swatches[index % swatches.length]).color;
}

/**
 * Convert one layout of a GolfCore course into a 3putt course, ready to
 * pre-fill the course form.
 *
 * 3putt keeps one par / stroke index card per course, so the club's reference
 * card is used (falling back to the first complete men's tee card, then any
 * tee). Every rated tee is imported with its rating and slope. Women's tees
 * get a "(Women)" suffix, since clubs often rate the same tee for both. A
 * tee whose par differs from the card keeps its own par for handicaps.
 */
export function courseFromGolfCore(
  gc: GolfCoreCourse,
  layout: GolfCoreLayout,
  swatches: readonly TeeSwatch[],
  makeId: () => string
): ImportedCourse {
  const warnings: string[] = [];
  const count = layoutHoleCount(layout);
  const men = layout.tees.filter((t) => t.gender !== 'F');
  const candidates = [layout.holes, ...men.map((t) => t.holes), ...layout.tees.map((t) => t.holes)];
  let holes = candidates.map((c) => completeCard(c, count)).find((c) => c !== null) ?? null;
  if (!holes) {
    warnings.push('The scorecard is incomplete. Check the par and stroke index for each hole.');
    const byPosition = new Map(layout.holes.map((h) => [h.position, h]));
    holes = Array.from({ length: count }, (_, i) => {
      const par = byPosition.get(i + 1)?.par;
      return { number: i + 1, par: par != null && par >= 3 && par <= 6 ? par : 4, strokeIndex: i + 1 };
    });
  }
  const cardPar = holes.reduce((s, h) => s + h.par, 0);

  const [ratingMin, ratingMax] = count === 9 ? [25, 45] : [50, 90];
  const tees: Tee[] = [];
  const used = new Set<string>();
  for (const t of layout.tees) {
    const base = t.name.trim() || 'Tee';
    if (t.rating == null || t.slope == null) continue;
    if (t.rating < ratingMin || t.rating > ratingMax || t.slope < 55 || t.slope > 155) {
      warnings.push(`Skipped the ${base} tee: its rating (${t.rating} / ${t.slope}) looks wrong for ${count} holes.`);
      continue;
    }
    let name = t.gender === 'F' ? `${base} (Women)` : base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} ${n}`;
    used.add(name.toLowerCase());
    tees.push({
      id: makeId(),
      name,
      color: swatchFor(base, tees.length, swatches),
      courseRating: t.rating,
      slopeRating: t.slope,
      ...(t.par != null && t.par !== cardPar ? { par: t.par } : {}),
    });
  }
  if (tees.length === 0) warnings.push('No rated tees were found. Add a tee with its course rating and slope.');
  if (tees.some((t) => t.par != null)) {
    warnings.push('Some tees play to a different par. Handicaps use each tee’s own par, but stableford uses the hole card below.');
  }

  const layoutName = layout.name?.trim();
  const multi = gc.layouts.length > 1 && layoutName && layoutName !== gc.name;
  return {
    course: {
      name: multi ? `${gc.name} – ${layoutName}` : gc.name,
      holes,
      tees,
      source: { provider: 'golfcore', slug: gc.slug, url: gc.url },
    },
    warnings,
  };
}

/** GolfCore distances are in miles; NZ golfers think in kilometres. */
export function milesToKm(miles: number): number {
  return miles * 1.609344;
}
