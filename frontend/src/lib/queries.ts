"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";

import { api, post } from "./api/client";
import type {
  Insights,
  Datasource,
  Message,
  SchemaSnapshot,
  Session,
  SessionSearchHit,
  Stats,
  StudyTask,
  StudyTaskCreate,
  StudyTaskView,
  TeamMember,
  User,
} from "./api/types";

export const keys = {
  me: ["me"] as const,
  datasources: ["datasources"] as const,
  schema: (id: string) => ["datasources", id, "schema"] as const,
  sessions: ["sessions"] as const,
  messages: (id: string) => ["sessions", id, "messages"] as const,
  stats: ["stats"] as const,
  team: ["team"] as const,
  study: ["study"] as const,
  studySession: (id: string) => ["study", "session", id] as const,
};

export const useMe = () =>
  useQuery({
    queryKey: keys.me,
    queryFn: () => api<User>("/auth/me"),
    staleTime: Infinity,
  });

/** Поиск по названиям и тексту переписки; пока идёт новый запрос, видны прошлые результаты. */
export const useSessionSearch = (query: string) =>
  useQuery({
    queryKey: [...keys.sessions, "search", query] as const,
    queryFn: () =>
      api<SessionSearchHit[]>(
        `/sessions/search?q=${encodeURIComponent(query)}`,
      ),
    enabled: query.length >= 2,
    placeholderData: (previous) => previous,
  });

/** Состав команды: виден каждому сотруднику. */
export const useTeam = () =>
  useQuery({
    queryKey: keys.team,
    queryFn: () => api<User[]>("/users/team"),
  });

/** Активность сотрудников; API отвечает только администратору БД. */
export const useTeamActivity = (enabled: boolean) =>
  useQuery({
    queryKey: [...keys.team, "activity"],
    queryFn: () => api<TeamMember[]>("/users"),
    enabled,
    retry: false,
  });

export type MemberInput = {
  email: string;
  full_name: string;
  position: string | null;
  role: User["role"];
  password: string;
};

function useTeamMutation<T>(fn: (input: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => client.invalidateQueries({ queryKey: keys.team }),
  });
}

export const useCreateMember = () =>
  useTeamMutation((body: MemberInput) => post<User>("/users", body));

export const useUpdateMember = () =>
  useTeamMutation(
    ({
      id,
      ...body
    }: Partial<Omit<MemberInput, "email" | "password">> & { id: string }) =>
      api<User>(`/users/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
  );

export const useDeleteMember = () =>
  useTeamMutation((id: string) =>
    api<void>(`/users/${id}`, { method: "DELETE" }),
  );

export const useDatasources = () =>
  useQuery({
    queryKey: keys.datasources,
    queryFn: () => api<Datasource[]>("/datasources"),
    // пока идёт индексация — опрос статуса
    refetchInterval: (q) =>
      q.state.data?.some((d) => d.status === "indexing") ? 2000 : false,
  });

/** Сводка продаж источника; supported=false, если схема не похожа на продажи. */
export const useInsights = (id: string, days: number, enabled = true) =>
  useQuery({
    queryKey: ["datasources", id, "insights", days],
    queryFn: () => api<Insights>(`/datasources/${id}/insights?days=${days}`),
    enabled,
    retry: false,
  });

export const useSchema = (id: string, enabled = true) =>
  useQuery({
    queryKey: keys.schema(id),
    queryFn: () => api<SchemaSnapshot>(`/datasources/${id}/schema`),
    enabled,
    retry: false,
  });

export const useSessions = () =>
  useQuery({
    queryKey: keys.sessions,
    queryFn: () => api<Session[]>("/sessions"),
  });

export const useMessages = (sessionId: string) =>
  useQuery({
    queryKey: keys.messages(sessionId),
    queryFn: () => api<Message[]>(`/sessions/${sessionId}/messages`),
    staleTime: Infinity, // обновляется вручную после каждого хода
  });

const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** scope "team" — работа агента по всей команде, доступна администратору БД. */
export const useStats = (
  days = 14,
  scope: "own" | "team" = "own",
  enabled = true,
) =>
  useQuery({
    queryKey: [...keys.stats, days, scope],
    queryFn: () =>
      api<Stats>(
        `/stats?days=${days}&scope=${scope}&tz=${encodeURIComponent(timezone() || "UTC")}`,
      ),
    enabled,
  });

export function useCreateSession() {
  const client = useQueryClient();
  return useMutation({
    // clarify_enabled — условие пилотного исследования (DIP-50)
    mutationFn: (body: { datasource_id: string; clarify_enabled: boolean }) =>
      post<Session>("/sessions", body),
    onSuccess: (session) => {
      client.setQueryData<Session[]>(keys.sessions, (old) => [
        session,
        ...(old ?? []),
      ]);
      client.setQueryData<Message[]>(keys.messages(session.id), []);
    },
  });
}

/** Закреплённые диалоги — первыми, внутри групп новые выше (как отдаёт API). */
const sortSessions = (list: Session[]) =>
  [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned));

/**
 * Переименование и закрепление диалога. Список меняется сразу, при ошибке
 * возвращается прежний.
 */
export function useUpdateSession() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      title?: string;
      pinned?: boolean;
    }) =>
      api<Session>(`/sessions/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onMutate: async ({ id, ...body }) => {
      await client.cancelQueries({ queryKey: keys.sessions });
      const previous = client.getQueryData<Session[]>(keys.sessions);
      client.setQueryData<Session[]>(keys.sessions, (old) =>
        sortSessions(
          (old ?? []).map((s) => (s.id === id ? { ...s, ...body } : s)),
        ),
      );
      return { previous };
    },
    onError: (_error, _vars, context) =>
      client.setQueryData(keys.sessions, context?.previous),
    onSettled: () => client.invalidateQueries({ queryKey: keys.sessions }),
  });
}

/** Удаление диалога: сообщения уходят вместе с ним. */
export function useDeleteSession() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<void>(`/sessions/${id}`, { method: "DELETE" }),
    onSuccess: (_data, id) => {
      client.setQueryData<Session[]>(keys.sessions, (old) =>
        (old ?? []).filter((s) => s.id !== id),
      );
      client.removeQueries({ queryKey: keys.messages(id) });
    },
  });
}

export function useCreateDatasource() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; connection_url: string }) =>
      post<Datasource>("/datasources", body),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.datasources }),
  });
}

export function useReindex() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => post<Datasource>(`/datasources/${id}/reindex`),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.datasources }),
  });
}

export function useDeleteDatasource() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<void>(`/datasources/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: keys.datasources });
      client.invalidateQueries({ queryKey: keys.sessions });
    },
  });
}

export function useFeedback() {
  return useMutation({
    mutationFn: ({
      messageId,
      score,
      comment,
    }: {
      messageId: string;
      score: 1 | -1;
      comment?: string;
    }) => post<void>(`/messages/${messageId}/feedback`, { score, comment }),
  });
}

/** Задания пилотного исследования; API отвечает только администратору БД. */
export const useStudyTasks = (enabled: boolean) =>
  useQuery({
    queryKey: [...keys.study, "tasks"],
    queryFn: () => api<StudyTask[]>("/study/tasks"),
    enabled,
    retry: false,
  });

function useStudyMutation<T>(fn: (input: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => client.invalidateQueries({ queryKey: keys.study }),
  });
}

export const useCreateStudyTask = () =>
  useStudyMutation((body: StudyTaskCreate) =>
    post<StudyTask>("/study/tasks", body),
  );

export const useMarkStudyTask = () =>
  useStudyMutation(({ id, success }: { id: string; success: boolean | null }) =>
    api<StudyTask>(`/study/tasks/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ success }),
    }),
  );

export const useDeleteStudyTask = () =>
  useStudyMutation((id: string) =>
    api<void>(`/study/tasks/${id}`, { method: "DELETE" }),
  );

/** Задание глазами участника: условия A/B в ответе нет. */
export const useStudySession = (sessionId: string) =>
  useQuery({
    queryKey: keys.studySession(sessionId),
    queryFn: () => api<StudyTaskView>(`/study/sessions/${sessionId}`),
  });

export function useStudyStep(sessionId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (step: "start" | "finish") =>
      post<StudyTaskView>(`/study/sessions/${sessionId}/${step}`),
    onSuccess: (view) => {
      client.setQueryData(keys.studySession(sessionId), view);
      client.invalidateQueries({ queryKey: [...keys.study, "tasks"] });
    },
  });
}

/** После хода: история, заголовок сессии и сводка на «Обзоре». */
export function refreshAfterTurn(client: QueryClient, sessionId: string) {
  client.invalidateQueries({ queryKey: keys.messages(sessionId) });
  // exact: ключ ["sessions"] — префикс и для истории всех диалогов
  client.invalidateQueries({ queryKey: keys.sessions, exact: true });
  client.invalidateQueries({ queryKey: keys.stats });
}
