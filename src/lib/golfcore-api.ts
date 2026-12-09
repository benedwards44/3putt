import type { GolfCoreCourse, GolfCoreCourseList, GolfCoreCourseSummary } from '@/lib/golfcore';

/**
 * Client for the GolfCore Course Data API. Docs: https://www.golfcore.org/developers/docs/
 *
 * The key comes from EXPO_PUBLIC_GOLFCORE_API_KEY in .env.local (gitignored).
 * Anything EXPO_PUBLIC_ is compiled into the app bundle, which GolfCore advises
 * against. That's acceptable while the app is only installed on our own phones.
 * Before distributing the app, put the key behind a small proxy and point
 * EXPO_PUBLIC_GOLFCORE_BASE_URL at it.
 *
 * The free plan allows 500 requests a month, so search only runs when the user
 * submits, never on every keystroke.
 */
const BASE_URL = process.env.EXPO_PUBLIC_GOLFCORE_BASE_URL ?? 'https://api.golfcore.org/v1';
const API_KEY = process.env.EXPO_PUBLIC_GOLFCORE_API_KEY;

/** Text searches are limited to New Zealand courses. */
const SEARCH_COUNTRY = 'nz';
const NEARBY_RADIUS_MILES = 30;
const RESULT_LIMIT = 25;

export class GolfCoreError extends Error {}

async function get<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
  const query = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}${query ? `?${query}` : ''}`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': '3putt/1.0',
        ...(API_KEY ? { Authorization: `Bearer ${API_KEY}` } : {}),
      },
    });
  } catch {
    throw new GolfCoreError('Couldn’t reach the course database. Check your internet connection.');
  }
  if (res.ok) return (await res.json()) as T;

  const body = (await res.json().catch(() => ({}))) as { error?: string; detail?: string };
  switch (body.error ?? res.status) {
    case 'quota_exceeded':
      throw new GolfCoreError('This month’s course lookups have been used up. Enter the course by hand for now.');
    case 'rate_limited':
      throw new GolfCoreError('Too many lookups in a row. Wait a minute and try again.');
    case 'invalid_api_key':
    case 401:
      throw new GolfCoreError('The course database rejected the API key. Check EXPO_PUBLIC_GOLFCORE_API_KEY in .env.local.');
    case 404:
      throw new GolfCoreError('That course is no longer in the course database.');
    default:
      throw new GolfCoreError(body.detail ?? `The course database returned an error (${res.status}).`);
  }
}

/** Free-text search by course name or town. Only rated courses can be imported, so others are left out. */
export async function searchCourses(text: string): Promise<GolfCoreCourseSummary[]> {
  const list = await get<GolfCoreCourseList>('/courses', {
    q: text,
    country: SEARCH_COUNTRY,
    coverage: 'rated',
    limit: RESULT_LIMIT,
  });
  return list.courses;
}

/** Rated courses near a point, nearest first. */
export async function coursesNear(lat: number, lng: number): Promise<GolfCoreCourseSummary[]> {
  const list = await get<GolfCoreCourseList>('/courses', {
    near: `${lat.toFixed(5)},${lng.toFixed(5)}`,
    radius: NEARBY_RADIUS_MILES,
    coverage: 'rated',
    limit: RESULT_LIMIT,
  });
  return list.courses;
}

export async function getCourse(slug: string): Promise<GolfCoreCourse> {
  return get<GolfCoreCourse>(`/courses/${encodeURIComponent(slug)}`);
}
