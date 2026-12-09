import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import * as WebBrowser from 'expo-web-browser';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';

import { Button, Card, Divider, FieldLabel, TextField } from '@/components/ui';
import { Spacing, TEE_COLORS } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  courseFromGolfCore,
  importableLayouts,
  layoutLabel,
  milesToKm,
  type GolfCoreCourse,
  type GolfCoreCourseSummary,
  type GolfCoreLayout,
  type ImportedCourse,
} from '@/lib/golfcore';
import { coursesNear, getCourse, GolfCoreError, searchCourses } from '@/lib/golfcore-api';
import { makeId } from '@/lib/id';

const GOLFCORE_URL = 'https://www.golfcore.org/';

/** Busy state: a search, a location lookup, or loading one course (by slug). */
type Busy = { kind: 'search' } | { kind: 'near' } | { kind: 'course'; slug: string } | null;

const messageFor = (e: unknown) =>
  e instanceof GolfCoreError ? e.message : 'Something went wrong looking up courses. Try again.';

/**
 * Search the GolfCore course database by name or by the user's location, and
 * hand back a course ready to pre-fill the course form.
 */
export function CourseFinder({ onImport }: { onImport: (imported: ImportedCourse) => void }) {
  const t = useTheme();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GolfCoreCourseSummary[] | null>(null);
  const [heading, setHeading] = useState('');
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (kind: 'search' | 'near', load: () => Promise<GolfCoreCourseSummary[]>, label: string) => {
    setBusy({ kind });
    setError(null);
    try {
      const found = await load();
      setResults(found);
      setHeading(label);
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(null);
    }
  };

  const search = () => {
    const text = query.trim();
    if (text.length < 2 || busy) return;
    run('search', () => searchCourses(text), `Results for “${text}”`);
  };

  const nearMe = () => {
    if (busy) return;
    run(
      'near',
      async () => {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted) {
          throw new GolfCoreError('Location access is off for 3 Putt. Search by name, or allow location in Settings.');
        }
        const position =
          (await Location.getLastKnownPositionAsync({ maxAge: 10 * 60 * 1000 })) ??
          (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
        return coursesNear(position.coords.latitude, position.coords.longitude);
      },
      'Courses near you'
    );
  };

  const importLayout = (gc: GolfCoreCourse, layout: GolfCoreLayout) =>
    onImport(courseFromGolfCore(gc, layout, TEE_COLORS, makeId));

  const pick = async (summary: GolfCoreCourseSummary) => {
    if (busy) return;
    setBusy({ kind: 'course', slug: summary.slug });
    setError(null);
    try {
      const gc = await getCourse(summary.slug);
      const layouts = importableLayouts(gc);
      if (layouts.length === 0) {
        setError(`${gc.name} doesn’t have a 9 or 18-hole scorecard to import. Enter it by hand below.`);
      } else if (layouts.length === 1) {
        importLayout(gc, layouts[0]);
      } else {
        Alert.alert(gc.name, 'This club has more than one course. Which one are you playing?', [
          ...layouts.map((layout) => ({ text: layoutLabel(gc, layout), onPress: () => importLayout(gc, layout) })),
          { text: 'Cancel', style: 'cancel' as const },
        ]);
      }
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card style={{ gap: Spacing.two }}>
      <FieldLabel text="Find a course" />
      <View style={{ flexDirection: 'row', gap: Spacing.two, alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <TextField
            value={query}
            onChangeText={setQuery}
            placeholder="Course name or town"
            returnKeyType="search"
            autoCorrect={false}
            onSubmitEditing={search}
          />
        </View>
        <Pressable
          onPress={search}
          disabled={!!busy || query.trim().length < 2}
          accessibilityLabel="Search courses"
          hitSlop={6}
          style={{ padding: 6, opacity: busy || query.trim().length < 2 ? 0.4 : 1 }}>
          {busy?.kind === 'search' ? (
            <ActivityIndicator color={t.tint} />
          ) : (
            <Ionicons name="search" size={22} color={t.tint} />
          )}
        </Pressable>
      </View>
      <Button
        title={busy?.kind === 'near' ? 'Finding courses near you…' : 'Courses near me'}
        icon="locate-outline"
        variant="secondary"
        disabled={!!busy}
        onPress={nearMe}
      />

      {error ? <Text style={{ color: t.danger, fontSize: 14, lineHeight: 20 }}>{error}</Text> : null}

      {results ? (
        <View style={{ gap: 6, marginTop: Spacing.one }}>
          <Text style={{ color: t.textSecondary, fontSize: 13, fontWeight: '600' }}>{heading}</Text>
          {results.length === 0 ? (
            <Text style={{ color: t.textSecondary, fontSize: 14 }}>
              No rated courses found. Try another name, or enter the course by hand below.
            </Text>
          ) : (
            <View>
              {results.map((c, i) => (
                <View key={c.slug}>
                  {i > 0 ? <Divider /> : null}
                  <ResultRow course={c} loading={busy?.kind === 'course' && busy.slug === c.slug} onPress={() => pick(c)} />
                </View>
              ))}
            </View>
          )}
        </View>
      ) : null}

      <Pressable onPress={() => WebBrowser.openBrowserAsync(GOLFCORE_URL)} hitSlop={6}>
        <Text style={{ color: t.textSecondary, fontSize: 12 }}>
          Course data from <Text style={{ color: t.tint, fontWeight: '600' }}>GolfCore</Text>
        </Text>
      </Pressable>
    </Card>
  );
}

function ResultRow({
  course,
  loading,
  onPress,
}: {
  course: GolfCoreCourseSummary;
  loading: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const place = [course.city, course.region].filter(Boolean).join(', ');
  const details = [
    place,
    course.hole_count ? `${course.hole_count} holes` : null,
    course.par_total ? `par ${course.par_total}` : null,
  ].filter(Boolean);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.two,
        paddingVertical: 10,
        opacity: pressed ? 0.6 : 1,
      })}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }}>{course.name}</Text>
        {details.length ? <Text style={{ color: t.textSecondary, fontSize: 13 }}>{details.join(' · ')}</Text> : null}
      </View>
      {loading ? (
        <ActivityIndicator color={t.tint} />
      ) : course.miles != null ? (
        <Text style={{ color: t.textSecondary, fontSize: 13, fontWeight: '600' }}>
          {milesToKm(course.miles).toFixed(1)} km
        </Text>
      ) : (
        <Ionicons name="chevron-forward" size={18} color={t.textSecondary} />
      )}
    </Pressable>
  );
}
