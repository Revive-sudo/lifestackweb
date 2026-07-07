import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import {
  createProject,
  createSubtask,
  createTask,
  deleteTask,
  initializeTaskDatabase,
  loadDashboardCounts,
  loadProjects,
  loadSubtasksByParent,
  loadTopLevelTasks,
  toggleTaskStatus,
  updateTask,
} from './task-repository';
import { ProjectInput, SubtaskInput, TaskInput, TaskStoreSnapshot, TaskUpdateInput } from './types';

type TaskStoreState = TaskStoreSnapshot & {
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  addTask: (input: TaskInput) => Promise<void>;
  addProject: (input: ProjectInput) => Promise<void>;
  addSubtask: (input: SubtaskInput) => Promise<void>;
  editTask: (input: TaskUpdateInput) => Promise<void>;
  toggleTask: (id: string) => Promise<void>;
  toggleSubtask: (id: string) => Promise<void>;
  removeTask: (id: string) => Promise<void>;
  removeSubtask: (id: string) => Promise<void>;
};

const emptyCounts = {
  inbox: 0,
  today: 0,
  upcoming: 0,
  completed: 0,
};

const TaskStoreContext = createContext<TaskStoreState | null>(null);

export function TaskStoreProvider({ children }: PropsWithChildren) {
  const [snapshot, setSnapshot] = useState<TaskStoreSnapshot>({
    tasks: [],
    subtasksByTaskId: {},
    projects: [],
    counts: emptyCounts,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);

    try {
      await initializeTaskDatabase();
      const [tasks, subtasksByTaskId, projects, counts] = await Promise.all([
        loadTopLevelTasks(),
        loadSubtasksByParent(),
        loadProjects(),
        loadDashboardCounts(),
      ]);

      setSnapshot({ tasks, subtasksByTaskId, projects, counts });
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Unable to load local tasks.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const runMutation = useCallback(
    async (mutation: () => Promise<unknown>) => {
      setError(null);

      try {
        await initializeTaskDatabase();
        await mutation();
        await refresh();
      } catch (nextError) {
        setError(nextError instanceof Error ? nextError.message : 'Unable to update local tasks.');
      }
    },
    [refresh],
  );

  const addTask = useCallback(
    async (input: TaskInput) => {
      await runMutation(() => createTask(input));
    },
    [runMutation],
  );

  const addProject = useCallback(
    async (input: ProjectInput) => {
      await runMutation(() => createProject(input));
    },
    [runMutation],
  );

  const addSubtask = useCallback(
    async (input: SubtaskInput) => {
      await runMutation(() => createSubtask(input));
    },
    [runMutation],
  );

  const editTask = useCallback(
    async (input: TaskUpdateInput) => {
      await runMutation(() => updateTask(input));
    },
    [runMutation],
  );

  const toggleTask = useCallback(
    async (id: string) => {
      await runMutation(() => toggleTaskStatus(id));
    },
    [runMutation],
  );

  const toggleSubtask = useCallback(
    async (id: string) => {
      await runMutation(() => toggleTaskStatus(id));
    },
    [runMutation],
  );

  const removeTask = useCallback(
    async (id: string) => {
      await runMutation(() => deleteTask(id));
    },
    [runMutation],
  );

  const removeSubtask = useCallback(
    async (id: string) => {
      await runMutation(() => deleteTask(id));
    },
    [runMutation],
  );

  useEffect(() => {
    // The task store hydrates from local device storage after the first client render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({
      ...snapshot,
      isLoading,
      error,
      refresh,
      addTask,
      addProject,
      addSubtask,
      editTask,
      toggleTask,
      toggleSubtask,
      removeTask,
      removeSubtask,
    }),
    [
      addProject,
      addSubtask,
      addTask,
      editTask,
      error,
      isLoading,
      refresh,
      removeSubtask,
      removeTask,
      snapshot,
      toggleSubtask,
      toggleTask,
    ],
  );

  return <TaskStoreContext.Provider value={value}>{children}</TaskStoreContext.Provider>;
}

export function useTaskStore() {
  const context = useContext(TaskStoreContext);

  if (!context) {
    throw new Error('useTaskStore must be used inside TaskStoreProvider');
  }

  return context;
}
