import { useMemo, useState } from "react";
import {
  Calendar,
  Columns3,
  Edit3,
  Plus,
  Search,
  Table2,
  Trash2,
} from "lucide-react";
import ModalDialog from "./ModalDialog";
import {
  EmptyState,
  PriorityBadge,
  SampleBadge,
  StatusBadge,
  UserAvatar,
} from "./StatusBadges";
import { api } from "../api";

const STATUSES = ["To Do", "In Progress", "Review", "Completed"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];

export default function TasksView({
  tasks,
  projects,
  developers,
  defaultPriority = "Medium",
  globalSearch = "",
  onRefresh,
  onNotify,
}) {
  const [viewMode, setViewMode] = useState("table"); // table | kanban
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [projectFilter, setProjectFilter] = useState("All");
  const [developerFilter, setDeveloperFilter] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    title: "",
    description: "",
    projectId: "",
    developerId: "",
    priority: defaultPriority,
    status: "To Do",
    dueDate: "",
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const effectiveSearch = search || globalSearch;

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (effectiveSearch.trim()) {
        const q = effectiveSearch.trim().toLowerCase();
        const matches =
          t.title.toLowerCase().includes(q) ||
          (t.description || "").toLowerCase().includes(q) ||
          (t.projectName || "").toLowerCase().includes(q) ||
          (t.assigneeName || "").toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (statusFilter !== "All" && t.status !== statusFilter) return false;
      if (priorityFilter !== "All" && t.priority !== priorityFilter) return false;
      if (projectFilter !== "All" && String(t.projectId) !== String(projectFilter))
        return false;
      if (
        developerFilter !== "All" &&
        String(t.developerId) !== String(developerFilter)
      )
        return false;
      if (sourceFilter === "Sample" && !t.isSample) return false;
      if (sourceFilter === "Live" && t.isSample) return false;
      return true;
    });
  }, [
    tasks,
    effectiveSearch,
    statusFilter,
    priorityFilter,
    projectFilter,
    developerFilter,
    sourceFilter,
  ]);

  function openCreateModal() {
    setEditingId(null);
    setForm({
      title: "",
      description: "",
      projectId: projects[0]?.id ? String(projects[0].id) : "",
      developerId: "",
      priority: defaultPriority || "Medium",
      status: "To Do",
      dueDate: "",
    });
    setFormError("");
    setFormOpen(true);
  }

  function openEditModal(task) {
    setEditingId(task.id);
    setForm({
      title: task.title,
      description: task.description || "",
      projectId: task.projectId ? String(task.projectId) : "",
      developerId: task.developerId ? String(task.developerId) : "",
      priority: task.priority || "Medium",
      status: task.status || "To Do",
      dueDate: task.dueDate || "",
    });
    setFormError("");
    setFormOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!form.title.trim()) {
      setFormError("Task title is required.");
      return;
    }

    setSaving(true);
    setFormError("");
    try {
      const payload = {
        ...form,
        projectId: form.projectId ? Number(form.projectId) : null,
        developerId: form.developerId ? Number(form.developerId) : null,
      };
      if (editingId) {
        await api.updateTask(editingId, payload);
        onNotify?.("Task updated successfully.", "success");
      } else {
        await api.createTask(payload);
        onNotify?.("Task created and assigned.", "success");
      }
      setFormOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickStatus(taskId, newStatus) {
    try {
      await api.updateTask(taskId, { status: newStatus });
      onNotify?.(`Task moved to ${newStatus}.`, "success");
      await onRefresh();
    } catch (err) {
      onNotify?.(err.message, "error");
    }
  }

  async function handleDelete(task) {
    if (!window.confirm(`Delete task "${task.title}"?`)) return;
    try {
      await api.deleteTask(task.id);
      onNotify?.("Task deleted.", "success");
      await onRefresh();
    } catch (err) {
      onNotify?.(err.message, "error");
    }
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="ws-view">
      <div className="ws-page-header">
        <div>
          <h1>Tasks</h1>
          <p>Track, assign, and update tasks in Table or Kanban board view.</p>
        </div>

        <div className="ws-header-actions">
          <div className="ws-view-toggle" role="group" aria-label="Task Layout">
            <button
              type="button"
              className={viewMode === "table" ? "active" : ""}
              onClick={() => setViewMode("table")}
            >
              <Table2 size={15} />
              Table
            </button>
            <button
              type="button"
              className={viewMode === "kanban" ? "active" : ""}
              onClick={() => setViewMode("kanban")}
            >
              <Columns3 size={15} />
              Kanban
            </button>
          </div>

          <button
            type="button"
            className="ws-btn ws-btn-primary"
            onClick={openCreateModal}
          >
            <Plus size={16} />
            Add Task
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="ws-toolbar">
        <div className="ws-search-box">
          <Search size={16} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks by title, project, or assignee..."
            aria-label="Search tasks"
          />
        </div>

        <div className="ws-filter-group">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="All">All Status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter by priority"
          >
            <option value="All">All Priority</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            aria-label="Filter by project"
          >
            <option value="All">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={developerFilter}
            onChange={(e) => setDeveloperFilter(e.target.value)}
            aria-label="Filter by developer"
          >
            <option value="All">All Developers</option>
            {developers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            aria-label="Filter by data source"
          >
            <option value="All">All Data</option>
            <option value="Live">Live User Data</option>
            <option value="Sample">Sample Data</option>
          </select>
        </div>
      </div>

      {/* Content */}
      {filteredTasks.length === 0 ? (
        <div className="ws-card">
          <EmptyState
            title="No tasks found"
            message="Adjust your search filters or create a new task."
            action={
              <button
                type="button"
                className="ws-btn ws-btn-primary"
                onClick={openCreateModal}
              >
                <Plus size={15} /> Create Task
              </button>
            }
          />
        </div>
      ) : viewMode === "table" ? (
        <div className="ws-card ws-table-card">
          <div className="ws-table-scroll">
            <table className="ws-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Project</th>
                  <th>Assignee</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Due Date</th>
                  <th>Source</th>
                  <th className="ws-align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.map((task) => {
                  const isOverdue =
                    task.status !== "Completed" &&
                    task.dueDate &&
                    task.dueDate < today;
                  return (
                    <tr key={task.id}>
                      <td>
                        <div className="ws-table-title">
                          <strong>{task.title}</strong>
                          {task.description && <small>{task.description}</small>}
                        </div>
                      </td>
                      <td>
                        <span className="ws-project-pill">
                          {task.projectName}
                        </span>
                      </td>
                      <td>
                        <div className="ws-assignee-cell">
                          <UserAvatar
                            name={task.assigneeName}
                            avatarUrl={task.assigneeAvatar}
                            size={28}
                          />
                          <span>{task.assigneeName}</span>
                        </div>
                      </td>
                      <td>
                        <PriorityBadge priority={task.priority} />
                      </td>
                      <td>
                        <select
                          className="ws-inline-select"
                          value={task.status}
                          onChange={(e) =>
                            handleQuickStatus(task.id, e.target.value)
                          }
                          aria-label={`Change status for ${task.title}`}
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <span className={isOverdue ? "ws-overdue-date" : ""}>
                          {task.dueDate || "Not set"}
                          {isOverdue ? " (Overdue)" : ""}
                        </span>
                      </td>
                      <td>
                        <SampleBadge isSample={task.isSample} />
                      </td>
                      <td className="ws-align-right">
                        <div className="ws-icon-actions end">
                          <button
                            type="button"
                            className="ws-icon-btn"
                            title="Edit task"
                            onClick={() => openEditModal(task)}
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            type="button"
                            className="ws-icon-btn danger"
                            title="Delete task"
                            onClick={() => handleDelete(task)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Kanban Board */
        <div className="ws-kanban-board">
          {STATUSES.map((columnStatus) => {
            const columnTasks = filteredTasks.filter(
              (t) => t.status === columnStatus
            );
            return (
              <section key={columnStatus} className="ws-kanban-col">
                <header className="ws-kanban-col-head">
                  <div className="ws-kanban-col-title">
                    <StatusBadge status={columnStatus} />
                  </div>
                  <span className="ws-count-pill">{columnTasks.length}</span>
                </header>

                <div className="ws-kanban-cards">
                  {columnTasks.length === 0 ? (
                    <div className="ws-kanban-empty">No tasks in {columnStatus}</div>
                  ) : (
                    columnTasks.map((task) => {
                      const isOverdue =
                        task.status !== "Completed" &&
                        task.dueDate &&
                        task.dueDate < today;
                      return (
                        <article key={task.id} className="ws-kanban-card">
                          <div className="ws-kanban-card-top">
                            <PriorityBadge priority={task.priority} />
                            <SampleBadge isSample={task.isSample} />
                          </div>

                          <h4>{task.title}</h4>
                          <p className="ws-kanban-project">{task.projectName}</p>

                          <div className="ws-kanban-meta">
                            <div className="ws-assignee-cell">
                              <UserAvatar
                                name={task.assigneeName}
                                avatarUrl={task.assigneeAvatar}
                                size={24}
                              />
                              <span>{task.assigneeName}</span>
                            </div>
                            <span
                              className={`ws-kanban-date ${isOverdue ? "ws-overdue-date" : ""}`}
                            >
                              <Calendar size={12} />
                              {task.dueDate || "No date"}
                            </span>
                          </div>

                          <div className="ws-kanban-footer">
                            <select
                              className="ws-inline-select"
                              value={task.status}
                              onChange={(e) =>
                                handleQuickStatus(task.id, e.target.value)
                              }
                              aria-label={`Move ${task.title}`}
                            >
                              {STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>

                            <div className="ws-icon-actions">
                              <button
                                type="button"
                                className="ws-icon-btn"
                                title="Edit task"
                                onClick={() => openEditModal(task)}
                              >
                                <Edit3 size={14} />
                              </button>
                              <button
                                type="button"
                                className="ws-icon-btn danger"
                                title="Delete task"
                                onClick={() => handleDelete(task)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Add / Edit Task Modal */}
      <ModalDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? "Edit Task" : "Create New Task"}
        subtitle="Assign a developer, set priority, deadline, and status."
        maxWidth="620px"
      >
        <form onSubmit={handleSave} className="ws-modal-form">
          {formError && <div className="ws-form-error">{formError}</div>}

          <div className="ws-form-grid">
            <label className="ws-span-2">
              Task Title *
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Implement OAuth session validation"
                autoFocus
              />
            </label>

            <label className="ws-span-2">
              Description
              <textarea
                rows="3"
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Add acceptance criteria or technical notes..."
              />
            </label>

            <label>
              Project
              <select
                value={form.projectId}
                onChange={(e) =>
                  setForm({ ...form, projectId: e.target.value })
                }
              >
                <option value="">Unassigned Project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Assign Developer
              <select
                value={form.developerId}
                onChange={(e) =>
                  setForm({ ...form, developerId: e.target.value })
                }
              >
                <option value="">Unassigned</option>
                {developers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.position})
                  </option>
                ))}
              </select>
            </label>

            <label>
              Priority
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Status
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <label className="ws-span-2">
              Deadline
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              />
            </label>
          </div>

          <div className="ws-modal-actions">
            <button
              type="button"
              className="ws-btn ws-btn-secondary"
              onClick={() => setFormOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="ws-btn ws-btn-primary"
              disabled={saving}
            >
              {saving ? "Saving..." : editingId ? "Save Changes" : "Create Task"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
