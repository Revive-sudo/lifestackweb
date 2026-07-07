import * as SQLite from 'expo-sqlite';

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

const databaseName = 'lifestack.db';

type MetaRow = {
  value: string;
};

type CountRow = {
  count: number;
};

type TaskRow = Omit<TaskWithProject, 'subtasksDone' | 'subtasksTotal'> & {
  subtasksDone: number;
  subtasksTotal: number;
};

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDatabase() {
  databasePromise ??= SQLite.openDatabaseAsync(databaseName);
  return databasePromise;
}

export async function initializeTaskDatabase() {
  const db = await getDatabase();

  try {
    await db.execAsync(`
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        color TEXT NOT NULL,
        sortOrder INTEGER NOT NULL,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        notes TEXT,
        projectId TEXT NOT NULL,
        dueAt TEXT,
        reminderAt TEXT,
        priority TEXT NOT NULL CHECK(priority IN ('low', 'medium', 'high')),
        status TEXT NOT NULL CHECK(status IN ('active', 'completed')),
        recurrenceRule TEXT,
        parentTaskId TEXT,
        sortOrder INTEGER NOT NULL,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL,
        completedAt TEXT,
        FOREIGN KEY(projectId) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY(parentTaskId) REFERENCES tasks(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(projectId);
      CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(dueAt);
      CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
      CREATE INDEX IF NOT EXISTS idx_tasks_parent ON tasks(parentTaskId);
    `);

    const seeded = await db.getFirstAsync<MetaRow>(
      'SELECT value FROM app_meta WHERE key = ?',
      'seedVersion',
    );

    if (!seeded) {
      await seedDatabase(db);
    }

    await rollOverIncompleteTasks(db);
  } catch (error) {
    // If the database is corrupted or has a schema mismatch, delete and recreate it
    console.warn('Database initialization failed, recreating database:', error);
    try {
      await db.closeAsync();
    } catch {
      // Ignore close errors
    }
    databasePromise = null;
    await SQLite.deleteDatabaseAsync(databaseName);
    const newDb = await getDatabase();
    await newDb.execAsync(`
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        color TEXT NOT NULL,
        sortOrder INTEGER NOT NULL,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        notes TEXT,
        projectId TEXT NOT NULL,
        dueAt TEXT,
        reminderAt TEXT,
        priority TEXT NOT NULL CHECK(priority IN ('low', 'medium', 'high')),
        status TEXT NOT NULL CHECK(status IN ('active', 'completed')),
        recurrenceRule TEXT,
        parentTaskId TEXT,
        sortOrder INTEGER NOT NULL,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL,
        completedAt TEXT,
        FOREIGN KEY(projectId) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY(parentTaskId) REFERENCES tasks(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(projectId);
      CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(dueAt);
      CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
      CREATE INDEX IF NOT EXISTS idx_tasks_parent ON tasks(parentTaskId);
    `);
    await seedDatabase(newDb);
  }
}

export async function loadProjects(): Promise<Project[]> {
  const db = await getDatabase();
  return db.getAllAsync<Project>('SELECT * FROM projects ORDER BY sortOrder ASC, name ASC');
}

export async function createProject(input: ProjectInput) {
  const db = await getDatabase();
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO projects (id, name, color, sortOrder, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?)`,
    createId('project'),
    input.name.trim(),
    input.color,
    Date.now(),
    now,
    now,
  );
}

export async function loadTopLevelTasks(): Promise<TaskWithProject[]> {
  const db = await getDatabase();

  return db.getAllAsync<TaskRow>(`
    SELECT
      tasks.*,
      projects.name AS projectName,
      projects.color AS projectColor,
      COALESCE(subtask_counts.subtasksDone, 0) AS subtasksDone,
      COALESCE(subtask_counts.subtasksTotal, 0) AS subtasksTotal
    FROM tasks
    INNER JOIN projects ON projects.id = tasks.projectId
    LEFT JOIN (
      SELECT
        parentTaskId,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS subtasksDone,
        COUNT(*) AS subtasksTotal
      FROM tasks
      WHERE parentTaskId IS NOT NULL
      GROUP BY parentTaskId
    ) AS subtask_counts ON subtask_counts.parentTaskId = tasks.id
    WHERE tasks.parentTaskId IS NULL
    ORDER BY
      CASE tasks.status WHEN 'active' THEN 0 ELSE 1 END,
      CASE tasks.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
      tasks.dueAt IS NULL,
      tasks.dueAt ASC,
      tasks.sortOrder ASC
  `);
}

export async function loadSubtasksByParent(): Promise<Record<string, Task[]>> {
  const db = await getDatabase();
  const subtasks = await db.getAllAsync<Task>(`
    SELECT *
    FROM tasks
    WHERE parentTaskId IS NOT NULL
    ORDER BY status ASC, sortOrder ASC, createdAt ASC
  `);

  return subtasks.reduce<Record<string, Task[]>>((accumulator, task) => {
    if (!task.parentTaskId) {
      return accumulator;
    }

    accumulator[task.parentTaskId] ??= [];
    accumulator[task.parentTaskId].push(task);
    return accumulator;
  }, {});
}

export async function loadDashboardCounts(): Promise<DashboardCounts> {
  const db = await getDatabase();
  const [inbox, today, upcoming, completed] = await Promise.all([
    getCount(db, "projectId = 'inbox' AND status = 'active' AND parentTaskId IS NULL"),
    getCount(db, "date(dueAt) = date('now', 'localtime') AND parentTaskId IS NULL"),
    getCount(
      db,
      "dueAt IS NOT NULL AND date(dueAt) > date('now', 'localtime') AND status = 'active' AND parentTaskId IS NULL",
    ),
    getCount(db, "status = 'completed' AND parentTaskId IS NULL"),
  ]);

  return { inbox, today, upcoming, completed };
}

export async function createTask(input: TaskInput) {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const id = createId();
  const sortOrder = Date.now();

  await db.runAsync(
    `INSERT INTO tasks (
      id, title, notes, projectId, dueAt, reminderAt, priority, status, recurrenceRule,
      parentTaskId, sortOrder, createdAt, updatedAt, completedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, NULL)`,
    id,
    input.title.trim(),
    input.notes?.trim() || null,
    input.projectId,
    input.dueAt ?? null,
    input.reminderAt ?? null,
    input.priority,
    input.recurrenceRule ?? null,
    input.parentTaskId ?? null,
    sortOrder,
    now,
    now,
  );

  return id;
}

export async function updateTask(input: TaskUpdateInput) {
  const db = await getDatabase();
  const existing = await db.getFirstAsync<{ id: string }>('SELECT id FROM tasks WHERE id = ?', input.id);

  if (!existing) {
    throw new Error('Task no longer exists.');
  }

  await db.runAsync(
    `UPDATE tasks
     SET title = COALESCE(?, title),
         notes = ?,
         projectId = COALESCE(?, projectId),
         dueAt = ?,
         reminderAt = ?,
         priority = COALESCE(?, priority),
         recurrenceRule = ?,
         updatedAt = ?
     WHERE id = ?`,
    input.title?.trim() || null,
    input.notes?.trim() || null,
    input.projectId ?? null,
    input.dueAt ?? null,
    input.reminderAt ?? null,
    input.priority ?? null,
    input.recurrenceRule ?? null,
    new Date().toISOString(),
    input.id,
  );
}

export async function toggleTaskStatus(id: string) {
  const db = await getDatabase();
  const task = await db.getFirstAsync<Task>('SELECT * FROM tasks WHERE id = ?', id);

  if (!task) {
    throw new Error('Task no longer exists.');
  }

  const nextStatus = task.status === 'completed' ? 'active' : 'completed';
  const completedAt = nextStatus === 'completed' ? new Date().toISOString() : null;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE tasks SET status = ?, completedAt = ?, updatedAt = ? WHERE id = ?',
      nextStatus,
      completedAt,
      new Date().toISOString(),
      id,
    );

    if (nextStatus === 'completed' && task.recurrenceRule && !task.parentTaskId) {
      await createNextRecurringTask(db, task);
    }
  });
}

export async function deleteTask(id: string) {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM tasks WHERE id = ? OR parentTaskId = ?', id, id);
}

export async function createSubtask(input: SubtaskInput) {
  const db = await getDatabase();
  const parent = await db.getFirstAsync<Task>('SELECT * FROM tasks WHERE id = ?', input.parentTaskId);

  if (!parent) {
    throw new Error('Parent task no longer exists.');
  }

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

async function getCount(db: SQLite.SQLiteDatabase, whereClause: string) {
  const row = await db.getFirstAsync<CountRow>(`SELECT COUNT(*) AS count FROM tasks WHERE ${whereClause}`);
  return row?.count ?? 0;
}

async function seedDatabase(db: SQLite.SQLiteDatabase) {
  await db.withTransactionAsync(async () => {
    for (const project of seedProjects) {
      await db.runAsync(
        `INSERT INTO projects (id, name, color, sortOrder, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?)`,
        project.id,
        project.name,
        project.color,
        project.sortOrder,
        project.createdAt,
        project.updatedAt,
      );
    }

    for (const task of seedTasks) {
      await db.runAsync(
        `INSERT INTO tasks (
          id, title, notes, projectId, dueAt, reminderAt, priority, status, recurrenceRule,
          parentTaskId, sortOrder, createdAt, updatedAt, completedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        task.id,
        task.title,
        task.notes,
        task.projectId,
        task.dueAt,
        task.reminderAt,
        task.priority,
        task.status,
        task.recurrenceRule,
        task.parentTaskId,
        task.sortOrder,
        task.createdAt,
        task.updatedAt,
        task.completedAt,
      );
    }

    await db.runAsync('INSERT INTO app_meta (key, value) VALUES (?, ?)', 'seedVersion', '1');
  });
}

async function rollOverIncompleteTasks(db: SQLite.SQLiteDatabase) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayDate = formatDate(startOfToday);
  const previousRun = await db.getFirstAsync<MetaRow>(
    'SELECT value FROM app_meta WHERE key = ?',
    'lastRolloverDate',
  );

  if (previousRun?.value === todayDate) {
    return;
  }

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE tasks
       SET dueAt = ? || substr(dueAt, 11),
           updatedAt = ?
       WHERE status = 'active'
         AND dueAt IS NOT NULL
         AND date(dueAt) < date('now', 'localtime')`,
      todayDate,
      now.toISOString(),
    );
    await db.runAsync(
      `INSERT INTO app_meta (key, value) VALUES ('lastRolloverDate', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      todayDate,
    );
  });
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

async function createNextRecurringTask(db: SQLite.SQLiteDatabase, task: Task) {
  const nextDueAt = getNextRecurrenceDate(task.dueAt, task.recurrenceRule);

  if (!nextDueAt) {
    return;
  }

  const now = new Date().toISOString();
  const nextReminderAt = shiftReminder(task.dueAt, task.reminderAt, nextDueAt);

  await db.runAsync(
    `INSERT INTO tasks (
      id, title, notes, projectId, dueAt, reminderAt, priority, status, recurrenceRule,
      parentTaskId, sortOrder, createdAt, updatedAt, completedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, NULL, ?, ?, ?, NULL)`,
    createId(),
    task.title,
    task.notes,
    task.projectId,
    nextDueAt,
    nextReminderAt,
    task.priority,
    task.recurrenceRule,
    Date.now(),
    now,
    now,
  );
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
