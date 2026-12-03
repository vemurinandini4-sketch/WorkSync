import { useMemo, useState } from "react";
import {
  Briefcase,
  Building2,
  Edit3,
  Eye,
  Mail,
  Phone,
  Search,
  Trash2,
  UserPlus,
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
  email: "",
  position: "Software Developer",
  department: "Engineering",
  contact: "",
  avatarUrl: "",
  status: "Active",
  password: "",
  projectIds: [],
};

export default function DevelopersView({
  developers,
  projects,
  tasks,
  globalSearch = "",
  onRefresh,
  onNotify,
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [profileDev, setProfileDev] = useState(null);

  const effectiveSearch = search || globalSearch;

  const filteredDevelopers = useMemo(() => {
    return developers.filter((d) => {
      if (effectiveSearch.trim()) {
        const q = effectiveSearch.trim().toLowerCase();
        const matches =
          d.name.toLowerCase().includes(q) ||
          d.email.toLowerCase().includes(q) ||
          (d.position || "").toLowerCase().includes(q) ||
          (d.department || "").toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (statusFilter !== "All" && d.status !== statusFilter) return false;
      if (sourceFilter === "Sample" && !d.isSample) return false;
      if (sourceFilter === "Live" && d.isSample) return false;
      return true;
    });
  }, [developers, effectiveSearch, statusFilter, sourceFilter]);

  function openCreateModal() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setFormOpen(true);
  }

  function openEditModal(dev) {
    setEditingId(dev.id);
    setForm({
      name: dev.name,
      email: dev.email,
      position: dev.position || "Software Developer",
      department: dev.department || "Engineering",
      contact: dev.contact || "",
      avatarUrl: dev.avatarUrl || "",
      status: dev.status || "Active",
      password: "",
      projectIds: dev.assignedProjectIds || [],
    });
    setFormError("");
    setFormOpen(true);
  }

  function toggleProject(projectId) {
    setForm((prev) => {
      const exists = prev.projectIds.includes(projectId);
      return {
        ...prev,
        projectIds: exists
          ? prev.projectIds.filter((id) => id !== projectId)
          : [...prev.projectIds, projectId],
      };
    });
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim()) {
      setFormError("Developer name and email are required.");
      return;
    }

    setSaving(true);
    setFormError("");
    try {
      if (editingId) {
        await api.updateDeveloper(editingId, form);
        onNotify?.("Developer details updated.", "success");
      } else {
        await api.createDeveloper(form);
        onNotify?.("Developer added to workspace.", "success");
      }
      setFormOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(dev) {
    if (!window.confirm(`Remove developer "${dev.name}"?`)) return;
    try {
      await api.deleteDeveloper(dev.id);
      onNotify?.("Developer removed.", "success");
      if (profileDev?.id === dev.id) setProfileDev(null);
      await onRefresh();
    } catch (err) {
      onNotify?.(err.message, "error");
    }
  }

  const profileTasks = useMemo(() => {
    if (!profileDev) return [];
    return tasks.filter((t) => t.developerId === profileDev.id);
  }, [profileDev, tasks]);

  return (
    <div className="ws-view">
      <div className="ws-page-header">
        <div>
          <h1>Developers</h1>
          <p>
            Manage your development team, project assignments, workload, and
            registered portal accounts.
          </p>
        </div>
        <button
          type="button"
          className="ws-btn ws-btn-primary"
          onClick={openCreateModal}
        >
          <UserPlus size={16} />
          Add Developer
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
            placeholder="Search developers by name, email, position, or department..."
            aria-label="Search developers"
          />
        </div>

        <div className="ws-filter-group">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="All">All Status</option>
            <option value="Active">Active</option>
            <option value="On Leave">On Leave</option>
            <option value="Inactive">Inactive</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            aria-label="Filter by source"
          >
            <option value="All">All Data</option>
            <option value="Live">Registered / Live</option>
            <option value="Sample">Sample Data</option>
          </select>
        </div>
      </div>

      {/* Developers Table */}
      {filteredDevelopers.length === 0 ? (
        <div className="ws-card">
          <EmptyState
            title="No developers found"
            message="Add a team member or wait for developers to register via the Developer Portal."
            action={
              <button
                type="button"
                className="ws-btn ws-btn-primary"
                onClick={openCreateModal}
              >
                <UserPlus size={15} /> Add Developer
              </button>
            }
          />
        </div>
      ) : (
        <div className="ws-card ws-table-card">
          <div className="ws-table-scroll">
            <table className="ws-table">
              <thead>
                <tr>
                  <th>Developer</th>
                  <th>Position &amp; Department</th>
                  <th>Workload</th>
                  <th>Completion</th>
                  <th>Status</th>
                  <th>Source</th>
                  <th className="ws-align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredDevelopers.map((dev) => (
                  <tr key={dev.id}>
                    <td>
                      <div className="ws-dev-identity">
                        <UserAvatar
                          name={dev.name}
                          avatarUrl={dev.avatarUrl}
                          size={38}
                        />
                        <div>
                          <strong>{dev.name}</strong>
                          <small>{dev.email}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="ws-table-title">
                        <span className="ws-role-pill">{dev.position}</span>
                        <small>{dev.department}</small>
                      </div>
                    </td>
                    <td>
                      <div className="ws-workload-cell">
                        <strong>
                          {dev.completedTasks}/{dev.totalTasks} tasks
                        </strong>
                        <small>
                          {dev.assignedProjects?.length || 0} project(s)
                        </small>
                      </div>
                    </td>
                    <td>
                      <div className="ws-table-progress">
                        <div className="ws-progress-track">
                          <div
                            className="ws-progress-fill"
                            style={{
                              width: `${dev.completionRate}%`,
                              background: "#10b981",
                            }}
                          />
                        </div>
                        <span>{dev.completionRate}%</span>
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={dev.status} />
                    </td>
                    <td>
                      <SampleBadge isSample={dev.isSample} />
                    </td>
                    <td className="ws-align-right">
                      <div className="ws-icon-actions end">
                        <button
                          type="button"
                          className="ws-icon-btn"
                          title="View profile"
                          onClick={() => setProfileDev(dev)}
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          type="button"
                          className="ws-icon-btn"
                          title="Edit developer"
                          onClick={() => openEditModal(dev)}
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          className="ws-icon-btn danger"
                          title="Remove developer"
                          onClick={() => handleDelete(dev)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Developer Modal */}
      <ModalDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? "Edit Developer" : "Add Developer"}
        subtitle="Manage developer profile details, account status, and project assignments."
        maxWidth="680px"
      >
        <form onSubmit={handleSave} className="ws-modal-form">
          {formError && <div className="ws-form-error">{formError}</div>}

          <div className="ws-form-grid">
            <label>
              Full Name *
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Sarah Johnson"
                autoFocus
              />
            </label>

            <label>
              Email Address *
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="sarah@worksync.com"
              />
            </label>

            <label>
              Position / Role
              <input
                type="text"
                value={form.position}
                onChange={(e) => setForm({ ...form, position: e.target.value })}
                placeholder="e.g. Frontend Developer"
              />
            </label>

            <label>
              Department
              <input
                type="text"
                value={form.department}
                onChange={(e) =>
                  setForm({ ...form, department: e.target.value })
                }
                placeholder="e.g. Product Engineering"
              />
            </label>

            <label>
              Contact Info
              <input
                type="text"
                value={form.contact}
                onChange={(e) => setForm({ ...form, contact: e.target.value })}
                placeholder="+1 (555) 000-0000"
              />
            </label>

            <label>
              Account Status
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
                <option value="Inactive">Inactive</option>
              </select>
            </label>

            <label className={editingId ? "ws-span-2" : ""}>
              Profile Photo URL (optional)
              <input
                type="url"
                value={form.avatarUrl}
                onChange={(e) =>
                  setForm({ ...form, avatarUrl: e.target.value })
                }
                placeholder="https://..."
              />
            </label>

            {!editingId && (
              <label>
                Initial Password (default: dev123)
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                  placeholder="Min 6 chars or leave blank for dev123"
                />
              </label>
            )}

            <div className="ws-span-2">
              <span className="ws-field-label">Assign to Projects</span>
              <div className="ws-dev-checklist">
                {projects.map((p) => {
                  const checked = form.projectIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className={`ws-dev-chip ${checked ? "selected" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleProject(p.id)}
                      />
                      <span>
                        {p.code} · {p.name}
                      </span>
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
                  : "Add Developer"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Developer Profile Modal */}
      <ModalDialog
        open={Boolean(profileDev)}
        onClose={() => setProfileDev(null)}
        title={profileDev?.name || "Developer Profile"}
        subtitle={`${profileDev?.position || ""} · ${profileDev?.department || ""}`}
        maxWidth="700px"
      >
        {profileDev && (
          <div className="ws-detail-stack">
            <div className="ws-profile-hero">
              <UserAvatar
                name={profileDev.name}
                avatarUrl={profileDev.avatarUrl}
                size={64}
              />
              <div className="ws-profile-hero-info">
                <div className="ws-detail-badges">
                  <StatusBadge status={profileDev.status} />
                  <SampleBadge isSample={profileDev.isSample} />
                </div>
                <div className="ws-profile-contact-row">
                  <span>
                    <Mail size={14} /> {profileDev.email}
                  </span>
                  {profileDev.contact && (
                    <span>
                      <Phone size={14} /> {profileDev.contact}
                    </span>
                  )}
                  <span>
                    <Briefcase size={14} /> {profileDev.position}
                  </span>
                  <span>
                    <Building2 size={14} /> {profileDev.department}
                  </span>
                </div>
              </div>
            </div>

            <div className="ws-detail-meta-grid">
              <div>
                <span>Assigned Projects</span>
                <strong>{profileDev.assignedProjects?.length || 0}</strong>
              </div>
              <div>
                <span>Total Tasks</span>
                <strong>{profileDev.totalTasks}</strong>
              </div>
              <div>
                <span>Completed Tasks</span>
                <strong>{profileDev.completedTasks}</strong>
              </div>
              <div>
                <span>Completion Rate</span>
                <strong>{profileDev.completionRate}%</strong>
              </div>
            </div>

            <div>
              <h3 className="ws-subhead">Assigned Projects</h3>
              {(profileDev.assignedProjects || []).length === 0 ? (
                <p className="ws-muted-small">Not assigned to any projects yet.</p>
              ) : (
                <div className="ws-dev-pill-row">
                  {profileDev.assignedProjects.map((p) => (
                    <div key={p.id} className="ws-dev-pill">
                      <div>
                        <strong>
                          {p.code} · {p.name}
                        </strong>
                        <small>
                          {p.status} · {p.progress}% complete
                        </small>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="ws-subhead">
                Assigned Tasks ({profileTasks.length})
              </h3>
              {profileTasks.length === 0 ? (
                <p className="ws-muted-small">No tasks assigned to this developer.</p>
              ) : (
                <div className="ws-detail-task-list">
                  {profileTasks.map((t) => (
                    <div key={t.id} className="ws-detail-task-item">
                      <div>
                        <strong>{t.title}</strong>
                        <small>
                          {t.projectName} · Due {t.dueDate || "Not set"}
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
