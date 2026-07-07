import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMemo, useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTaskStore } from '@/features/tasks/task-store';
import { TaskWithProject } from '@/features/tasks/types';
import { useTheme } from '@/hooks/use-theme';

type OrganizeFilter = 'all' | 'due-soon' | 'high' | 'no-date' | 'completed';

const filters: { id: OrganizeFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'due-soon', label: 'Due soon' },
  { id: 'high', label: 'High priority' },
  { id: 'no-date', label: 'No date' },
  { id: 'completed', label: 'Completed' },
];

const projectColors = ['#2F6F5E', '#7B6FD6', '#B66A22', '#3D7D53', '#B84A4A'];

export default function OrganizeScreen() {
  const theme = useTheme();
  const { projects, tasks, error, isLoading, addProject } = useTaskStore();
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<OrganizeFilter>('all');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);

  const visibleTasks = useMemo(
    () => filterTasks(tasks, { activeFilter, query, selectedProjectId }),
    [activeFilter, query, selectedProjectId, tasks],
  );
  const selectedProject = projects.find((project) => project.id === selectedProjectId);

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          style={styles.scrollView}>
          <View style={styles.header}>
            <ThemedText type="label" themeColor="accent">
              Organize
            </ThemedText>
            <ThemedText type="screenTitle">
              {selectedProject ? selectedProject.name : 'Everything has a place.'}
            </ThemedText>
            <ThemedText themeColor="textSecondary">
              {isLoading
                ? 'Loading your local projects...'
                : 'Search, filter, and focus your work by list, date, and priority.'}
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

          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search tasks, projects, and notes"
            placeholderTextColor={theme.textSecondary}
            style={[
              styles.searchInput,
              { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement },
            ]}
          />

          <View style={styles.filterRow}>
            {filters.map((filter) => {
              const isSelected = activeFilter === filter.id;

              return (
                <Pressable
                  key={filter.id}
                  onPress={() => setActiveFilter(filter.id)}
                  style={({ pressed }) => [
                    styles.filterPill,
                    {
                      backgroundColor: isSelected ? theme.accent : theme.backgroundElement,
                      borderColor: isSelected ? theme.accent : theme.border,
                    },
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText
                    type="smallBold"
                    style={isSelected && styles.activeFilterText}
                    themeColor={isSelected ? undefined : 'textSecondary'}>
                    {filter.label}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.sectionHeader}>
            <ThemedText type="section">Projects</ThemedText>
            <Pressable
              onPress={() => setIsProjectModalOpen(true)}
              style={({ pressed }) => pressed && styles.pressed}>
              <ThemedText type="smallBold" themeColor="accent">
                New list
              </ThemedText>
            </Pressable>
          </View>

          <View style={styles.projectGrid}>
            <ProjectCard
              name="All tasks"
              color={theme.accent}
              isSelected={!selectedProjectId}
              taskCount={tasks.filter((task) => task.status === 'active').length}
              onPress={() => setSelectedProjectId(null)}
            />
            {projects.map((project) => (
              <ProjectCard
                key={project.id}
                name={project.name}
                color={project.color}
                isSelected={selectedProjectId === project.id}
                taskCount={getActiveTaskCount(tasks, project.id)}
                onPress={() => setSelectedProjectId(project.id)}
              />
            ))}
          </View>

          <View style={styles.sectionHeader}>
            <ThemedText type="section">
              {visibleTasks.length === 1 ? '1 matching task' : `${visibleTasks.length} matching tasks`}
            </ThemedText>
            {(query || activeFilter !== 'all' || selectedProjectId) && (
              <Pressable
                onPress={() => {
                  setQuery('');
                  setActiveFilter('all');
                  setSelectedProjectId(null);
                }}
                style={({ pressed }) => pressed && styles.pressed}>
                <ThemedText type="smallBold" themeColor="accent">
                  Clear
                </ThemedText>
              </Pressable>
            )}
          </View>

          <View style={styles.taskList}>
            {visibleTasks.length > 0 ? (
              visibleTasks.map((task) => <TaskResult task={task} key={task.id} />)
            ) : (
              <ThemedView type="backgroundElement" style={styles.emptyState}>
                <ThemedText type="section">No tasks match this view.</ThemedText>
                <ThemedText themeColor="textSecondary">
                  Try clearing filters or adding a task from Today.
                </ThemedText>
              </ThemedView>
            )}
          </View>
        </ScrollView>

        <ProjectModal
          isVisible={isProjectModalOpen}
          onClose={() => setIsProjectModalOpen(false)}
          onSave={async (input) => {
            await addProject(input);
            setIsProjectModalOpen(false);
          }}
        />
      </SafeAreaView>
    </ThemedView>
  );
}

function ProjectCard({
  name,
  color,
  taskCount,
  isSelected,
  onPress,
}: {
  name: string;
  color: string;
  taskCount: number;
  isSelected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.projectPressable, pressed && styles.pressed]}>
      <ThemedView
        type="backgroundElement"
        style={[styles.projectCard, isSelected && { borderColor: theme.accent, borderWidth: 2 }]}>
        <View style={[styles.projectColor, { backgroundColor: color }]} />
        <ThemedText type="section">{name}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {taskCount} active tasks
        </ThemedText>
      </ThemedView>
    </Pressable>
  );
}

function TaskResult({ task }: { task: TaskWithProject }) {
  const completed = task.status === 'completed';
  const badges = getTaskBadges(task);

  return (
    <ThemedView type="backgroundElement" style={[styles.taskResult, completed && styles.doneTask]}>
      <View style={[styles.taskColor, { backgroundColor: task.projectColor }]} />
      <View style={styles.taskResultBody}>
        <ThemedText style={completed && styles.doneText}>{task.title}</ThemedText>
        <View style={styles.taskMeta}>
          <ThemedText type="small" themeColor="textSecondary">
            {task.projectName}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {formatDueLabel(task.dueAt)}
          </ThemedText>
          <ThemedText type="smallBold" themeColor={task.priority === 'high' ? 'warning' : 'accent'}>
            {task.priority === 'high' ? 'High' : task.priority === 'medium' ? 'Medium' : 'Low'}
          </ThemedText>
        </View>
        {badges.length > 0 && (
          <View style={styles.badgeRow}>
            {badges.map((badge) => (
              <ThemedView type="backgroundSelected" key={badge} style={styles.metaBadge}>
                <ThemedText type="smallBold" themeColor="accent">
                  {badge}
                </ThemedText>
              </ThemedView>
            ))}
          </View>
        )}
      </View>
    </ThemedView>
  );
}

function ProjectModal({
  isVisible,
  onClose,
  onSave,
}: {
  isVisible: boolean;
  onClose: () => void;
  onSave: (input: { name: string; color: string }) => Promise<void>;
}) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [color, setColor] = useState(projectColors[0]);
  const [isSaving, setIsSaving] = useState(false);
  const [projectError, setProjectError] = useState<string | null>(null);

  const close = () => {
    setName('');
    setColor(projectColors[0]);
    setProjectError(null);
    onClose();
  };

  const save = async () => {
    if (!name.trim()) {
      return;
    }

    setIsSaving(true);
    setProjectError(null);

    try {
      await onSave({ name, color });
      setName('');
      setColor(projectColors[0]);
    } catch (nextError) {
      setProjectError(nextError instanceof Error ? nextError.message : 'Unable to create this list.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal visible={isVisible} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.modalScrim}>
        <ThemedView type="backgroundElement" style={styles.projectModal}>
          <View style={styles.editorHeader}>
            <ThemedText type="section">New list</ThemedText>
            <Pressable onPress={close} style={({ pressed }) => pressed && styles.pressed}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                Close
              </ThemedText>
            </Pressable>
          </View>

          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="List name"
            placeholderTextColor={theme.textSecondary}
            style={[
              styles.searchInput,
              { color: theme.text, borderColor: theme.border, backgroundColor: theme.background },
            ]}
          />

          {projectError && (
            <ThemedView type="backgroundSelected" style={styles.inlineError}>
              <ThemedText type="smallBold" themeColor="danger">
                {projectError}
              </ThemedText>
            </ThemedView>
          )}

          <View style={styles.optionRow}>
            {projectColors.map((item) => (
              <Pressable
                key={item}
                onPress={() => setColor(item)}
                style={({ pressed }) => [
                  styles.colorSwatch,
                  { backgroundColor: item, borderColor: color === item ? theme.text : item },
                  pressed && styles.pressed,
                ]}
              />
            ))}
          </View>

          <Pressable
            disabled={!name.trim() || isSaving}
            onPress={() => void save()}
            style={({ pressed }) => [
              styles.saveButton,
              (!name.trim() || isSaving) && styles.disabledButton,
              pressed && styles.pressed,
            ]}>
            <ThemedText type="smallBold" style={styles.activeFilterText}>
              {isSaving ? 'Saving...' : 'Create list'}
            </ThemedText>
          </Pressable>
        </ThemedView>
      </View>
    </Modal>
  );
}

function filterTasks(
  tasks: TaskWithProject[],
  options: { activeFilter: OrganizeFilter; query: string; selectedProjectId: string | null },
) {
  const normalizedQuery = options.query.trim().toLowerCase();

  return tasks.filter((task) => {
    if (options.selectedProjectId && task.projectId !== options.selectedProjectId) {
      return false;
    }

    if (normalizedQuery && !matchesQuery(task, normalizedQuery)) {
      return false;
    }

    if (options.activeFilter === 'due-soon') {
      return task.status === 'active' && isDueSoon(task.dueAt);
    }

    if (options.activeFilter === 'high') {
      return task.status === 'active' && task.priority === 'high';
    }

    if (options.activeFilter === 'no-date') {
      return task.status === 'active' && !task.dueAt;
    }

    if (options.activeFilter === 'completed') {
      return task.status === 'completed';
    }

    return true;
  });
}

function matchesQuery(task: TaskWithProject, query: string) {
  return [task.title, task.notes ?? '', task.projectName].some((value) =>
    value.toLowerCase().includes(query),
  );
}

function getTaskBadges(task: TaskWithProject) {
  const badges: string[] = [];

  if (task.reminderAt) {
    badges.push(`Reminder ${formatReminderLabel(task.reminderAt)}`);
  }

  if (task.recurrenceRule) {
    badges.push(getRecurrenceLabel(task.recurrenceRule));
  }

  if (task.subtasksTotal > 0) {
    badges.push(`${task.subtasksDone}/${task.subtasksTotal} subtasks`);
  }

  return badges;
}

function formatReminderLabel(reminderAt: string) {
  return new Date(reminderAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function getRecurrenceLabel(recurrenceRule: string) {
  if (recurrenceRule === 'FREQ=DAILY') {
    return 'Daily';
  }

  if (recurrenceRule.startsWith('FREQ=WEEKLY')) {
    return 'Weekly';
  }

  if (recurrenceRule === 'FREQ=MONTHLY') {
    return 'Monthly';
  }

  return 'Repeats';
}

function getActiveTaskCount(tasks: { projectId: string; status: string }[], projectId: string) {
  return tasks.filter((task) => task.projectId === projectId && task.status === 'active').length;
}

function isDueSoon(dueAt: string | null) {
  if (!dueAt) {
    return false;
  }

  const dueDate = new Date(dueAt);
  const limit = new Date();
  limit.setDate(limit.getDate() + 7);

  return dueDate <= limit;
}

function formatDueLabel(dueAt: string | null) {
  if (!dueAt) {
    return 'No date';
  }

  const dueDate = new Date(dueAt);

  if (dueDate.toDateString() === new Date().toDateString()) {
    return dueDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  return dueDate.toLocaleDateString([], { month: 'short', day: 'numeric' });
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
  searchInput: {
    borderRadius: Radius.medium,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    fontSize: 16,
    lineHeight: 22,
  },
  statusCard: {
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  filterPill: {
    borderWidth: 1,
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  activeFilterText: {
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.72,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  projectGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  projectPressable: {
    flexBasis: '47%',
    flexGrow: 1,
  },
  projectCard: {
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: Spacing.two,
    minHeight: 132,
    borderColor: 'transparent',
    borderWidth: 2,
  },
  projectColor: {
    width: 28,
    height: 6,
    borderRadius: 3,
  },
  taskList: {
    gap: Spacing.two,
  },
  taskResult: {
    borderRadius: Radius.medium,
    padding: Spacing.three,
    flexDirection: 'row',
    gap: Spacing.three,
  },
  taskColor: {
    width: 6,
    alignSelf: 'stretch',
    borderRadius: 3,
  },
  taskResultBody: {
    flex: 1,
    gap: Spacing.two,
  },
  taskMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  metaBadge: {
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  doneTask: {
    opacity: 0.7,
  },
  doneText: {
    textDecorationLine: 'line-through',
  },
  emptyState: {
    borderRadius: Radius.large,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  modalScrim: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.36)',
  },
  projectModal: {
    borderTopLeftRadius: Radius.large,
    borderTopRightRadius: Radius.large,
    padding: Spacing.three,
    gap: Spacing.three,
    maxHeight: '88%',
  },
  inlineError: {
    borderRadius: Radius.small,
    padding: Spacing.two,
  },
  editorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  colorSwatch: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 3,
  },
  saveButton: {
    alignSelf: 'flex-end',
    backgroundColor: '#2F6F5E',
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  disabledButton: {
    opacity: 0.45,
  },
});
