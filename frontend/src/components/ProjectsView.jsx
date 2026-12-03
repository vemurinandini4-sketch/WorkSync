import { useMemo, useState } from "react";
import {
  Calendar,
  Edit3,
  Eye,
  FolderPlus,
  ListChecks,
  Search,
  Trash2,
  Users,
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

const EMPTY_FORM = {
  name: "",
  description: "",
  startDate: new Date().toISOString().slice(0, 10),
  dueDate: "",
  status: "Planning",
  priority: "Medium",
  progress: 0,
  developerIds: [],
};

export default function ProjectsView({
  projects,
  developers,
  tasks,
  globalSearch = "",
  onRefresh,
  onNotify,
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");
  const [sortBy, setSortBy] = useState("newest");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [detailProject, setDetailProject] = useState(null);

  const effectiveSearch = search || globalSearch;

  const filteredProjects = useMemo(() => {
    let list = [...projects];
    if (effectiveSearch.trim()) {
      const q = effectiveSearch.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.code || "").toLowerCase().includes(q) ||
          (p.description || "").toLowerCase().includes(q)
      );
    }
    if (statusFilter !== "All") {
      list = list.filter((p) => p.status === statusFilter);
    }
    if (priorityFilter !== "All") {
      list = list.filter((p) => p.priority === priorityFilter);
    }
    if (sourceFilter === "Sample") {
      list = list.filter((p) => p.isSample);
    } else if (sourceFilter === "Live") {
      list = list.filter((p) => !p.isSample);
    }

    if (sortBy === "deadline-asc") {
      list.sort((a, b) =>
        (a.dueDate || "9999-99-99").localeCompare(b.dueDate || "9999-99-99")
      );
    } else if (sortBy === "deadline-desc") {
      list.sort((a, b) => (b.dueDate || "").localeCompare(a.dueDate || ""));
    } else if (sortBy === "progress-desc") {
      list.sort((a, b) => b.progress - a.progress);
    }
    return list;
  }, [projects, effectiveSearch, statusFilter, priorityFilter, sourceFilter, sortBy]);

  function openCreateModal() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setFormOpen(true);
  }

  function openEditModal(project) {
    setEditingId(project.id);
    setForm({
      name: project.name,
      description: project.description || "",
      startDate: project.startDate || "",
      dueDate: project.dueDate || "",
      status: project.status,
      priority: project.priority || "Medium",
      progress: project.progress || 0,
      developerIds: project.developerIds || [],
    });
    setFormError("");
    setFormOpen(true);
  }

  function toggleDeveloper(devId) {
    setForm((prev) => {
      const exists = prev.developerIds.includes(devId);
      return {
        ...prev,
        developerIds: exists
          ? prev.developerIds.filter((id) => id !== devId)
          : [...prev.developerIds, devId],
      };
    });
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError("Project name is required.");
      return;
    }

    setSaving(true);
    setFormError("");
    try {
      if (editingId) {
        await api.updateProject(editingId, form);
        onNotify?.("Project updated successfully.", "success");
      } else {
        await api.createProject(form);
        onNotify?.("New project created.", "success");
      }
      setFormOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(project) {
    if (!window.confirm(`Delete project "${project.name}"?`)) return;
    try {
      await api.deleteProject(project.id);
      onNotify?.("Project deleted.", "success");
      if (detailProject?.id === project.id) setDetailProject(null);
      await onRefresh();
    } catch (err) {
      onNotify?.(err.message, "error");
    }
  }

  const detailTasks = useMemo(() => {
    if (!detailProject) return [];
    return tasks.filter((t) => t.projectId === detailProject.id);
  }, [detailProject, tasks]);

  return (
    <div className="ws-view">
      <div className="ws-page-header">
        <div>
          <h1>Projects</h1>
          <p>Manage your projects, assign developers, and track delivery progress.</p>
        </div>
        <button type="button" className="ws-btn ws-btn-primary" onClick={openCreateModal}>
          <FolderPlus size={16} />
          Add Project
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="ws-toolbar">
        <div className="ws-search-box">
          <Search size={16} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by name, code, or description..."
            aria-label="Search projects"
          />
        </div>

        <div className="ws-filter-group">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="All">All Status</option>
            <option value="Planning">Planning</option>
            <option value="In Progress">In Progress</option>
            <option value="On Hold">On Hold</option>
            <option value="Completed">Completed</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter by priority"
          >
            <option value="All">All Priority</option>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
            <option value="Urgent">Urgent</option>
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

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort projects"
          >
            <option value="newest">Sort: Newest</option>
            <option value="deadline-asc">Deadline: Soonest</option>
            <option value="deadline-desc">Deadline: Latest</option>
            <option value="progress-desc">Progress: Highest</option>
          </select>
        </div>
      </div>

      {/* Project Cards Grid */}
      {filteredProjects.length === 0 ? (
        <div className="ws-card">
          <EmptyState
            title="No matching projects"
            message="Try clearing filters or add a new project to start tracking."
            action={
              <button
                type="button"
                className="ws-btn ws-btn-primary"
                onClick={openCreateModal}
              >
                <FolderPlus size={15} /> Create Project
              </button>
            }
          />
        </div>
      ) : (
        <div className="ws-projects-grid">
          {filteredProjects.map((project) => (
            <article className="ws-project-card" key={project.id}>
              <div className={`ws-project-banner banner-${project.status.toLowerCase().replace(/\s+/g, "-")}`}>
                <span className="ws-project-code">{project.code}</span>
                <div className="ws-project-banner-badges">
                  <SampleBadge isSample={project.isSample} />
                  <PriorityBadge priority={project.priority} />
                </div>
              </div>

              <div className="ws-project-body">
                <div className="ws-project-title-row">
                  <h3>{project.name}</h3>
                  <StatusBadge status={project.status} />
                </div>

                <p className="ws-project-desc">
                  {project.description || "No project description provided."}
                </p>

                <div className="ws-progress-section">
                  <div className="ws-progress-labels">
                    <span>Progress</span>
                    <strong>{project.progress}%</strong>
                  </div>
                  <div className="ws-progress-track">
                    <div
                      className="ws-progress-fill"
                      style={{
                        width: `${project.progress}%`,
                        background:
                          project.progress === 100
                            ? "#10b981"
                            : "linear-gradient(90deg, #3b82f6, #6366f1)",
                      }}
                    />
                  </div>
                </div>

                <div className="ws-project-meta-row">
                  <span title="Tasks count">
                    <ListChecks size={14} /> {project.completedTaskCount}/{project.taskCount} Tasks
                  </span>
                  <span title="Due date">
                    <Calendar size={14} /> {project.dueDate || "No due date"}
                  </span>
                </div>

                <div className="ws-project-footer">
                  <div className="ws-avatar-stack" title="Assigned developers">
                    {(project.assignedDevelopers || []).slice(0, 4).map((dev) => (
                      <UserAvatar
                        key={dev.id}
                        name={dev.name}
                        avatarUrl={dev.avatarUrl}
                        size={28}
                      />
                    ))}
                    {(project.assignedDevelopers || []).length > 4 && (
                      <span className="ws-avatar-more">
                        +{project.assignedDevelopers.length - 4}
                      </span>
                    )}
                    {(project.assignedDevelopers || []).length === 0 && (
                      <span className="ws-muted-small">Unassigned</span>
                    )}
                  </div>

                  <div className="ws-icon-actions">
                    <button
                      type="button"
                      className="ws-icon-btn"
                      title="View details"
                      onClick={() => setDetailProject(project)}
                    >
                      <Eye size={15} />
                    </button>
                    <button
                      type="button"
                      className="ws-icon-btn"
                      title="Edit project"
                      onClick={() => openEditModal(project)}
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      className="ws-icon-btn danger"
                      title="Delete project"
                      onClick={() => handleDelete(project)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Add / Edit Project Modal */}
      <ModalDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? "Edit Project" : "Create New Project"}
        subtitle="Configure timeline, priority, status, and assigned developers."
        maxWidth="680px"
      >
        <form onSubmit={handleSave} className="ws-modal-form">
          {formError && <div className="ws-form-error">{formError}</div>}

          <div className="ws-form-grid">
            <label className="ws-span-2">
              Project Name *
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Customer Portal v2"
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
                placeholder="Summarize project scope and goals..."
              />
            </label>

            <label>
              Start Date
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              />
            </label>

            <label>
              Due Date
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              />
            </label>

            <label>
              Status
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="Planning">Planning</option>
                <option value="In Progress">In Progress</option>
                <option value="On Hold">On Hold</option>
                <option value="Completed">Completed</option>
              </select>
            </label>

            <label>
              Priority
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </label>

            <label className="ws-span-2">
              Progress ({form.progress}%)
              <input
                type="range"
                min="0"
                max="100"
                value={form.progress}
                onChange={(e) =>
                  setForm({ ...form, progress: Number(e.target.value) })
                }
              />
              <small className="ws-help-text">
                Note: When tasks are linked to this project, progress updates automatically from task completion.
              </small>
            </label>

            <div className="ws-span-2">
              <span className="ws-field-label">Assign Developers</span>
              <div className="ws-dev-checklist">
                {developers.map((dev) => {
                  const checked = form.developerIds.includes(dev.id);
                  return (
                    <label
                      key={dev.id}
                      className={`ws-dev-chip ${checked ? "selected" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDeveloper(dev.id)}
                      />
                      <UserAvatar
                        name={dev.name}
                        avatarUrl={dev.avatarUrl}
                        size={24}
                      />
                      <span>{dev.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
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
              {saving
                ? "Saving..."
                : editingId
                  ? "Save Changes"
                  : "Create Project"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Project Details Modal */}
      <ModalDialog
        open={Boolean(detailProject)}
        onClose={() => setDetailProject(null)}
        title={detailProject ? `${detailProject.code} · ${detailProject.name}` : ""}
        subtitle={detailProject?.description || "Project overview & task breakdown"}
        maxWidth="720px"
      >
        {detailProject && (
          <div className="ws-detail-stack">
            <div className="ws-detail-badges">
              <StatusBadge status={detailProject.status} />
              <PriorityBadge priority={detailProject.priority} />
              <SampleBadge isSample={detailProject.isSample} />
            </div>

            <div className="ws-detail-meta-grid">
              <div>
                <span>Start Date</span>
                <strong>{detailProject.startDate || "Not set"}</strong>
              </div>
              <div>
                <span>Due Date</span>
                <strong>{detailProject.dueDate || "Not set"}</strong>
              </div>
              <div>
                <span>Progress</span>
                <strong>{detailProject.progress}%</strong>
              </div>
              <div>
                <span>Tasks Completed</span>
                <strong>
                  {detailProject.completedTaskCount} / {detailProject.taskCount}
                </strong>
              </div>
            </div>

            <div>
              <h3 className="ws-subhead">
                <Users size={15} /> Assigned Team (
                {detailProject.assignedDevelopers?.length || 0})
              </h3>
              <div className="ws-dev-pill-row">
                {(detailProject.assignedDevelopers || []).length === 0 ? (
                  <span className="ws-muted-small">No developers assigned yet.</span>
                ) : (
                  detailProject.assignedDevelopers.map((dev) => (
                    <div key={dev.id} className="ws-dev-pill">
                      <UserAvatar
                        name={dev.name}
                        avatarUrl={dev.avatarUrl}
                        size={26}
                      />
                      <div>
                        <strong>{dev.name}</strong>
                        <small>{dev.position}</small>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div>
              <h3 className="ws-subhead">
                <ListChecks size={15} /> Project Tasks ({detailTasks.length})
              </h3>
              {detailTasks.length === 0 ? (
                <p className="ws-muted-small">No tasks linked to this project yet.</p>
              ) : (
                <div className="ws-detail-task-list">
                  {detailTasks.map((t) => (
                    <div key={t.id} className="ws-detail-task-item">
                      <div>
                        <strong>{t.title}</strong>
                        <small>
                          {t.assigneeName} · Due {t.dueDate || "Not set"}
                        </small>
                      </div>
                      <div className="ws-detail-task-tags">
                        <PriorityBadge priority={t.priority} />
                        <StatusBadge status={t.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
