import { errorText } from "@/frontend/lib/error-text";
import { useT } from "@/frontend/lib/hooks/useT";
import { useSearchReveal, focusSearchRecord } from "@/frontend/lib/search/reveal";
import { useModalMotion } from "@/frontend/lib/animate";
import { ConfirmDialog, EmptyState, Icon, IconButton } from "@/frontend/components/ui";
import { slugId } from "@/frontend/lib/categories";
import { toast } from "@/frontend/lib/feedback";
import type { TodoList, TodoTask } from "@/frontend/lib/types";
import { TODO_ICON_OPTIONS } from "@/lib/glyphs";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

/*
 * TO-DO List view
 * ───────────────
 * Multiple named lists shown as tabs; the active list's tasks can be
 * added, toggled and removed inline. A single modal handles list
 * creation and renaming.
 */

const ICONS = TODO_ICON_OPTIONS;

type TodoListViewProps = {
  todoLists: TodoList[];
  onSave: (
    data: Partial<TodoList> & { id?: string; name?: string; icon?: string },
  ) => Promise<TodoList>;
  onDelete: (id: string) => Promise<unknown>;
};

/** Imperative handle so the shell's quick-add FAB can trigger New List. */
export type TodoListViewHandle = { openAdd: () => void };

type EditorMode = { type: "add-list" } | { type: "edit-list"; listId: string } | null;

function taskId(title: string, existing: TodoTask[]) {
  const base = slugId("task", title);
  if (!existing.some((t) => t.id === base)) return base;
  return `${base}_${Date.now().toString(36).slice(-4)}`;
}

export const TodoListView = forwardRef<TodoListViewHandle, TodoListViewProps>(function TodoListView(
  { todoLists, onSave, onDelete },
  ref,
) {
  const t = useT();
  const [lists, setLists] = useState(todoLists);
  const [activeId, setActiveId] = useState<string | null>(todoLists[0]?.id ?? null);
  const [editor, setEditor] = useState<EditorMode>(null);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<string>("📋");
  const [taskDraft, setTaskDraft] = useState("");
  const [savingList, setSavingList] = useState(false);
  const [deletingList, setDeletingList] = useState(false);
  /* Which task action is in flight, so only that button shows its busy label. */
  const [taskPending, setTaskPending] = useState<{
    kind: "add" | "remove" | "toggle" | "rename";
    id?: string;
  } | null>(null);
  const [editingTask, setEditingTask] = useState<{ id: string; draft: string } | null>(null);
  /* Set by Escape so the blur that follows the input unmounting does not save. */
  const cancelRename = useRef(false);
  const busy = savingList || deletingList || !!taskPending;
  const [error, setError] = useState("");
  const [editorError, setEditorError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<
    { type: "list"; id: string } | { type: "task"; listId: string; taskId: string } | null
  >(null);
  const taskSaveRef = useRef(false);
  /* Same shape as taskSaveRef — `savingList` state can't stop two clicks landing
     in the same task from both calling submitEditor before either's
     setSavingList(true) commits. */
  const persistListRef = useRef(false);
  const fields = JSON.stringify([name, icon]);
  const [baseline, setBaseline] = useState(fields);
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLFormElement>(null);
  const { dismiss } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    active: !!editor,
    onDismiss: savingList || deletingList ? false : () => setEditor(null),
    dirty: fields !== baseline,
  });

  useEffect(() => {
    setLists(todoLists);
    if (!activeId && todoLists.length) setActiveId(todoLists[0]?.id ?? null);
    if (activeId && !todoLists.some((l) => l.id === activeId)) {
      setActiveId(todoLists[0]?.id ?? null);
    }
  }, [todoLists, activeId]);

  const active = useMemo(() => lists.find((l) => l.id === activeId) ?? null, [lists, activeId]);

  /** Persist a task change. Throws on failure so each caller picks where the error shows. */
  const updateTasks = async (
    listId: string,
    tasks: TodoTask[],
    pending: NonNullable<typeof taskPending>,
  ) => {
    if (taskSaveRef.current) return false;

    taskSaveRef.current = true;
    setTaskPending(pending);
    setError("");
    try {
      const saved = await onSave({ id: listId, tasks });
      setLists((prev) => prev.map((l) => (l.id === saved.id ? saved : l)));
      return true;
    } finally {
      taskSaveRef.current = false;
      setTaskPending(null);
    }
  };

  const openAddList = () => {
    setEditor({ type: "add-list" });
    setName("");
    setIcon("📋");
    setBaseline(JSON.stringify(["", "📋"]));
    setEditorError("");
  };

  useImperativeHandle(ref, () => ({ openAdd: openAddList }));

  useSearchReveal(["todo"], (target) => {
    const list = lists.find((row) => row.id === (target.parentId ?? target.id));
    if (!list) return false;
    setActiveId(list.id);
    if (target.parentId) {
      if (!list.tasks.some((task) => task.id === target.id)) return false;
      focusSearchRecord(`task:${target.id}`);
    } else openEditList(list);
    return true;
  });

  const openEditList = (list: TodoList) => {
    setEditor({ type: "edit-list", listId: list.id });
    setName(list.name);
    setIcon(list.icon);
    setBaseline(JSON.stringify([list.name, list.icon]));
    setEditorError("");
  };

  /** Errors propagate to the ConfirmDialog, which shows them inline. */
  const removeList = async (listId: string) => {
    setDeletingList(true);
    try {
      await onDelete(listId);
      setLists((prev) => prev.filter((l) => l.id !== listId));
      if (activeId === listId) {
        const next = lists.filter((l) => l.id !== listId);
        setActiveId(next[0]?.id ?? null);
      }
      toast(t("todo.listDeleted"));
      setEditor(null);
    } finally {
      setDeletingList(false);
    }
  };

  const submitEditor = async () => {
    if (!name.trim()) {
      setEditorError(t("wallet.nameRequired"));
      return;
    }
    if (!editor || persistListRef.current) return;

    persistListRef.current = true;
    setSavingList(true);
    setEditorError("");
    try {
      const data =
        editor.type === "add-list"
          ? { name: name.trim(), icon }
          : { id: editor.listId, name: name.trim(), icon };
      const saved = await onSave(data);
      setLists((prev) =>
        "id" in data ? prev.map((l) => (l.id === saved.id ? saved : l)) : [...prev, saved],
      );
      if (!("id" in data)) setActiveId(saved.id);
      toast(editor.type === "add-list" ? t("todo.listAdded") : t("todo.listUpdated"));
      setEditor(null);
    } catch (err) {
      setEditorError(errorText(err, t("todo.listFailed")));
    } finally {
      persistListRef.current = false;
      setSavingList(false);
    }
  };

  const addTask = async () => {
    if (!active || !taskDraft.trim()) return;
    const title = taskDraft.trim();
    const task: TodoTask = { id: taskId(title, active.tasks), title, done: false };
    try {
      /* Keep the text on failure; only clear it if it hasn't been edited meanwhile. */
      if (await updateTasks(active.id, [...active.tasks, task], { kind: "add" })) {
        setTaskDraft((draft) => (draft.trim() === title ? "" : draft));
      }
    } catch (err) {
      setError(errorText(err, t("todo.addFailed")));
    }
  };

  const toggleTask = async (listId: string, taskId: string) => {
    const list = lists.find((l) => l.id === listId);
    if (!list) return;
    const tasks = list.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t));
    try {
      await updateTasks(listId, tasks, { kind: "toggle", id: taskId });
    } catch (err) {
      setError(errorText(err, t("todo.updateFailed")));
    }
  };

  /** Save an edited title; an empty or unchanged one just leaves edit mode. */
  const renameTask = async (listId: string, taskId: string, draft: string) => {
    const list = lists.find((l) => l.id === listId);
    const title = draft.trim();
    setEditingTask(null);
    if (cancelRename.current) {
      cancelRename.current = false;
      return;
    }
    if (!list || !title || list.tasks.find((t) => t.id === taskId)?.title === title) return;
    const tasks = list.tasks.map((t) => (t.id === taskId ? { ...t, title } : t));
    try {
      await updateTasks(listId, tasks, { kind: "rename", id: taskId });
    } catch (err) {
      setError(errorText(err, t("todo.updateFailed")));
    }
  };

  /** Errors propagate to the ConfirmDialog, which shows them inline. */
  const removeTask = async (listId: string, taskId: string) => {
    const list = lists.find((l) => l.id === listId);
    if (!list) return;
    const tasks = list.tasks.filter((t) => t.id !== taskId);
    if (!(await updateTasks(listId, tasks, { kind: "remove", id: taskId }))) {
      throw new Error(t("form.stillSaving"));
    }
    toast(t("todo.removed"));
  };

  const deleteTarget = confirmDelete
    ? lists.find(
        (l) => l.id === (confirmDelete.type === "list" ? confirmDelete.id : confirmDelete.listId),
      )
    : undefined;
  const editorTitle =
    editor?.type === "add-list" ? t("todo.newList") : editor ? t("todo.editList") : "";

  return (
    <div className="view">
      {lists.length ? (
        <>
          <div className="todo-list-tabs" data-animate="fade-up" data-tour="tour-todos-tabs">
            {lists.map((list) => {
              const done = list.tasks.filter((t) => t.done).length;
              const selected = list.id === activeId;
              return (
                <button
                  key={list.id}
                  type="button"
                  className={"todo-tab" + (selected ? " active" : "")}
                  onClick={() => setActiveId(list.id)}
                >
                  <span className="todo-tab-icon">{list.icon}</span>
                  <span className="todo-tab-name">{list.name}</span>
                  <span className="todo-tab-count">
                    {done}/{list.tasks.length}
                  </span>
                </button>
              );
            })}
          </div>

          {active ? (
            <section className="panel" data-tour="tour-todos-tasks">
              <div className="panel-head panel-head--todo" data-animate="fade-up">
                <div className="todo-panel-title">
                  <span className="todo-panel-icon">{active.icon}</span>
                  <div>
                    <h2>{active.name}</h2>
                    <p className="panel-sub">
                      {t("todo.progress", {
                        count: active.tasks.filter((t) => t.done).length,
                        count2: active.tasks.length,
                      })}
                    </p>
                  </div>
                </div>
                <div className="todo-panel-actions">
                  <button
                    type="button"
                    onClick={() => openEditList(active)}
                    aria-label={t("todo.editList")}
                  >
                    <Icon name="edit" size={16} />
                  </button>
                  <button
                    type="button"
                    className="danger"
                    disabled={busy}
                    onClick={() => setConfirmDelete({ type: "list", id: active.id })}
                    aria-label={deletingList ? t("state.deleting") : t("todo.deleteList")}
                    title={deletingList ? t("state.deleting") : t("todo.deleteList")}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              </div>

              <div className="todo-task-list">
                {active.tasks.length ? (
                  [...active.tasks]
                    .sort((a, b) => Number(a.done) - Number(b.done))
                    .map((task) => (
                      <div
                        key={task.id}
                        data-search-id={`task:${task.id}`}
                        className={"todo-task" + (task.done ? " done" : "")}
                      >
                        <button
                          type="button"
                          className={"todo-check" + (task.done ? " checked" : "")}
                          disabled={busy}
                          onClick={() => toggleTask(active.id, task.id)}
                          aria-label={task.done ? t("todo.markUndone") : t("todo.markDone")}
                        >
                          {task.done ? <Icon name="check" size={14} /> : null}
                        </button>
                        {editingTask?.id === task.id ? (
                          <input
                            className="text-in"
                            value={editingTask.draft}
                            autoFocus
                            aria-label={t("todo.taskTitle")}
                            onChange={(e) => setEditingTask({ id: task.id, draft: e.target.value })}
                            onBlur={() => void renameTask(active.id, task.id, editingTask.draft)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") e.currentTarget.blur();
                              if (e.key === "Escape") {
                                cancelRename.current = true;
                                e.currentTarget.blur();
                              }
                            }}
                          />
                        ) : (
                          <span className="todo-task-title">{task.title}</span>
                        )}
                        <IconButton
                          icon="edit"
                          label={t("common.editNamed", { title: task.title })}
                          className="ghost-btn sm"
                          disabled={busy}
                          onClick={() => setEditingTask({ id: task.id, draft: task.title })}
                        />
                        <IconButton
                          icon="trash"
                          label={
                            taskPending?.kind === "remove" && taskPending.id === task.id
                              ? t("state.removing")
                              : t("common.deleteNamed", { title: task.title })
                          }
                          busy={taskPending?.kind === "remove" && taskPending.id === task.id}
                          className="ghost-btn sm danger"
                          disabled={busy}
                          onClick={() =>
                            setConfirmDelete({ type: "task", listId: active.id, taskId: task.id })
                          }
                        />
                      </div>
                    ))
                ) : (
                  <EmptyState title={t("todo.noTasks")} sub={t("todo.noTasksHint")} />
                )}
              </div>

              <div className="todo-add-row">
                <input
                  className="text-in"
                  value={taskDraft}
                  onChange={(e) => setTaskDraft(e.target.value)}
                  placeholder={t("todo.addTask")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void addTask();
                  }}
                />
                <IconButton
                  icon="plus"
                  label={taskPending?.kind === "add" ? t("state.adding") : t("action.add")}
                  busy={taskPending?.kind === "add"}
                  className="primary-btn"
                  disabled={busy || !taskDraft.trim()}
                  onClick={() => void addTask()}
                />
              </div>

              {error ? (
                <p className="auth-error auth-error--gap" role="alert">
                  {error}
                </p>
              ) : null}
            </section>
          ) : null}
        </>
      ) : (
        <section className="panel" data-tour="tour-todos-tabs">
          <div data-tour="tour-todos-tasks">
            <EmptyState title={t("todo.noLists")} sub={t("todo.noListsHint")} />
          </div>
        </section>
      )}

      {editor
        ? createPortal(
            <div
              ref={scrimRef}
              className="modal-scrim center"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) dismiss();
              }}
            >
              <form
                ref={panelRef}
                className="modal sm"
                role="dialog"
                aria-modal="true"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitEditor();
                }}
              >
                <div className="modal-head">
                  <h3>{editorTitle}</h3>
                  <button
                    className="icon-btn"
                    type="button"
                    onClick={dismiss}
                    aria-label={t("action.close")}
                    disabled={savingList || deletingList}
                  >
                    <Icon name="close" size={18} />
                  </button>
                </div>
                <div className="modal-body modal-scroll">
                  <div className="dm-sec">
                    <label className="fld-label" htmlFor="todo-list-name">
                      {t("todo.listName")}
                    </label>
                    <input
                      id="todo-list-name"
                      className="text-in wallet-field"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t("todo.listNameHint")}
                    />

                    <label className="fld-label">{t("form.icon")}</label>
                    <div className="cat-glyph-row">
                      {ICONS.map((g) => (
                        <button
                          key={g}
                          type="button"
                          className={"cat-glyph-btn" + (icon === g ? " active" : "")}
                          onClick={() => setIcon(g)}
                        >
                          {g}
                        </button>
                      ))}
                    </div>

                    {editorError ? (
                      <p className="auth-error auth-error--gap" role="alert">
                        {editorError}
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="modal-foot">
                  {editor.type === "edit-list" ? (
                    <IconButton
                      icon="trash"
                      label={deletingList ? t("state.deleting") : t("action.delete")}
                      busy={deletingList}
                      className="ghost-btn danger"
                      disabled={savingList || deletingList}
                      onClick={() => setConfirmDelete({ type: "list", id: editor.listId })}
                    />
                  ) : (
                    <span />
                  )}
                  <div className="mf-right">
                    <IconButton
                      icon="close"
                      label={t("action.cancel")}
                      onClick={dismiss}
                      disabled={savingList || deletingList}
                    />
                    <button
                      className="primary-btn"
                      type="submit"
                      disabled={savingList || deletingList || !name.trim()}
                    >
                      {savingList
                        ? t("state.saving")
                        : editor.type === "add-list"
                          ? t("todo.addList")
                          : t("action.saveChanges")}
                    </button>
                  </div>
                </div>
              </form>
            </div>,
            document.body,
          )
        : null}

      {confirmDelete?.type === "list" ? (
        <ConfirmDialog
          title={t("todo.deleteList")}
          message={
            deleteTarget?.tasks.length
              ? t("todo.deleteConfirm", {
                  name: deleteTarget.name,
                  count: deleteTarget.tasks.length,
                })
              : t("category.deleteConfirm", { name: deleteTarget?.name ?? "" })
          }
          requireText={deleteTarget?.tasks.length ? deleteTarget.name.trim() : undefined}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={async () => {
            await removeList(confirmDelete.id);
            setConfirmDelete(null);
          }}
        />
      ) : null}
      {confirmDelete?.type === "task" ? (
        <ConfirmDialog
          title={t("todo.removeTask")}
          message={t("todo.removeConfirm", {
            title: deleteTarget?.tasks.find((t) => t.id === confirmDelete.taskId)?.title ?? "",
          })}
          confirmLabel={t("action.remove")}
          pendingLabel={t("state.removing")}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={async () => {
            await removeTask(confirmDelete.listId, confirmDelete.taskId);
            setConfirmDelete(null);
          }}
        />
      ) : null}
    </div>
  );
});
