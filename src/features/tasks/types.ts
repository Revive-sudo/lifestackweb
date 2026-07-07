export type Priority = 'low' | 'medium' | 'high';

export type TaskStatus = 'active' | 'completed';

export type Task = {
  id: string;
  title: string;
  notes: string | null;
  projectId: string;
  dueAt: string | null;
  reminderAt: string | null;
  priority: Priority;
  status: TaskStatus;
  recurrenceRule: string | null;
  parentTaskId: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

export type Project = {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type TaskWithProject = Task & {
  projectName: string;
  projectColor: string;
  subtasksDone: number;
  subtasksTotal: number;
};

export type DashboardCounts = {
  inbox: number;
  today: number;
  upcoming: number;
  completed: number;
};

export type TaskStoreSnapshot = {
  tasks: TaskWithProject[];
  subtasksByTaskId: Record<string, Task[]>;
  projects: Project[];
  counts: DashboardCounts;
};

export type TaskInput = {
  title: string;
  notes?: string | null;
  projectId: string;
  dueAt?: string | null;
  reminderAt?: string | null;
  priority: Priority;
  recurrenceRule?: string | null;
  parentTaskId?: string | null;
};

export type TaskUpdateInput = Partial<TaskInput> & {
  id: string;
};

export type ProjectInput = {
  name: string;
  color: string;
};

export type SubtaskInput = {
  parentTaskId: string;
  title: string;
};
