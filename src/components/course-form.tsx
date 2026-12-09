import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  Button,
  Card,
  Chip,
  Divider,
  FieldLabel,
  Screen,
  Segmented,
  TextField,
} from '@/components/ui';
import { Radius, Spacing, TEE_COLORS } from '@/constants/theme';
import { makeId } from '@/lib/id';
import { useTheme } from '@/hooks/use-theme';
import { Course, HoleInfo, Tee } from '@/types';

const isStandardTeeName = (name: string) => TEE_COLORS.some((swatch) => swatch.name === name);

const defaultHoles =(count: number): HoleInfo[] =>
  Array.from({ length: count }, (_, i) => ({ number: i + 1, par: 4, strokeIndex: i + 1 }));

export function CourseForm({
  initial,
  onSave,
  onDelete,
  header,
  saveTitle = 'Save Course',
}: {
  /** An existing course, or one imported from the course database, to start from. */
  initial?: Omit<Course, 'id'>;
  onSave: (course: Omit<Course, 'id'>) => void;
  /** Shown as a "Delete Course" button when editing an existing course. */
  onDelete?: () => void;
  /** Rendered above the form, inside the scroll view (e.g. the course finder). */
  header?: React.ReactNode;
  saveTitle?: string;
}) {
  const t = useTheme();
  const [name, setName] = useState(initial?.name ?? '');
  const [holes, setHoles] = useState<HoleInfo[]>(initial?.holes ?? defaultHoles(18));
  const [tees, setTees] = useState<Tee[]>(initial?.tees ?? []);

  const setHoleCount = (count: number) => {
    // A tee's own par belongs to the old hole count, so drop it.
    if (count !== holes.length) setTees((prev) => prev.map(({ par: _par, ...tee }) => tee));
    setHoles((prev) =>
      prev.length === count
        ? prev
        : count < prev.length
          ? prev.slice(0, count)
          : [...prev, ...defaultHoles(count).slice(prev.length)]
    );
  };

  const updateHole = (idx: number, patch: Partial<HoleInfo>) =>
    setHoles((prev) => prev.map((h, i) => (i === idx ? { ...h, ...patch } : h)));

  const addTee = () =>
    setTees((prev) => {
      const swatch = TEE_COLORS[prev.length % TEE_COLORS.length];
      return [
        ...prev,
        { id: makeId(), name: swatch.name, color: swatch.color, courseRating: holes.length === 9 ? 36 : 72, slopeRating: 113 },
      ];
    });

  const updateTee = (id: string, patch: Partial<Tee>) =>
    setTees((prev) => prev.map((tee) => (tee.id === id ? { ...tee, ...patch } : tee)));

  const removeTee = (id: string) => setTees((prev) => prev.filter((tee) => tee.id !== id));

  const save = () => {
    if (!name.trim()) return Alert.alert('Course name required');
    if (tees.length === 0) return Alert.alert('Add at least one tee', 'A tee needs a course rating and slope so playing handicaps can be calculated.');
    const teeNames = tees.map((tee) => tee.name.trim());
    if (teeNames.some((n) => !n)) return Alert.alert('Tee name required', 'Give each custom tee a name, e.g. "Back Combo".');
    if (new Set(teeNames.map((n) => n.toLowerCase())).size !== teeNames.length) {
      return Alert.alert('Duplicate tee names', 'Each tee on a course needs a different name.');
    }
    const siSet = new Set(holes.map((h) => h.strokeIndex));
    if (siSet.size !== holes.length) {
      return Alert.alert('Duplicate stroke indexes', 'Each hole needs a unique stroke index so handicap strokes are allocated correctly.');
    }
    onSave({
      name: name.trim(),
      holes,
      tees: tees.map((tee) => ({ ...tee, name: tee.name.trim() })),
      ...(initial?.source ? { source: initial.source } : {}),
    });
  };

  const par = holes.reduce((s, h) => s + h.par, 0);

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: Spacing.three, gap: Spacing.three, paddingBottom: 60 }}>
          {header}
          <TextField label="Course name" value={name} onChangeText={setName} placeholder="e.g. Paraparaumu Beach" />

          <View style={{ gap: 6 }}>
            <FieldLabel text="Holes" />
            <Segmented
              options={[
                { value: '9', label: '9 holes' },
                { value: '18', label: '18 holes' },
              ]}
              value={String(holes.length) as '9' | '18'}
              onChange={(v) => setHoleCount(Number(v))}
            />
          </View>

          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <FieldLabel text="Tees" />
              <Pressable onPress={addTee} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="add-circle" size={20} color={t.tint} />
                <Text style={{ color: t.tint, fontWeight: '600' }}>Add tee</Text>
              </Pressable>
            </View>
            {tees.length === 0 ? (
              <Text style={{ color: t.textSecondary, fontSize: 13 }}>
                Add each tee with its course rating and slope — used to calculate playing handicaps.
              </Text>
            ) : null}
            {tees.map((tee) => (
              <TeeEditor key={tee.id} tee={tee} holeCount={holes.length} cardPar={par} onChange={(patch) => updateTee(tee.id, patch)} onRemove={() => removeTee(tee.id)} />
            ))}
          </View>

          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <FieldLabel text="Hole details" />
              <Text style={{ color: t.textSecondary, fontSize: 13, fontWeight: '600' }}>Par {par}</Text>
            </View>
            <Card style={{ padding: 0 }}>
              <View style={{ flexDirection: 'row', paddingHorizontal: Spacing.three, paddingVertical: 10 }}>
                <Text style={[styles.colHole, { color: t.textSecondary, fontSize: 12, fontWeight: '700' }]}>HOLE</Text>
                <Text style={[styles.colPar, { color: t.textSecondary, fontSize: 12, fontWeight: '700' }]}>PAR</Text>
                <Text style={[styles.colSI, { color: t.textSecondary, fontSize: 12, fontWeight: '700' }]}>STROKE INDEX</Text>
              </View>
              <Divider />
              {holes.map((hole, i) => (
                <View key={hole.number}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.three, paddingVertical: 8 }}>
                    <Text style={[styles.colHole, { color: t.text, fontWeight: '700', fontSize: 16 }]}>{hole.number}</Text>
                    <View style={styles.colPar}>
                      <ParPicker value={hole.par} onChange={(par) => updateHole(i, { par })} />
                    </View>
                    <View style={styles.colSI}>
                      <NumberInput
                        value={hole.strokeIndex}
                        min={1}
                        max={holes.length}
                        onChange={(strokeIndex) => updateHole(i, { strokeIndex })}
                      />
                    </View>
                  </View>
                  {i < holes.length - 1 ? <Divider /> : null}
                </View>
              ))}
            </Card>
          </View>

          {initial?.source ? (
            <Pressable onPress={() => WebBrowser.openBrowserAsync(initial.source!.url)} hitSlop={6}>
              <Text style={{ color: t.textSecondary, fontSize: 13, textAlign: 'center' }}>
                Course data from <Text style={{ color: t.tint, fontWeight: '600' }}>GolfCore</Text> · view course page
              </Text>
            </Pressable>
          ) : null}

          <Button title={saveTitle} onPress={save} />
          {onDelete ? <Button title="Delete Course" icon="trash-outline" variant="danger" onPress={onDelete} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function ParPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {[3, 4, 5].map((p) => {
        const selected = value === p;
        return (
          <Pressable
            key={p}
            onPress={() => onChange(p)}
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selected ? t.tint : t.backgroundElement,
            }}>
            <Text style={{ color: selected ? t.onTint : t.text, fontWeight: '700' }}>{p}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function NumberInput({
  value,
  onChange,
  min,
  max,
  width = 64,
  allowDecimal,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  width?: number;
  allowDecimal?: boolean;
}) {
  const t = useTheme();
  const [text, setText] = useState(String(value));
  return (
    <TextInput
      value={text}
      keyboardType={allowDecimal ? 'decimal-pad' : 'number-pad'}
      onChangeText={setText}
      onEndEditing={() => {
        const n = allowDecimal ? parseFloat(text) : parseInt(text, 10);
        if (Number.isFinite(n)) {
          const clamped = Math.min(max, Math.max(min, n));
          onChange(clamped);
          setText(String(clamped));
        } else {
          setText(String(value));
        }
      }}
      style={{
        backgroundColor: t.backgroundElement,
        color: t.text,
        borderRadius: Radius.sm,
        paddingVertical: 6,
        width,
        textAlign: 'center',
        fontSize: 16,
        fontWeight: '600',
      }}
    />
  );
}

function TeeEditor({
  tee,
  holeCount,
  cardPar,
  onChange,
  onRemove,
}: {
  tee: Tee;
  holeCount: number;
  /** Par of the course's hole card, to flag a tee that plays to a different par */
  cardPar: number;
  onChange: (patch: Partial<Tee>) => void;
  onRemove: () => void;
}) {
  const t = useTheme();
  // 9-hole course ratings are roughly half an 18-hole rating (typically ~30–40).
  const [ratingMin, ratingMax] = holeCount === 9 ? [25, 45] : [50, 90];
  // A tee is "custom" when its name isn't one of the standard swatch names (e.g. "Back Combo").
  const [custom, setCustom] = useState(() => !isStandardTeeName(tee.name));
  return (
    <Card style={{ gap: Spacing.two }}>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {TEE_COLORS.map((swatch) => (
          <Chip
            key={swatch.name}
            label={swatch.name}
            dot={swatch.color}
            selected={!custom && tee.name === swatch.name}
            onPress={() => {
              setCustom(false);
              onChange({ name: swatch.name, color: swatch.color });
            }}
          />
        ))}
        <Chip
          label="Custom"
          selected={custom}
          onPress={() => {
            if (custom) return;
            setCustom(true);
            onChange({ name: '' });
          }}
        />
      </View>
      {custom ? (
        <View style={{ gap: Spacing.two }}>
          <TextField
            label="Tee name"
            value={tee.name}
            onChangeText={(name) => onChange({ name })}
            placeholder="e.g. Back Combo"
            autoCapitalize="words"
            autoFocus={!tee.name}
            maxLength={30}
          />
          <View style={{ gap: 6 }}>
            <FieldLabel text="Colour" />
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
              {TEE_COLORS.map((swatch) => {
                const selected = tee.color === swatch.color;
                return (
                  <Pressable
                    key={swatch.color}
                    onPress={() => onChange({ color: swatch.color })}
                    hitSlop={4}
                    accessibilityLabel={`${swatch.name} colour`}
                    accessibilityState={{ selected }}
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: 2,
                      borderColor: selected ? t.tint : 'transparent',
                    }}>
                    <View
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 12,
                        backgroundColor: swatch.color,
                        borderWidth: StyleSheet.hairlineWidth,
                        borderColor: t.border,
                      }}
                    />
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.three }}>
        <View style={{ gap: 6 }}>
          <FieldLabel text="Course rating" />
          <NumberInput value={tee.courseRating} min={ratingMin} max={ratingMax} allowDecimal width={80} onChange={(courseRating) => onChange({ courseRating })} />
        </View>
        <View style={{ gap: 6 }}>
          <FieldLabel text="Slope" />
          <NumberInput value={tee.slopeRating} min={55} max={155} width={80} onChange={(slopeRating) => onChange({ slopeRating })} />
        </View>
        <View style={{ flex: 1 }} />
        <Pressable onPress={onRemove} hitSlop={8} style={{ paddingBottom: 8 }}>
          <Ionicons name="trash-outline" size={20} color={t.danger} />
        </Pressable>
      </View>
      {tee.par != null && tee.par !== cardPar ? (
        <Text style={{ color: t.textSecondary, fontSize: 13 }}>
          Plays to par {tee.par} from this tee (card is par {cardPar}). Handicaps use par {tee.par}.
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  colHole: { width: 56 },
  colPar: { flex: 1 },
  colSI: { width: 110, alignItems: 'flex-start' as const },
});
