import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { CourseFinder } from '@/components/course-finder';
import { CourseForm } from '@/components/course-form';
import { Button, Card } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ImportedCourse } from '@/lib/golfcore';
import { useStore } from '@/store/useStore';

export default function NewCourseScreen() {
  const router = useRouter();
  const addCourse = useStore((s) => s.addCourse);
  const [imported, setImported] = useState<ImportedCourse | null>(null);
  // Bumped on each import so the form remounts with the imported values.
  const [formKey, setFormKey] = useState(0);

  const onImport = (next: ImportedCourse) => {
    setImported(next);
    setFormKey((k) => k + 1);
  };

  return (
    <CourseForm
      key={formKey}
      initial={imported?.course}
      header={
        imported ? (
          <ImportedBanner
            imported={imported}
            onSearchAgain={() => {
              setImported(null);
              setFormKey((k) => k + 1);
            }}
          />
        ) : (
          <CourseFinder onImport={onImport} />
        )
      }
      onSave={(course) => {
        addCourse(course);
        router.back();
      }}
    />
  );
}

function ImportedBanner({ imported, onSearchAgain }: { imported: ImportedCourse; onSearchAgain: () => void }) {
  const t = useTheme();
  return (
    <Card style={{ gap: Spacing.two }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
        <Ionicons name="checkmark-circle" size={22} color={t.tint} />
        <Text style={{ color: t.text, fontSize: 16, fontWeight: '700', flex: 1 }}>Imported {imported.course.name}</Text>
      </View>
      <Text style={{ color: t.textSecondary, fontSize: 14, lineHeight: 20 }}>
        Check the tees and holes below, then save.
      </Text>
      {imported.warnings.map((w) => (
        <View key={w} style={{ flexDirection: 'row', gap: Spacing.two }}>
          <Ionicons name="warning-outline" size={16} color={t.warning} style={{ marginTop: 2 }} />
          <Text style={{ color: t.warning, fontSize: 14, lineHeight: 20, flex: 1 }}>{w}</Text>
        </View>
      ))}
      <Button title="Search for a different course" icon="search" variant="ghost" onPress={onSearchAgain} />
    </Card>
  );
}
