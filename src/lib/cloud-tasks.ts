import { type Priority } from '@/features/tasks/types';
import { supabase } from '@/lib/supabase';

const INBOX_PROJECT_NAME = 'Inbox';
const INBOX_PROJECT_COLOR = '#2F6F5E';

export async function ensureInboxProject(userId: string) {
  const existingProject = await supabase
    .from('projects')
    .select('id')
    .eq('user_id', userId)
    .eq('name', INBOX_PROJECT_NAME)
    .maybeSingle();

  if (existingProject.error) {
    throw existingProject.error;
  }

  if (existingProject.data?.id) {
    return existingProject.data.id as string;
  }

  const createdProject = await supabase
    .from('projects')
    .insert({
      user_id: userId,
      name: INBOX_PROJECT_NAME,
      color: INBOX_PROJECT_COLOR,
      sort_order: 0,
    })
    .select('id')
    .single();

  if (createdProject.error) {
    throw createdProject.error;
  }

  return createdProject.data.id as string;
}

export async function getInboxProject(projectId: string, userId: string) {
  const existingProject = await supabase
    .from('projects')
    .select('id, user_id, name')
    .eq('id', projectId)
    .eq('user_id', userId)
    .maybeSingle();

  if (existingProject.error) {
    throw createSupabaseFlowError('Could not verify Inbox project', existingProject.error);
  }

  if (!existingProject.data?.id) {
    throw new Error('Could not verify Inbox project: no Inbox project was found for this signed-in user.');
  }

  return existingProject.data;
}

type AddInboxTaskInput = {
  dueAt?: string | null;
  notes?: string | null;
  priority?: Priority;
  projectId: string;
  title: string;
  userId: string;
};

export async function addInboxTask({
  dueAt,
  notes,
  priority,
  projectId,
  title,
  userId,
}: AddInboxTaskInput) {
  const createdTask = await supabase
    .from('tasks')
    .insert({
      user_id: userId,
      project_id: projectId,
      title: title.trim(),
      notes: notes?.trim() || null,
      due_at: dueAt ?? null,
      priority: priority ?? 'medium',
      status: 'active',
      sort_order: 0,
    })
    .select('id')
    .single();

  if (createdTask.error) {
    throw createSupabaseFlowError('Could not save task', createdTask.error);
  }

  return createdTask.data.id as string;
}

type SupabaseErrorShape = {
  code?: string;
  details?: string;
  hint?: string;
  message?: string;
};

export function getSupabaseErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  if (error && typeof error === 'object') {
    const supabaseError = error as SupabaseErrorShape;
    return [
      supabaseError.message,
      supabaseError.code ? `Code: ${supabaseError.code}` : null,
      supabaseError.details ? `Details: ${supabaseError.details}` : null,
      supabaseError.hint ? `Hint: ${supabaseError.hint}` : null,
    ]
      .filter(Boolean)
      .join(' ');
  }

  return 'Unknown Supabase error.';
}

function createSupabaseFlowError(prefix: string, error: unknown) {
  console.warn(prefix, error);
  return new Error(`${prefix}: ${getSupabaseErrorMessage(error)}`);
}
