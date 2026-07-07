import { useLocalSearchParams } from 'expo-router';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTaskStore } from '@/features/tasks/task-store';
import { type Priority, type Project, type Task, type TaskInput, type TaskWithProject } from '@/features/tasks/types';
import { useTheme } from '@/hooks/use-theme';
import { type ReactNode, useEffect, useState } from 'react';

const priorityLabels: Record<Priority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

type TodayView = 'today' | 'inbox' | 'upcoming' | 'completed';

export default function TodayScreen() {
  const { date } = useLocalSearchParams<{ date?: string | string[] }>();
  const theme = useTheme();
  const {
    tasks,
    subtasksByTaskId,
    projects,
    counts,
    error,
    isLoading,
    addTask,
    editTask,
    removeTask,
    toggleTask,
    addSubtask,
    toggleSubtask,
    removeSubtask,
  } = useTaskStore();
  const [editingTask, setEditingTask] = useState<TaskWithProject | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [activeView, setActiveView] = useState<TodayView>('today');
  const selectedDateKey = getValidDateKey(date) ?? toDateKey(new Date());
  const selectedDate = dateKeyToDate(selectedDateKey);
  const isViewingToday = selectedDateKey === toDateKey(new Date());
  const visibleTasks = filterTasksForView(tasks, activeView, selectedDateKey);
  const openTasks = filterTasksForView(tasks, 'today', selectedDateKey).filter((task) => task.status === 'active').length;
  const selectedDayCount = filterTasksForView(tasks, 'today', selectedDateKey).length;
  const viewCounts: { label: string; value: number; view: TodayView }[] = [
    { label: 'Inbox', value: counts.inbox, view: 'inbox' },
    { label: isViewingToday ? 'Today' : formatDayShort(selectedDate), value: selectedDayCount, view: 'today' },
    { label: 'Upcoming', value: counts.upcoming, view: 'upcoming' },
    { label: 'Completed', value: counts.completed, view: 'completed' },
  ];

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setActiveView('today');
  }, [selectedDateKey]);
  /* eslint-enable react-hooks/set-state-in-effect */

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          style={styles.scrollView}>
          <View style={styles.header}>
            <View style={styles.brandMark}>
              <View style={[styles.brandLayer, { backgroundColor: theme.accent }]} />
              <View style={[styles.brandLayer, styles.brandLayerOffset, { borderColor: theme.accent }]} />
            </View>
            <View style={styles.headerCopy}>
              <ThemedText type="label" themeColor="accent">
                Lifestack
              </ThemedText>
              <ThemedText type="screenTitle">{isViewingToday ? 'Today' : formatDayTitle(selectedDate)}</ThemedText>
              <ThemedText themeColor="textSecondary">
                {isLoading
                  ? 'Loading your local stack...'
                  : `${openTasks} focused tasks are ready for ${formatDayShort(selectedDate)}.`}
              </ThemedText>
            </View>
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

          <ThemedView type="backgroundElement" style={styles.heroCard}>
            <View>
              <ThemedText type="label" themeColor="textSecondary">
                {formatDayLong(selectedDate)}
              </ThemedText>
              <ThemedText type="section" style={styles.heroTitle}>
                Start with the next useful step.
              </ThemedText>
            </View>
            <Pressable
              onPress={() => {
                setEditingTask(null);
                setIsEditorOpen(true);
              }}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
              <ThemedText type="smallBold" style={styles.primaryButtonText}>
                Add task
              </ThemedText>
            </Pressable>
          </ThemedView>

          <View style={styles.statsGrid}>
            {viewCounts.map((item) => (
              <Pressable
                key={item.label}
                onPress={() => setActiveView(item.view)}
                style={({ pressed }) => [styles.statPressable, pressed && styles.pressed]}>
                <ThemedView
                  type={activeView === item.view ? 'backgroundSelected' : 'backgroundElement'}
                  style={styles.statCard}>
                  <ThemedText type="subtitle">{item.value}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {item.label}
                  </ThemedText>
                </ThemedView>
              </Pressable>
            ))}
          </View>

          <View style={styles.sectionHeader}>
            <ThemedText type="section">{getViewTitle(activeView, selectedDate)}</ThemedText>
            {activeView !== 'today' && (
              <Pressable onPress={() => setActiveView('today')} style={({ pressed }) => pressed && styles.pressed}>
                <ThemedText type="smallBold" themeColor="accent">
                  Today
                </ThemedText>
              </Pressable>
            )}
          </View>

          <View style={styles.taskList}>
            {visibleTasks.length > 0 ? (
              visibleTasks.map((task) => (
                <TaskCard
                  task={task}
                  key={task.id}
                  onEdit={() => {
                    setEditingTask(task);
                    setIsEditorOpen(true);
                  }}
                  onToggle={() => void toggleTask(task.id)}
                />
              ))
            ) : (
              <ThemedView type="backgroundElement" style={styles.emptyState}>
                <ThemedText type="section">Nothing here yet.</ThemedText>
                <ThemedText themeColor="textSecondary">
                  Add a task for {formatDayShort(selectedDate)} or switch views to keep shaping the stack.
                </ThemedText>
              </ThemedView>
            )}
          </View>
        </ScrollView>
        <TaskEditor
          isVisible={isEditorOpen}
          task={editingTask}
          initialDueDateKey={selectedDateKey}
          subtasks={editingTask ? (subtasksByTaskId[editingTask.id] ?? []) : []}
          projects={projects}
          onClose={() => setIsEditorOpen(false)}
          onSave={async (input) => {
            if (editingTask) {
              await editTask({ id: editingTask.id, ...input });
            } else {
              await addTask(input);
            }

            setIsEditorOpen(false);
          }}
          onDelete={
            editingTask
              ? async () => {
                  await removeTask(editingTask.id);
                  setIsEditorOpen(false);
                }
              : undefined
          }
          onAddSubtask={async (title) => {
            if (editingTask) {
              await addSubtask({ parentTaskId: editingTask.id, title });
            }
          }}
          onToggleSubtask={async (id) => toggleSubtask(id)}
          onDeleteSubtask={async (id) => removeSubtask(id)}
        />
      </SafeAreaView>
    </ThemedView>
  );
}

function TaskCard({
  task,
  onEdit,
  onToggle,
}: {
  task: TaskWithProject;
  onEdit: () => void;
  onToggle: () => void;
}) {
  const theme = useTheme();
  const progress =
    task.subtasksTotal === 0 ? 0 : Math.round((task.subtasksDone / task.subtasksTotal) * 100);
  const completed = task.status === 'completed';
  const badges = getTaskBadges(task);

  return (
    <ThemedView type="backgroundElement" style={[styles.taskCard, completed && styles.doneCard]}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: completed }}
        style={[
          styles.checkRing,
          { borderColor: completed ? theme.success : theme.border },
          completed && { backgroundColor: theme.success },
        ]}
      />
      <View style={styles.taskBody}>
        <Pressable onPress={onEdit} style={({ pressed }) => pressed && styles.pressed}>
          <ThemedText style={completed && styles.doneText}>{task.title}</ThemedText>
        </Pressable>
        <View style={styles.taskMeta}>
          <ThemedText type="small" themeColor="textSecondary">
            {task.projectName}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {formatDueLabel(task.dueAt)}
          </ThemedText>
          <ThemedText type="smallBold" themeColor={task.priority === 'high' ? 'warning' : 'accent'}>
            {priorityLabels[task.priority]}
          </ThemedText>
        </View>
        {badges.length > 0 && (
          <View style={styles.badgeRow}>
            {badges.map((badge) => (
              <View
                key={badge}
                style={[styles.metaBadge, { backgroundColor: theme.accentSoft }]}>
                <ThemedText type="smallBold" themeColor="accent">
                  {badge}
                </ThemedText>
              </View>
            ))}
          </View>
        )}
        {task.subtasksTotal > 0 && (
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${progress}%`, backgroundColor: completed ? theme.success : theme.accent },
              ]}
            />
          </View>
        )}
      </View>
      <Pressable onPress={onEdit} style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}>
        <ThemedText type="smallBold" themeColor="accent">
          Edit
        </ThemedText>
      </Pressable>
    </ThemedView>
  );
}

type DuePreset = 'today' | 'tomorrow' | 'date';
type ReminderPreset = 'none' | 'at-due-time' | 'one-hour-before';
type RecurrencePreset = 'none' | 'daily' | 'weekly' | 'monthly';

type TaskEditorProps = {
  isVisible: boolean;
  task: TaskWithProject | null;
  initialDueDateKey: string;
  subtasks: Task[];
  projects: Project[];
  onClose: () => void;
  onSave: (input: TaskInput) => Promise<void>;
  onDelete?: () => Promise<void>;
  onAddSubtask: (title: string) => Promise<void>;
  onToggleSubtask: (id: string) => Promise<void>;
  onDeleteSubtask: (id: string) => Promise<void>;
};

function TaskEditor({
  isVisible,
  task,
  initialDueDateKey,
  subtasks,
  projects,
  onClose,
  onSave,
  onDelete,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
}: TaskEditorProps) {
  const theme = useTheme();
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [projectId, setProjectId] = useState('inbox');
  const [priority, setPriority] = useState<Priority>('medium');
  const [duePreset, setDuePreset] = useState<DuePreset>('today');
  const [dueDateInput, setDueDateInput] = useState('');
  const [reminderPreset, setReminderPreset] = useState<ReminderPreset>('none');
  const [recurrencePreset, setRecurrencePreset] = useState<RecurrencePreset>('none');
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!isVisible) {
      return;
    }

    if (task) {
      setTitle(task.title);
      setNotes(task.notes ?? '');
      setProjectId(task.projectId);
      setPriority(task.priority);
      setDuePreset(getDuePreset(task.dueAt));
      setDueDateInput(task.dueAt ? formatDateInput(new Date(task.dueAt)) : '');
      setReminderPreset(getReminderPreset(task.dueAt, task.reminderAt));
      setRecurrencePreset(getRecurrencePreset(task.recurrenceRule));
      setSubtaskTitle('');
      setEditorError(null);
      setIsConfirmingDelete(false);
      return;
    }

    setTitle('');
    setNotes('');
    setProjectId(projects[0]?.id ?? 'inbox');
    setPriority('medium');
    setDuePreset(getDuePresetFromDateKey(initialDueDateKey));
    setDueDateInput(formatDateInput(dateKeyToDate(initialDueDateKey)));
    setReminderPreset('none');
    setRecurrencePreset('none');
    setSubtaskTitle('');
    setEditorError(null);
    setIsConfirmingDelete(false);
  }, [initialDueDateKey, isVisible, projects, task]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const resetAndClose = () => {
    setTitle('');
    setNotes('');
    setProjectId(projects[0]?.id ?? 'inbox');
    setPriority('medium');
    setDuePreset(getDuePresetFromDateKey(initialDueDateKey));
    setDueDateInput(formatDateInput(dateKeyToDate(initialDueDateKey)));
    setReminderPreset('none');
    setRecurrencePreset('none');
    setSubtaskTitle('');
    setEditorError(null);
    setIsConfirmingDelete(false);
    onClose();
  };

  const saveTask = async () => {
    if (!title.trim()) {
      return;
    }

    setIsSaving(true);
    setEditorError(null);

    try {
      const dueAt = duePresetToDate(duePreset, task?.dueAt ?? null, dueDateInput);
      await onSave({
        title,
        notes,
        projectId,
        priority,
        dueAt,
        reminderAt: reminderPresetToDate(reminderPreset, dueAt),
        recurrenceRule: recurrencePresetToRule(recurrencePreset),
      });
      setTitle('');
      setNotes('');
    } catch (nextError) {
      setEditorError(nextError instanceof Error ? nextError.message : 'Unable to save this task.');
    } finally {
      setIsSaving(false);
    }
  };

  const saveSubtask = async () => {
    if (!subtaskTitle.trim()) {
      return;
    }

    setEditorError(null);

    try {
      await onAddSubtask(subtaskTitle);
      setSubtaskTitle('');
    } catch (nextError) {
      setEditorError(nextError instanceof Error ? nextError.message : 'Unable to add this subtask.');
    }
  };

  return (
    <Modal visible={isVisible} transparent animationType="slide" onRequestClose={resetAndClose}>
      <View style={styles.modalScrim}>
        <ThemedView type="backgroundElement" style={styles.editorSheet}>
          <View style={styles.editorHeader}>
            <ThemedText type="section">{task ? 'Edit task' : 'Add task'}</ThemedText>
            <Pressable onPress={resetAndClose} style={({ pressed }) => pressed && styles.pressed}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                Close
              </ThemedText>
            </Pressable>
          </View>

          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Task name"
            placeholderTextColor={theme.textSecondary}
            style={[
              styles.input,
              { color: theme.text, borderColor: theme.border, backgroundColor: theme.background },
            ]}
          />

          {editorError && (
            <ThemedView type="backgroundSelected" style={styles.inlineError}>
              <ThemedText type="smallBold" themeColor="danger">
                {editorError}
              </ThemedText>
            </ThemedView>
          )}
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Notes"
            placeholderTextColor={theme.textSecondary}
            multiline
            style={[
              styles.input,
              styles.notesInput,
              { color: theme.text, borderColor: theme.border, backgroundColor: theme.background },
            ]}
          />

          <OptionGroup label="Project">
            {projects.map((project) => (
              <OptionPill
                key={project.id}
                label={project.name}
                isSelected={projectId === project.id}
                onPress={() => setProjectId(project.id)}
              />
            ))}
          </OptionGroup>

          <OptionGroup label="Priority">
            {(['low', 'medium', 'high'] as Priority[]).map((item) => (
              <OptionPill
                key={item}
                label={priorityLabels[item]}
                isSelected={priority === item}
                onPress={() => setPriority(item)}
              />
            ))}
          </OptionGroup>

          <OptionGroup label="Due">
            {(['today', 'tomorrow', 'date'] as DuePreset[]).map((item) => (
              <OptionPill
                key={item}
                label={item === 'today' ? 'Today' : item === 'tomorrow' ? 'Tomorrow' : 'Date'}
                isSelected={duePreset === item}
                onPress={() => {
                  setDuePreset(item);

                  if (item === 'date' && !dueDateInput) {
                    setDueDateInput(formatDateInput(task?.dueAt ? new Date(task.dueAt) : new Date()));
                  }
                }}
              />
            ))}
          </OptionGroup>

          {duePreset === 'date' && (
            <View style={styles.dateInputGroup}>
              <TextInput
                value={dueDateInput}
                onChangeText={setDueDateInput}
                placeholder="MM/DD/YYYY"
                placeholderTextColor={theme.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="numbers-and-punctuation"
                style={[
                  styles.input,
                  { color: theme.text, borderColor: theme.border, backgroundColor: theme.background },
                ]}
              />
              <ThemedText type="small" themeColor="textSecondary">
                Enter a due date like 07/12/2026.
              </ThemedText>
            </View>
          )}

          <OptionGroup label="Reminder">
            {(['none', 'at-due-time', 'one-hour-before'] as ReminderPreset[]).map((item) => (
              <OptionPill
                key={item}
                label={
                  item === 'none'
                    ? 'None'
                    : item === 'at-due-time'
                      ? 'At due time'
                      : '1 hour before'
                }
                isSelected={reminderPreset === item}
                onPress={() => setReminderPreset(item)}
              />
            ))}
          </OptionGroup>

          <OptionGroup label="Repeat">
            {(['none', 'daily', 'weekly', 'monthly'] as RecurrencePreset[]).map((item) => (
              <OptionPill
                key={item}
                label={item === 'none' ? 'None' : item[0].toUpperCase() + item.slice(1)}
                isSelected={recurrencePreset === item}
                onPress={() => setRecurrencePreset(item)}
              />
            ))}
          </OptionGroup>

          {task && (
            <View style={styles.optionGroup}>
              <ThemedText type="label" themeColor="textSecondary">
                Subtasks
              </ThemedText>
              <View style={styles.subtaskList}>
                {subtasks.map((subtask) => (
                  <View key={subtask.id} style={styles.subtaskRow}>
                    <Pressable
                      onPress={() => void onToggleSubtask(subtask.id)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: subtask.status === 'completed' }}
                      style={[
                        styles.smallCheckRing,
                        {
                          borderColor:
                            subtask.status === 'completed' ? theme.success : theme.border,
                          backgroundColor:
                            subtask.status === 'completed' ? theme.success : 'transparent',
                        },
                      ]}
                    />
                    <ThemedText
                      style={[styles.subtaskText, subtask.status === 'completed' && styles.doneText]}>
                      {subtask.title}
                    </ThemedText>
                    <Pressable
                      onPress={() => void onDeleteSubtask(subtask.id)}
                      style={({ pressed }) => pressed && styles.pressed}>
                      <ThemedText type="smallBold" themeColor="danger">
                        Remove
                      </ThemedText>
                    </Pressable>
                  </View>
                ))}
                <View style={styles.addSubtaskRow}>
                  <TextInput
                    value={subtaskTitle}
                    onChangeText={setSubtaskTitle}
                    placeholder="Add subtask"
                    placeholderTextColor={theme.textSecondary}
                    style={[
                      styles.input,
                      styles.subtaskInput,
                      {
                        color: theme.text,
                        borderColor: theme.border,
                        backgroundColor: theme.background,
                      },
                    ]}
                  />
                  <Pressable
                    disabled={!subtaskTitle.trim()}
                    onPress={() => void saveSubtask()}
                    style={({ pressed }) => [
                      styles.addSubtaskButton,
                      !subtaskTitle.trim() && styles.disabledButton,
                      pressed && styles.pressed,
                    ]}>
                    <ThemedText type="smallBold" style={styles.primaryButtonText}>
                      Add
                    </ThemedText>
                  </Pressable>
                </View>
              </View>
            </View>
          )}

          <View style={styles.editorActions}>
            {onDelete &&
              (isConfirmingDelete ? (
                <View style={styles.confirmDeleteRow}>
                  <ThemedText type="small" themeColor="danger">
                    Delete this task?
                  </ThemedText>
                  <Pressable
                    onPress={() => setIsConfirmingDelete(false)}
                    style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}>
                    <ThemedText type="smallBold" themeColor="textSecondary">
                      Cancel
                    </ThemedText>
                  </Pressable>
                  <Pressable
                    onPress={() => void onDelete()}
                    style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}>
                    <ThemedText type="smallBold" themeColor="danger">
                      Confirm
                    </ThemedText>
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  onPress={() => setIsConfirmingDelete(true)}
                  style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}>
                  <ThemedText type="smallBold" themeColor="danger">
                    Delete
                  </ThemedText>
                </Pressable>
              ))}
            <Pressable
              disabled={!title.trim() || isSaving}
              onPress={() => void saveTask()}
              style={({ pressed }) => [
                styles.saveButton,
                (!title.trim() || isSaving) && styles.disabledButton,
                pressed && styles.pressed,
              ]}>
              <ThemedText type="smallBold" style={styles.primaryButtonText}>
                {isSaving ? 'Saving...' : 'Save task'}
              </ThemedText>
            </Pressable>
          </View>
        </ThemedView>
      </View>
    </Modal>
  );
}

function OptionGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.optionGroup}>
      <ThemedText type="label" themeColor="textSecondary">
        {label}
      </ThemedText>
      <View style={styles.optionRow}>{children}</View>
    </View>
  );
}

function OptionPill({
  label,
  isSelected,
  onPress,
}: {
  label: string;
  isSelected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.optionPill,
        {
          backgroundColor: isSelected ? theme.accent : theme.background,
          borderColor: isSelected ? theme.accent : theme.border,
        },
        pressed && styles.pressed,
      ]}>
      <ThemedText type="smallBold" style={isSelected && styles.primaryButtonText}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

function isTaskDueOnDate(dueAt: string | null, dateKey: string) {
  if (!dueAt) {
    return false;
  }

  return toDateKey(new Date(dueAt)) === dateKey;
}

function filterTasksForView(tasks: TaskWithProject[], view: TodayView, selectedDateKey: string) {
  if (view === 'inbox') {
    return tasks.filter((task) => task.projectId === 'inbox' && task.status === 'active');
  }

  if (view === 'upcoming') {
    return tasks.filter((task) => task.status === 'active' && isTaskUpcoming(task.dueAt));
  }

  if (view === 'completed') {
    return tasks.filter((task) => task.status === 'completed');
  }

  return tasks.filter((task) => isTaskDueOnDate(task.dueAt, selectedDateKey));
}

function isTaskUpcoming(dueAt: string | null) {
  if (!dueAt) {
    return false;
  }

  const dueDate = new Date(dueAt);

  return dueDate.toDateString() !== new Date().toDateString() && dueDate > new Date();
}

function getViewTitle(view: TodayView, selectedDate: Date) {
  return {
    inbox: 'Inbox tasks',
    today: `${formatDayShort(selectedDate)} stack`,
    upcoming: 'Upcoming tasks',
    completed: 'Completed tasks',
  }[view];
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

function getDuePreset(dueAt: string | null): DuePreset {
  if (!dueAt) {
    return 'today';
  }

  const dueDate = new Date(dueAt);
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (dueDate.toDateString() === today.toDateString()) {
    return 'today';
  }

  if (dueDate.toDateString() === tomorrow.toDateString()) {
    return 'tomorrow';
  }

  return 'date';
}

function getDuePresetFromDateKey(dateKey: string): DuePreset {
  const dueDate = dateKeyToDate(dateKey);
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (dueDate.toDateString() === today.toDateString()) {
    return 'today';
  }

  if (dueDate.toDateString() === tomorrow.toDateString()) {
    return 'tomorrow';
  }

  return 'date';
}

function duePresetToDate(preset: DuePreset, existingDueAt: string | null, dateInput: string) {
  const date = preset === 'date' ? parseDueDateInput(dateInput) : new Date();

  if (preset === 'tomorrow') {
    date.setDate(date.getDate() + 1);
  }

  if (existingDueAt) {
    const existingDate = new Date(existingDueAt);
    date.setHours(existingDate.getHours(), existingDate.getMinutes(), 0, 0);
  } else {
    date.setHours(9, 0, 0, 0);
  }

  return date.toISOString();
}

function parseDueDateInput(input: string) {
  const trimmedInput = input.trim();
  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmedInput);
  const dashMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmedInput);

  const year = slashMatch ? Number(slashMatch[3]) : dashMatch ? Number(dashMatch[1]) : NaN;
  const month = slashMatch ? Number(slashMatch[1]) : dashMatch ? Number(dashMatch[2]) : NaN;
  const day = slashMatch ? Number(slashMatch[2]) : dashMatch ? Number(dashMatch[3]) : NaN;
  const date = new Date(year, month - 1, day);

  if (
    !trimmedInput ||
    Number.isNaN(year) ||
    Number.isNaN(month) ||
    Number.isNaN(day) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    throw new Error('Enter a valid due date, like 07/12/2026.');
  }

  return date;
}

function formatDateInput(date: Date) {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${month}/${day}/${date.getFullYear()}`;
}

function getValidDateKey(date: string | string[] | undefined) {
  const dateKey = Array.isArray(date) ? date[0] : date;

  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return null;
  }

  const parsedDate = dateKeyToDate(dateKey);

  return toDateKey(parsedDate) === dateKey ? dateKey : null;
}

function dateKeyToDate(dateKey: string) {
  return new Date(`${dateKey}T12:00:00`);
}

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDayTitle(date: Date) {
  return date.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
}

function formatDayShort(date: Date) {
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatDayLong(date: Date) {
  return date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

function getReminderPreset(dueAt: string | null, reminderAt: string | null): ReminderPreset {
  if (!dueAt || !reminderAt) {
    return 'none';
  }

  const offset = new Date(dueAt).getTime() - new Date(reminderAt).getTime();
  return offset >= 55 * 60 * 1000 ? 'one-hour-before' : 'at-due-time';
}

function reminderPresetToDate(preset: ReminderPreset, dueAt: string | null) {
  if (preset === 'none' || !dueAt) {
    return null;
  }

  const reminderDate = new Date(dueAt);

  if (preset === 'one-hour-before') {
    reminderDate.setHours(reminderDate.getHours() - 1);
  }

  return reminderDate.toISOString();
}

function getRecurrencePreset(recurrenceRule: string | null): RecurrencePreset {
  if (recurrenceRule === 'FREQ=DAILY') {
    return 'daily';
  }

  if (recurrenceRule?.startsWith('FREQ=WEEKLY')) {
    return 'weekly';
  }

  if (recurrenceRule === 'FREQ=MONTHLY') {
    return 'monthly';
  }

  return 'none';
}

function recurrencePresetToRule(preset: RecurrencePreset) {
  return {
    none: null,
    daily: 'FREQ=DAILY',
    weekly: 'FREQ=WEEKLY',
    monthly: 'FREQ=MONTHLY',
  }[preset];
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
    flexDirection: 'row',
    gap: Spacing.three,
    alignItems: 'center',
  },
  brandMark: {
    width: 52,
    height: 52,
  },
  brandLayer: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: Radius.small,
    left: 5,
    top: 5,
  },
  brandLayerOffset: {
    left: 14,
    top: 14,
    backgroundColor: 'transparent',
    borderWidth: 2,
  },
  headerCopy: {
    flex: 1,
    gap: Spacing.one,
  },
  heroCard: {
    borderRadius: Radius.large,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  statusCard: {
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  heroTitle: {
    marginTop: Spacing.one,
  },
  primaryButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#2F6F5E',
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  primaryButtonText: {
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.75,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  statCard: {
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: Spacing.one,
    minHeight: 116,
    width: '100%',
  },
  statPressable: {
    flexBasis: '47%',
    flexGrow: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.three,
  },
  taskList: {
    gap: Spacing.two,
  },
  emptyState: {
    borderRadius: Radius.large,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  taskCard: {
    borderRadius: Radius.medium,
    padding: Spacing.three,
    flexDirection: 'row',
    gap: Spacing.three,
  },
  doneCard: {
    opacity: 0.72,
  },
  checkRing: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    marginTop: 1,
  },
  taskBody: {
    flex: 1,
    gap: Spacing.two,
  },
  editButton: {
    alignSelf: 'flex-start',
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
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
  doneText: {
    textDecorationLine: 'line-through',
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(127, 127, 127, 0.18)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  modalScrim: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.36)',
  },
  editorSheet: {
    borderTopLeftRadius: Radius.large,
    borderTopRightRadius: Radius.large,
    padding: Spacing.three,
    gap: Spacing.three,
    maxHeight: '92%',
  },
  editorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
    lineHeight: 22,
  },
  notesInput: {
    minHeight: 78,
    textAlignVertical: 'top',
  },
  inlineError: {
    borderRadius: Radius.small,
    padding: Spacing.two,
  },
  optionGroup: {
    gap: Spacing.two,
  },
  dateInputGroup: {
    gap: Spacing.one,
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  optionPill: {
    borderWidth: 1,
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  subtaskList: {
    gap: Spacing.two,
  },
  subtaskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  smallCheckRing: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
  },
  subtaskText: {
    flex: 1,
  },
  addSubtaskRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  subtaskInput: {
    flex: 1,
  },
  addSubtaskButton: {
    justifyContent: 'center',
    backgroundColor: '#2F6F5E',
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.three,
  },
  editorActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.two,
  },
  saveButton: {
    backgroundColor: '#2F6F5E',
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  deleteButton: {
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  confirmDeleteRow: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  disabledButton: {
    opacity: 0.45,
  },
});
