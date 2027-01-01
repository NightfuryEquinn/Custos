import { t } from "@/lib/i18n";
import {
  colIndex,
  importedId,
  OBJECT_ID,
  parseCsv,
  stripBom,
  type ImportRowError,
  type ImportRowNotice,
} from "@/frontend/auth/lib/csv";
import { slugId } from "@/frontend/lib/categories";
import type { TodoList, TodoTask } from "@/frontend/lib/types";
import { TODO_ICON_OPTIONS } from "@/lib/glyphs";

const TASK_ID = /^[a-z0-9_-]+$/;
const TODO_ICONS = new Set<string>(TODO_ICON_OPTIONS);

export type TodoImportList = {
  listId?: string;
  name: string;
  icon: string;
  tasks: TodoTask[];
};

type ParseTodosCsvResult = {
  lists: TodoImportList[];
  errors: ImportRowError[];
  notices: ImportRowNotice[];
  stats: { newLists: number; newTasks: number };
};

function parseDone(value: string): boolean {
  const v = value.trim().toLowerCase();
  return v === "yes" || v === "true" || v === "1" || v === "done";
}

function normalizeIcon(icon: string): string {
  const trimmed = icon.trim();
  return TODO_ICONS.has(trimmed) ? trimmed : "📋";
}

function listKey(listId: string, listName: string): string {
  if (listId) return `id:${listId.toLowerCase()}`;
  return `name:${listName.trim().toLowerCase()}`;
}

export function parseTodosCsv(
  text: string,
  existingLists: TodoList[] = [],
  address = "",
): ParseTodosCsvResult {
  const errors: ImportRowError[] = [];
  const notices: ImportRowNotice[] = [];
  const existingListIds = new Set(existingLists.map((l) => l.id.toLowerCase()));
  const existingListNames = new Set(existingLists.map((l) => l.name.toLowerCase()));
  const existingTaskIds = new Set(existingLists.flatMap((l) => l.tasks.map((t) => t.id)));
  const seenTaskIds = new Set<string>();
  const grouped = new Map<string, TodoImportList>();
  let newTasks = 0;

  /** The list a row belongs to: the one already here, or the ID its copy gets in this account. */
  const ownListId = (id: string) =>
    !id ? undefined : existingListIds.has(id.toLowerCase()) ? id : importedId(address, id);

  const parsed = parseCsv(stripBom(text));
  if (!parsed.length) {
    return {
      lists: [],
      errors: [{ row: 0, message: t("csv.emptyFile") }],
      notices,
      stats: { newLists: 0, newTasks: 0 },
    };
  }

  const headerMap = Object.fromEntries(parsed[0]!.map((h, i) => [h.trim().toLowerCase(), i]));
  const listIdIdx = colIndex(headerMap, "listid", "list id");
  const listNameIdx = colIndex(headerMap, "listname", "list name");
  const listIconIdx = colIndex(headerMap, "listicon", "list icon");
  const taskIdIdx = colIndex(headerMap, "taskid", "task id");
  const taskTitleIdx = colIndex(headerMap, "tasktitle", "task title", "title");
  const doneIdx = colIndex(headerMap, "done");

  if (listNameIdx === undefined) {
    return {
      lists: [],
      errors: [{ row: 0, message: t("csv.todoColumns") }],
      notices,
      stats: { newLists: 0, newTasks: 0 },
    };
  }

  parsed.slice(1).forEach((cells, i) => {
    const rowNum = i + 2;
    const get = (idx: number | undefined) => (idx === undefined ? "" : (cells[idx] ?? "").trim());

    const csvListId = get(listIdIdx);
    const listName = get(listNameIdx);
    if (!listName) {
      errors.push({ row: rowNum, message: t("csv.listRequired") });
      return;
    }
    if (csvListId && !OBJECT_ID.test(csvListId)) {
      errors.push({ row: rowNum, message: t("csv.listIdInvalid", { csvListId }) });
      return;
    }

    const taskTitle = get(taskTitleIdx);
    const csvTaskId = get(taskIdIdx);
    if (!taskTitle && !csvTaskId) {
      /* Empty list placeholder row */
      const key = listKey(csvListId, listName);
      if (!grouped.has(key)) {
        grouped.set(key, {
          listId: ownListId(csvListId),
          name: listName,
          icon: normalizeIcon(get(listIconIdx)),
          tasks: [],
        });
      }
      return;
    }
    if (!taskTitle) {
      errors.push({ row: rowNum, message: t("csv.taskRequired") });
      return;
    }
    if (csvTaskId && !TASK_ID.test(csvTaskId)) {
      errors.push({ row: rowNum, message: t("csv.taskIdInvalid", { csvTaskId }) });
      return;
    }

    const taskId = csvTaskId || slugId("task", taskTitle);
    if (existingTaskIds.has(taskId)) {
      errors.push({ row: rowNum, message: t("csv.taskDuplicate") });
      return;
    }
    if (seenTaskIds.has(taskId)) {
      errors.push({ row: rowNum, message: t("csv.taskIdDuplicate") });
      return;
    }
    seenTaskIds.add(taskId);

    const key = listKey(csvListId, listName);
    let entry = grouped.get(key);
    if (!entry) {
      entry = {
        listId: ownListId(csvListId),
        name: listName,
        icon: normalizeIcon(get(listIconIdx)),
        tasks: [],
      };
      grouped.set(key, entry);
    }

    entry.tasks.push({ id: taskId, title: taskTitle, done: parseDone(get(doneIdx)) });
    newTasks++;
  });

  const lists = [...grouped.values()];
  let newLists = 0;
  for (const list of lists) {
    const byId = list.listId && existingListIds.has(list.listId.toLowerCase());
    const byName = existingListNames.has(list.name.toLowerCase());
    if (!byId && !byName) newLists++;
    if ((list.listId && !byId) || (!list.listId && !byName)) {
      if (byName) {
        notices.push({
          row: 0,
          message: t("csv.listMerge", { name: list.name }),
        });
      }
    }
  }

  return { lists, errors, notices, stats: { newLists, newTasks } };
}
