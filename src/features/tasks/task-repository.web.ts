import { supabase } from '@/lib/supabase';

import { seedProjects, seedTasks } from './seed';
import {
  DashboardCounts,
  Project,
  ProjectInput,
  SubtaskInput,
  Task,
  TaskInput,
  TaskUpdateInput,
  TaskWithProject,
} from './types';

const storageKey = 'lifestack.task-store.v1';
const INBOX_PROJECT_NAME = 'Inbox';
const INBOX_PROJECT_COLOR = '#2F6F5E';

type PersistedTaskStore = {
  projects: Project[];
  tasks: Task[];
};

type CloudProjectRow = {
  color?: string | null;
  created_at?: string | null;
  id: string;
  name?: string | null;
  sort_order?: number | null;
  updated_at?: string | null;
  user_id?: string | null;
};

type CloudTaskRow = {
  completed_at?: string | null;
  created_at?: string | null;
  due_at?: string | null;
  id: string;
  notes?: string | null;
  parent_task_id?: string | null;
  priority?: Task['priority'] | null;
  project_id?: string | null;
  recurrence_rule?: string | null;
  reminder_at?: string | null;
  sort_order?: number | null;
  status?: Task['status'] | null;
  title?: string | null;
  updated_at?: string | null;
  user_id?: string | null;
};

export async function initializeTaskDatabase() {
  const userId = await getSignedInUserId();

  if (userId) {
    await ensureCloudInboxProject(userId);
    return;
  }

  initializeLocalStore();
}

export async function loadProjects(): Promise<Project[]> {
  const userId = await getSignedInUserId();

  if (!userId) {
    return loadLocalProjects();
  }

  await ensureCloudInboxProject(userId);
  const { data, error } = await supabase
    .from('projects')
    .select('*')
    .eq('user_id', userId)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    throw error;
  }

  return (data as CloudProjectRow[]).map(mapCloudProject);
}

export async function createProject(input: ProjectInput) {
  const userId = await getSignedInUserId();

  if (!userId) {
    createLocalProject(input);
    return;
  }

  const { error } = await supabase.from('projects').insert({
    user_id: userId,
    name: input.name.trim(),
    color: input.color,
    sort_order: Date.now(),
  });

  if (error) {
    throw error;
  }
}

export async function loadTopLevelTasks(): Promise<TaskWithProject[]> {
  const userId = await getSignedInUserId();

  if (!userId) {
    return loadLocalTopLevelTasks();
  }

  const { tasks, projects } = await loadCloudStore(userId);
  return buildTasksWithProjects(tasks, projects).filter((task) => !task.parentTaskId).sort(compareTasks);
}

export async function loadSubtasksByParent(): Promise<Record<string, Task[]>> {
  const userId = await getSignedInUserId();

  if (!userId) {
    return loadLocalSubtasksByParent();
  }

  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .eq('user_id', userId)
    .order('status', { ascending: true })
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) {
    throw error;
  }

  return (data as CloudTaskRow[])
    .map(mapCloudTask)
    .filter((task) => task.parentTaskId)
    .reduce<Record<string, Task[]>>((accumulator, task) => {
      if (!task.parentTaskId) {
        return accumulator;
      }

      accumulator[task.parentTaskId] ??= [];
      accumulator[task.parentTaskId].push(task);
      return accumulator;
    }, {});
}

export async function loadDashboardCounts(): Promise<DashboardCounts> {
  const userId = await getSignedInUserId();

  if (!userId) {
    return loadLocalDashboardCounts();
  }

  const { tasks } = await loadCloudStore(userId);
  const topLevelTasks = tasks.filter((task) => !task.parentTaskId);

  return {
    inbox: topLevelTasks.filter((task) => task.projectId === 'inbox' && task.status === 'active').length,
    today: topLevelTasks.filter((task) => isDueToday(task.dueAt)).length,
    upcoming: topLevelTasks.filter((task) => isUpcoming(task.dueAt) && task.status === 'active').length,
    completed: topLevelTasks.filter((task) => task.status === 'completed').length,
  };
}

export async function createTask(input: TaskInput) {
  const userId = await getSignedInUserId();

  if (!userId) {
    return createLocalTask(input);
  }

  const insertPayload = buildCloudTaskInsert(input, userId);
  const { data, error } = await supabase.from('tasks').insert(insertPayload).select('id').single();

  if (error) {
    throw error;
  }

  return data.id as string;
}

export async function updateTask(input: TaskUpdateInput) {
  const userId = await getSignedInUserId();

  if (!userId) {
    updateLocalTask(input);
    return;
  }

  const updatePayload = buildCloudTaskUpdate(input);
  const { error } = await supabase.from('tasks').update(updatePayload).eq('id', input.id).eq('user_id', userId);

  if (error) {
    throw error;
  }
}

export async function toggleTaskStatus(id: string) {
  const userId = await getSignedInUserId();

  if (!userId) {
    toggleLocalTaskStatus(id);
    return;
  }

  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    throw new Error('Task no longer exists.');
  }

  const task = mapCloudTask(data as CloudTaskRow);
  const nextStatus: Task['status'] = task.status === 'completed' ? 'active' : 'completed';
  const { error: updateError } = await supabase
    .from('tasks')
    .update({
      status: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('user_id', userId);

  if (updateError) {
    throw updateError;
  }

  if (nextStatus === 'completed' && task.recurrenceRule && !task.parentTaskId) {
    const recurringTask = createNextRecurringTask(task);

    if (recurringTask) {
      await createTask({
        title: recurringTask.title,
        notes: recurringTask.notes,
        projectId: recurringTask.projectId,
        dueAt: recurringTask.dueAt,
        reminderAt: recurringTask.reminderAt,
        priority: recurringTask.priority,
        recurrenceRule: recurringTask.recurrenceRule,
      });
    }
  }
}

export async function deleteTask(id: string) {
  const userId = await getSignedInUserId();

  if (!userId) {
    deleteLocalTask(id);
    return;
  }

  const { error: subtaskError } = await supabase
    .from('tasks')
    .delete()
    .eq('user_id', userId)
    .eq('parent_task_id', id);

  if (subtaskError && !isMissingColumnError(subtaskError)) {
    throw subtaskError;
  }

  const { error } = await supabase.from('tasks').delete().eq('id', id).eq('user_id', userId);

  if (error) {
    throw error;
  }
}

export async function createSubtask(input: SubtaskInput) {
  const userId = await getSignedInUserId();

  if (!userId) {
    await createLocalSubtask(input);
    return;
  }

  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .eq('id', input.parentTaskId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    throw new Error('Parent task no longer exists.');
  }

  const parent = mapCloudTask(data as CloudTaskRow);
  await createTask({
    title: input.title,
    notes: null,
    projectId: parent.projectId,
    dueAt: parent.dueAt,
    reminderAt: null,
    priority: parent.priority,
    recurrenceRule: null,
    parentTaskId: parent.id,
  });
}

async function getSignedInUserId() {
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user?.id) {
    return null;
  }

  return data.user.id;
}

async function ensureCloudInboxProject(userId: string) {
  const { data, error } = await supabase
    .from('projects')
    .select('id')
    .eq('user_id', userId)
    .eq('name', INBOX_PROJECT_NAME)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (data?.id) {
    return data.id as string;
  }

  const { data: createdProject, error: createError } = await supabase
    .from('projects')
    .insert({
      user_id: userId,
      name: INBOX_PROJECT_NAME,
      color: INBOX_PROJECT_COLOR,
      sort_order: 0,
    })
    .select('id')
    .single();

  if (createError) {
    throw createError;
  }

  return createdProject.id as string;
}

async function loadCloudStore(userId: string) {
  await ensureCloudInboxProject(userId);

  const [projectsResult, tasksResult] = await Promise.all([
    supabase.from('projects').select('*').eq('user_id', userId),
    supabase.from('tasks').select('*').eq('user_id', userId),
  ]);

  if (projectsResult.error) {
    throw projectsResult.error;
  }

  if (tasksResult.error) {
    throw tasksResult.error;
  }

  return {
    projects: (projectsResult.data as CloudProjectRow[]).map(mapCloudProject),
    tasks: (tasksResult.data as CloudTaskRow[]).map(mapCloudTask),
  };
}

function mapCloudProject(project: CloudProjectRow): Project {
  const now = new Date().toISOString();

  return {
    id: project.id,
    name: project.name ?? 'Inbox',
    color: project.color ?? INBOX_PROJECT_COLOR,
    sortOrder: project.sort_order ?? 0,
    createdAt: project.created_at ?? now,
    updatedAt: project.updated_at ?? project.created_at ?? now,
  };
}

function mapCloudTask(task: CloudTaskRow): Task {
  const now = new Date().toISOString();

  return {
    id: task.id,
    title: task.title ?? 'Untitled task',
    notes: task.notes ?? null,
    projectId: task.project_id ?? 'inbox',
    dueAt: task.due_at ?? null,
    reminderAt: task.reminder_at ?? null,
    priority: task.priority ?? 'medium',
    status: task.status ?? 'active',
    recurrenceRule: task.recurrence_rule ?? null,
    parentTaskId: task.parent_task_id ?? null,
    sortOrder: task.sort_order ?? 0,
    createdAt: task.created_at ?? now,
    updatedAt: task.updated_at ?? task.created_at ?? now,
    completedAt: task.completed_at ?? null,
  };
}

function buildCloudTaskInsert(input: TaskInput, userId: string) {
  return removeUndefinedValues({
    user_id: userId,
    project_id: input.projectId,
    title: input.title.trim(),
    notes: input.notes?.trim() || null,
    due_at: input.dueAt ?? null,
    priority: input.priority,
    status: 'active',
    sort_order: Date.now(),
    parent_task_id: input.parentTaskId || undefined,
    recurrence_rule: input.recurrenceRule || undefined,
    reminder_at: input.reminderAt || undefined,
  });
}

function buildCloudTaskUpdate(input: TaskUpdateInput) {
  return removeUndefinedValues({
    title: input.title?.trim(),
    notes: input.notes === undefined ? undefined : input.notes?.trim() || null,
    project_id: input.projectId,
    due_at: input.dueAt === undefined ? undefined : input.dueAt,
    priority: input.priority,
    recurrence_rule: input.recurrenceRule || undefined,
    reminder_at: input.reminderAt || undefined,
    updated_at: new Date().toISOString(),
  });
}

function removeUndefinedValues<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined));
}

function buildTasksWithProjects(tasks: Task[], projects: Project[]) {
  return tasks.map((task) => {
    const project = projects.find((item) => item.id === task.projectId);
    const subtasks = tasks.filter((item) => item.parentTaskId === task.id);

    return {
      ...task,
      projectName: project?.name ?? 'Inbox',
      projectColor: project?.color ?? INBOX_PROJECT_COLOR,
      subtasksDone: subtasks.filter((item) => item.status === 'completed').length,
      subtasksTotal: subtasks.length,
    };
  });
}

function isMissingColumnError(error: unknown) {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const message = 'message' in error ? String(error.message) : '';
  return message.includes('parent_task_id') && message.includes('does not exist');
}

function initializeLocalStore() {
  if (!readStore()) {
    writeStore({ projects: seedProjects, tasks: seedTasks });
  }

  rollOverIncompleteTasks();
}

function loadLocalProjects(): Promise<Project[]> {
  return Promise.resolve([...getStore().projects].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)));
}

function createLocalProject(input: ProjectInput) {
  const store = getStore();
  const now = new Date().toISOString();

  writeStore({
    ...store,
    projects: [
      ...store.projects,
      {
        id: createId('project'),
        name: input.name.trim(),
        color: input.color,
        sortOrder: Date.now(),
        createdAt: now,
        updatedAt: now,
      },
    ],
  });
}

function loadLocalTopLevelTasks(): Promise<TaskWithProject[]> {
  const store = getStore();
  return Promise.resolve(buildTasksWithProjects(store.tasks, store.projects).filter((task) => !task.parentTaskId).sort(compareTasks));
}

function loadLocalSubtasksByParent(): Promise<Record<string, Task[]>> {
  return Promise.resolve(
    getStore()
      .tasks.filter((task) => task.parentTaskId)
      .sort((a, b) => statusRank(a.status) - statusRank(b.status) || a.sortOrder - b.sortOrder)
      .reduce<Record<string, Task[]>>((accumulator, task) => {
        if (!task.parentTaskId) {
          return accumulator;
        }

        accumulator[task.parentTaskId] ??= [];
        accumulator[task.parentTaskId].push(task);
        return accumulator;
      }, {}),
  );
}

function loadLocalDashboardCounts(): Promise<DashboardCounts> {
  const tasks = getStore().tasks.filter((task) => !task.parentTaskId);

  return Promise.resolve({
    inbox: tasks.filter((task) => task.projectId === 'inbox' && task.status === 'active').length,
    today: tasks.filter((task) => isDueToday(task.dueAt)).length,
    upcoming: tasks.filter((task) => isUpcoming(task.dueAt) && task.status === 'active').length,
    completed: tasks.filter((task) => task.status === 'completed').length,
  });
}

function createLocalTask(input: TaskInput) {
  const store = getStore();
  const now = new Date().toISOString();
  const id = createId();

  writeStore({
    ...store,
    tasks: [
      ...store.tasks,
      {
        id,
        title: input.title.trim(),
        notes: input.notes?.trim() || null,
        projectId: input.projectId,
        dueAt: input.dueAt ?? null,
        reminderAt: input.reminderAt ?? null,
        priority: input.priority,
        status: 'active',
        recurrenceRule: input.recurrenceRule ?? null,
        parentTaskId: input.parentTaskId ?? null,
        sortOrder: Date.now(),
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      },
    ],
  });

  return Promise.resolve(id);
}

function updateLocalTask(input: TaskUpdateInput) {
  const store = getStore();
  const now = new Date().toISOString();

  writeStore({
    ...store,
    tasks: store.tasks.map((task) =>
      task.id === input.id
        ? {
            ...task,
            title: input.title?.trim() || task.title,
            notes: input.notes?.trim() || null,
            projectId: input.projectId ?? task.projectId,
            dueAt: input.dueAt ?? null,
            reminderAt: input.reminderAt ?? null,
            priority: input.priority ?? task.priority,
            recurrenceRule: input.recurrenceRule ?? null,
            updatedAt: now,
          }
        : task,
    ),
  });
}

function toggleLocalTaskStatus(id: string) {
  const store = getStore();
  const now = new Date().toISOString();
  const task = store.tasks.find((item) => item.id === id);

  if (!task) {
    throw new Error('Task no longer exists.');
  }

  const nextStatus: Task['status'] = task.status === 'completed' ? 'active' : 'completed';
  const nextTasks = store.tasks.map((item) =>
    item.id === id
      ? {
          ...item,
          status: nextStatus,
          completedAt: nextStatus === 'completed' ? now : null,
          updatedAt: now,
        }
      : item,
  );
  const recurringTask =
    nextStatus === 'completed' && task.recurrenceRule && !task.parentTaskId
      ? createNextRecurringTask(task)
      : null;

  writeStore({
    ...store,
    tasks: recurringTask ? [...nextTasks, recurringTask] : nextTasks,
  });
}

function deleteLocalTask(id: string) {
  const store = getStore();

  writeStore({
    ...store,
    tasks: store.tasks.filter((task) => task.id !== id && task.parentTaskId !== id),
  });
}

async function createLocalSubtask(input: SubtaskInput) {
  const parent = getStore().tasks.find((task) => task.id === input.parentTaskId);

  if (!parent) {
    throw new Error('Parent task no longer exists.');
  }

  await createLocalTask({
    title: input.title,
    notes: null,
    projectId: parent.projectId,
    dueAt: parent.dueAt,
    reminderAt: null,
    priority: parent.priority,
    recurrenceRule: null,
    parentTaskId: parent.id,
  });
}

function getStore() {
  const store = readStore();

  if (store) {
    return store;
  }

  const seededStore = { projects: seedProjects, tasks: seedTasks };
  writeStore(seededStore);
  return seededStore;
}

function readStore(): PersistedTaskStore | null {
  const rawStore = globalThis.localStorage?.getItem(storageKey);

  if (!rawStore) {
    return null;
  }

  try {
    return JSON.parse(rawStore) as PersistedTaskStore;
  } catch {
    return null;
  }
}

function writeStore(store: PersistedTaskStore) {
  globalThis.localStorage?.setItem(storageKey, JSON.stringify(store));
}

function compareTasks(a: TaskWithProject, b: TaskWithProject) {
  return (
    statusRank(a.status) - statusRank(b.status) ||
    priorityRank(a.priority) - priorityRank(b.priority) ||
    dueRank(a.dueAt) - dueRank(b.dueAt) ||
    a.sortOrder - b.sortOrder
  );
}

function statusRank(status: Task['status']) {
  return status === 'active' ? 0 : 1;
}

function priorityRank(priority: Task['priority']) {
  return { high: 0, medium: 1, low: 2 }[priority];
}

function dueRank(dueAt: string | null) {
  return dueAt ? new Date(dueAt).getTime() : Number.MAX_SAFE_INTEGER;
}

function isDueToday(dueAt: string | null) {
  return dueAt ? new Date(dueAt).toDateString() === new Date().toDateString() : false;
}

function isUpcoming(dueAt: string | null) {
  if (!dueAt) {
    return false;
  }

  const dueDate = new Date(dueAt);
  const today = new Date();

  return dueDate.toDateString() !== today.toDateString() && dueDate > today;
}

function rollOverIncompleteTasks() {
  const store = getStore();
  const now = new Date();
  const todayDate = formatDate(now);
  const lastRolloverDate = globalThis.localStorage?.getItem('lifestack.last-rollover-date');

  if (lastRolloverDate === todayDate) {
    return;
  }

  writeStore({
    ...store,
    tasks: store.tasks.map((task) => {
      if (task.status !== 'active' || !task.dueAt || !isPastDate(task.dueAt)) {
        return task;
      }

      return {
        ...task,
        dueAt: `${todayDate}${task.dueAt.slice(10)}`,
        updatedAt: now.toISOString(),
      };
    }),
  });
  globalThis.localStorage?.setItem('lifestack.last-rollover-date', todayDate);
}

function isPastDate(dueAt: string) {
  const dueDate = new Date(dueAt);
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  return dueDate < startOfToday;
}

function createId(prefix = 'task') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatDate(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createNextRecurringTask(task: Task): Task | null {
  const nextDueAt = getNextRecurrenceDate(task.dueAt, task.recurrenceRule);

  if (!nextDueAt) {
    return null;
  }

  const now = new Date().toISOString();

  return {
    ...task,
    id: createId(),
    dueAt: nextDueAt,
    reminderAt: shiftReminder(task.dueAt, task.reminderAt, nextDueAt),
    status: 'active',
    parentTaskId: null,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
    sortOrder: Date.now(),
  };
}

function getNextRecurrenceDate(dueAt: string | null, recurrenceRule: string | null) {
  if (!dueAt || !recurrenceRule) {
    return null;
  }

  const nextDate = new Date(dueAt);

  if (recurrenceRule === 'FREQ=DAILY') {
    nextDate.setDate(nextDate.getDate() + 1);
  } else if (recurrenceRule === 'FREQ=WEEKLY' || recurrenceRule.startsWith('FREQ=WEEKLY')) {
    nextDate.setDate(nextDate.getDate() + 7);
  } else if (recurrenceRule === 'FREQ=MONTHLY') {
    nextDate.setMonth(nextDate.getMonth() + 1);
  } else {
    return null;
  }

  return nextDate.toISOString();
}

function shiftReminder(previousDueAt: string | null, previousReminderAt: string | null, nextDueAt: string) {
  if (!previousDueAt || !previousReminderAt) {
    return null;
  }

  const reminderOffset = new Date(previousDueAt).getTime() - new Date(previousReminderAt).getTime();
  return new Date(new Date(nextDueAt).getTime() - reminderOffset).toISOString();
}
