import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMemo, useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTaskStore } from '@/features/tasks/task-store';
import { TaskWithProject } from '@/features/tasks/types';
import { useTheme } from '@/hooks/use-theme';

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function CalendarScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { tasks, error, isLoading } = useTaskStore();
  const [visibleMonth, setVisibleMonth] = useState(startOfMonth(new Date()));
  const monthDays = useMemo(() => buildMonthDays(visibleMonth), [visibleMonth]);
  const countsByDate = useMemo(() => getTaskCountsByDate(tasks), [tasks]);
  const busiestDay = useMemo(() => getBusiestDay(countsByDate, visibleMonth), [countsByDate, visibleMonth]);
  const monthTaskTotal = monthDays.reduce((total, day) => {
    if (!day.isCurrentMonth) {
      return total;
    }

    return total + (countsByDate[day.key] ?? 0);
  }, 0);

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          style={styles.scrollView}>
          <View style={styles.header}>
            <ThemedText type="label" themeColor="accent">
              Calendar
            </ThemedText>
            <ThemedText type="screenTitle">{formatMonthTitle(visibleMonth)}</ThemedText>
            <ThemedText themeColor="textSecondary">
              {isLoading
                ? 'Loading your month...'
                : 'Scan your daily task load and spot heavy days before they sneak up.'}
            </ThemedText>
          </View>

          {error && (
            <ThemedView type="backgroundElement" style={styles.statusCard}>
              <ThemedText type="smallBold" themeColor="danger">
                Local storage needs attention
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {error}
              </ThemedText>
            </ThemedView>
          )}

          <ThemedView type="backgroundElement" style={styles.summaryCard}>
            <View>
              <ThemedText type="label" themeColor="textSecondary">
                Month load
              </ThemedText>
              <ThemedText type="subtitle">{monthTaskTotal}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                active due tasks
              </ThemedText>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryCopy}>
              <ThemedText type="smallBold">
                {busiestDay
                  ? `${formatShortDate(busiestDay.date)} is busiest with ${busiestDay.count} tasks.`
                  : 'No dated tasks this month yet.'}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Completed tasks are not counted here, so this stays focused on what is still ahead.
              </ThemedText>
            </View>
          </ThemedView>

          <View style={styles.monthControls}>
            <Pressable
              onPress={() => setVisibleMonth(addMonths(visibleMonth, -1))}
              style={({ pressed }) => [styles.monthButton, pressed && styles.pressed]}>
              <ThemedText type="smallBold" themeColor="accent">
                Previous
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={() => setVisibleMonth(startOfMonth(new Date()))}
              style={({ pressed }) => [styles.monthButton, pressed && styles.pressed]}>
              <ThemedText type="smallBold" themeColor="accent">
                This month
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={() => setVisibleMonth(addMonths(visibleMonth, 1))}
              style={({ pressed }) => [styles.monthButton, pressed && styles.pressed]}>
              <ThemedText type="smallBold" themeColor="accent">
                Next
              </ThemedText>
            </Pressable>
          </View>

          <ThemedView type="backgroundElement" style={styles.calendarCard}>
            <View style={styles.weekdayRow}>
              {weekdays.map((weekday) => (
                <ThemedText type="label" themeColor="textSecondary" style={styles.weekday} key={weekday}>
                  {weekday}
                </ThemedText>
              ))}
            </View>
            <View style={styles.dayGrid}>
              {monthDays.map((day) => {
                const count = countsByDate[day.key] ?? 0;
                const isToday = day.key === toDateKey(new Date());

                return (
                  <Pressable
                    key={day.key}
                    onPress={() =>
                      router.push({
                        pathname: '/today',
                        params: { date: day.key },
                      })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${formatFullDate(day.date)}`}
                    style={({ pressed }) => [styles.dayPressable, pressed && styles.pressed]}>
                    <ThemedView
                      type={isToday ? 'backgroundSelected' : 'background'}
                      style={[
                        styles.dayCell,
                        !day.isCurrentMonth && styles.outsideMonth,
                        count > 0 && { borderColor: theme.accent },
                      ]}>
                      <ThemedText
                        type="smallBold"
                        themeColor={day.isCurrentMonth ? 'text' : 'textSecondary'}
                        style={styles.dayNumber}>
                        {day.date.getDate()}
                      </ThemedText>
                      {count > 0 ? (
                        <View style={[styles.countBadge, { backgroundColor: theme.accent }]}>
                          <ThemedText type="smallBold" style={styles.countText}>
                            {count}
                          </ThemedText>
                        </View>
                      ) : (
                        <ThemedText type="small" themeColor="textSecondary">
                          -
                        </ThemedText>
                      )}
                    </ThemedView>
                  </Pressable>
                );
              })}
            </View>
          </ThemedView>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function getTaskCountsByDate(tasks: TaskWithProject[]) {
  return tasks.reduce<Record<string, number>>((accumulator, task) => {
    if (!task.dueAt || task.status !== 'active') {
      return accumulator;
    }

    const key = toDateKey(new Date(task.dueAt));
    accumulator[key] = (accumulator[key] ?? 0) + 1;
    return accumulator;
  }, {});
}

function getBusiestDay(countsByDate: Record<string, number>, visibleMonth: Date) {
  const monthPrefix = toDateKey(visibleMonth).slice(0, 7);
  const busiest = Object.entries(countsByDate)
    .filter(([key]) => key.startsWith(monthPrefix))
    .sort((a, b) => b[1] - a[1])[0];

  if (!busiest) {
    return null;
  }

  return { date: new Date(`${busiest[0]}T12:00:00`), count: busiest[1] };
}

function buildMonthDays(month: Date) {
  const firstDay = startOfMonth(month);
  const gridStart = new Date(firstDay);
  gridStart.setDate(firstDay.getDate() - firstDay.getDay());

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);

    return {
      date,
      key: toDateKey(date),
      isCurrentMonth: date.getMonth() === month.getMonth(),
    };
  });
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date: Date, count: number) {
  return new Date(date.getFullYear(), date.getMonth() + count, 1);
}

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatMonthTitle(date: Date) {
  return date.toLocaleDateString([], { month: 'long', year: 'numeric' });
}

function formatShortDate(date: Date) {
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatFullDate(date: Date) {
  return date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  safeArea: {
    flex: 1,
    maxWidth: MaxContentWidth,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    gap: Spacing.four,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
  },
  header: {
    gap: Spacing.one,
  },
  statusCard: {
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  summaryCard: {
    borderRadius: Radius.large,
    padding: Spacing.three,
    gap: Spacing.three,
    flexDirection: 'row',
  },
  summaryDivider: {
    width: 1,
    backgroundColor: 'rgba(127, 127, 127, 0.2)',
  },
  summaryCopy: {
    flex: 1,
    gap: Spacing.two,
    justifyContent: 'center',
  },
  monthControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  monthButton: {
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  calendarCard: {
    borderRadius: Radius.large,
    padding: Spacing.two,
    gap: Spacing.two,
  },
  weekdayRow: {
    flexDirection: 'row',
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
  },
  dayGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  dayPressable: {
    width: '13.7%',
  },
  dayCell: {
    minHeight: 70,
    borderRadius: Radius.small,
    borderWidth: 1,
    borderColor: 'rgba(127, 127, 127, 0.18)',
    padding: Spacing.two,
    gap: Spacing.one,
    justifyContent: 'space-between',
  },
  outsideMonth: {
    opacity: 0.42,
  },
  dayNumber: {
    textAlign: 'left',
  },
  countBadge: {
    alignSelf: 'flex-start',
    minWidth: 28,
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  countText: {
    color: '#FFFFFF',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
});
