import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Save,
  Search,
  User,
  AlertTriangle,
  Eye,
} from "lucide-react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from "recharts";
import { api, updateStoredUser } from "./api";
import ModalDialog from "./components/ModalDialog";
import NotificationsView from "./components/NotificationsView";
import {
  EmptyState,
  PriorityBadge,
  SampleBadge,
  StatusBadge,
  UserAvatar,
} from "./components/StatusBadges";
import "./DeveloperDashboard.css";

const STATUSES = ["To Do", "In Progress", "Review", "Completed"];

export default function DeveloperDashboard({
  user,
  developer,
  settings,
  onUserUpdated,
  onLogout,
}) {
  const [activeTab, setActiveTab] = useState("Dashboard");
  const [dashboard, setDashboard] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [taskSearch, setTaskSearch] = useState("");
  const [taskFilter, setTaskFilter] = useState("All");
  const [selectedTask, setSelectedTask] = useState(null);
  const [toast, setToast] = useState(null);

  const [profileForm, setProfileForm] = useState({
    name: developer?.name || user?.name || "",
    position: developer?.position || "",
    department: developer?.department || "",
    contact: developer?.contact || "",
    avatarUrl: developer?.avatarUrl || user?.avatarUrl || "",
    themePreference: user?.themePreference || "light",
    currentPassword: "",
    newPassword: "",
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const notify = useCallback((message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3500);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [dashData, notifData] = await Promise.all([
        api.getDashboard(),
        api.getNotifications(),
      ]);
      setDashboard(dashData);
      setNotifications(notifData.notifications || []);
      setUnreadCount(notifData.unreadCount || 0);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      await Promise.resolve();
      if (!cancelled) {
        await loadData();
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  useEffect(() => {
    const theme = user?.themePreference || settings?.themePreference || "light";
    document.documentElement.setAttribute("data-theme", theme);
  }, [user, settings]);

  const summary = dashboard?.summary || {
    assignedProjectsCount: 0,
    totalTasks: 0,
    completedTasks: 0,
    pendingTasks: 0,
    inProgressTasks: 0,
    reviewTasks: 0,
    todoTasks: 0,
    overdueCount: 0,
    completionRate: 0,
  };

  const projects = useMemo(() => dashboard?.projects || [], [dashboard]);
  const tasks = useMemo(() => dashboard?.tasks || [], [dashboard]);
  const upcomingDeadlines = useMemo(
    () => dashboard?.upcomingDeadlines || [],
    [dashboard]
  );

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const matchesStatus = taskFilter === "All" || t.status === taskFilter;
      const q = taskSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        (t.projectName || "").toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [tasks, taskFilter, taskSearch]);

  const chartData = [
    { name: "To Do", value: summary.todoTasks, color: "#f59e0b" },
    { name: "In Progress", value: summary.inProgressTasks, color: "#3b82f6" },
    { name: "Review", value: summary.reviewTasks, color: "#8b5cf6" },
    { name: "Completed", value: summary.completedTasks, color: "#10b981" },
  ].filter((d) => d.value > 0);

  async function handleStatusChange(taskId, newStatus) {
    try {
      await api.updateTask(taskId, { status: newStatus });
      notify(`Task status updated to "${newStatus}".`, "success");
      await loadData();
      if (selectedTask?.id === taskId) {
        setSelectedTask((prev) => (prev ? { ...prev, status: newStatus } : null));
      }
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleProfileSave(e) {
    e.preventDefault();
    if (!profileForm.name.trim()) {
      notify("Name cannot be empty.", "error");
      return;
    }

    setSavingProfile(true);
    try {
      const payload = {
        name: profileForm.name.trim(),
        position: profileForm.position.trim(),
        department: profileForm.department.trim(),
        contact: profileForm.contact.trim(),
        avatarUrl: profileForm.avatarUrl.trim(),
        themePreference: profileForm.themePreference,
      };
      if (profileForm.newPassword) {
        payload.currentPassword = profileForm.currentPassword;
        payload.newPassword = profileForm.newPassword;
      }
      const res = await api.updateProfile(payload);
      updateStoredUser(res.user);
      onUserUpdated?.(res.user, res.developer);
      setProfileForm((prev) => ({
        ...prev,
        currentPassword: "",
        newPassword: "",
      }));
      notify("Profile updated successfully!", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSavingProfile(false);
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const displayDate = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const navItems = [
    { name: "Dashboard", icon: <LayoutDashboard size={18} /> },
    { name: "My Projects", icon: <FolderKanban size={18} /> },
    { name: "My Tasks", icon: <ListChecks size={18} /> },
    {
      name: "Notifications",
      icon: <Bell size={18} />,
      badge: unreadCount,
    },
    { name: "Profile", icon: <User size={18} /> },
  ];

  return (
    <div className="ws-layout">
      <aside className="ws-sidebar">
        <div className="ws-brand">
          <span className="ws-brand-mark">
            <CheckCircle2 size={20} strokeWidth={2.5} />
          </span>
          <div>
            <strong>WorkSync</strong>
            <small>{settings?.workspaceName || "Developer Portal"}</small>
          </div>
        </div>

        <span className="ws-nav-label">DEVELOPER PORTAL</span>
        <nav className="ws-nav-menu" aria-label="Developer Navigation">
          {navItems.map((item) => (
            <button
              key={item.name}
              type="button"
              className={`ws-nav-item ${activeTab === item.name ? "active" : ""}`}
              onClick={() => setActiveTab(item.name)}
            >
              {item.icon}
              <span>{item.name}</span>
              {item.badge > 0 && (
                <span className="ws-nav-badge">{item.badge}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="ws-sidebar-footer">
          <div className="ws-sidebar-user">
            <UserAvatar
              name={user?.name}
              avatarUrl={developer?.avatarUrl || user?.avatarUrl}
              size={36}
            />
            <div className="ws-sidebar-user-meta">
              <strong>{user?.name}</strong>
              <small>{developer?.position || "Developer"}</small>
            </div>
          </div>
          <button type="button" className="ws-logout-btn" onClick={onLogout}>
            <LogOut size={15} /> Logout
          </button>
        </div>
      </aside>

      <div className="ws-main">
        <header className="ws-topbar">
          <div className="ws-topbar-search">
            <Search size={16} />
            <input
              type="search"
              value={taskSearch}
              onChange={(e) => {
                setTaskSearch(e.target.value);
                if (activeTab !== "My Tasks" && e.target.value.trim()) {
                  setActiveTab("My Tasks");
                }
              }}
              placeholder="Search your assigned tasks..."
              aria-label="Search assigned tasks"
            />
          </div>

          <div className="ws-topbar-right">
            <span className="ws-date-pill">
              <Calendar size={14} /> {displayDate}
            </span>
            <button
              type="button"
              className="ws-bell-btn"
              onClick={() => setActiveTab("Notifications")}
              aria-label="Notifications"
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className="ws-bell-badge">{unreadCount}</span>
              )}
            </button>
            <button
              type="button"
              className="ws-profile-chip"
              onClick={() => setActiveTab("Profile")}
            >
              <UserAvatar
                name={user?.name}
                avatarUrl={developer?.avatarUrl || user?.avatarUrl}
                size={30}
              />
              <span>{user?.name}</span>
            </button>
          </div>
        </header>

        {toast && (
          <div className={`ws-toast ${toast.type}`} role="status">
            {toast.message}
          </div>
        )}

        <main className="ws-content">
          {loading ? (
            <div className="ws-card ws-loading-box">Loading your workspace...</div>
          ) : (
            <>
              {activeTab === "Dashboard" && (
                <div className="ws-view">
                  {/* Welcome Banner */}
                  <section className="dev-welcome-hero">
                    <div className="dev-welcome-left">
                      <UserAvatar
                        name={user?.name}
                        avatarUrl={developer?.avatarUrl || user?.avatarUrl}
                        size={60}
                      />
                      <div>
                        <h1>Welcome back, {user?.name}!</h1>
                        <p>
                          Keep up the great work ·{" "}
                          {developer?.position || "Developer"} ·{" "}
                          {developer?.department || "Engineering"}
                        </p>
                      </div>
                    </div>
                    <div className="dev-completion-pill">
                      <span>Task Completion</span>
                      <strong>{summary.completionRate}%</strong>
                    </div>
                  </section>

                  {/* Developer KPI Cards */}
                  <section className="ws-kpi-grid report-4">
                    <div className="ws-kpi-card tone-indigo">
                      <div className="ws-kpi-icon">
                        <FolderKanban size={20} />
                      </div>
                      <div className="ws-kpi-body">
                        <span className="ws-kpi-label">My Projects</span>
                        <strong className="ws-kpi-value">
                          {summary.assignedProjectsCount}
                        </strong>
                        <span className="ws-kpi-note">Assigned projects</span>
                      </div>
                    </div>
                    <div className="ws-kpi-card tone-blue">
                      <div className="ws-kpi-icon">
                        <ListChecks size={20} />
                      </div>
                      <div className="ws-kpi-body">
                        <span className="ws-kpi-label">Assigned Tasks</span>
                        <strong className="ws-kpi-value">
                          {summary.totalTasks}
                        </strong>
                        <span className="ws-kpi-note">Total assigned</span>
                      </div>
                    </div>
                    <div className="ws-kpi-card tone-green">
                      <div className="ws-kpi-icon">
                        <CheckCircle2 size={20} />
                      </div>
                      <div className="ws-kpi-body">
                        <span className="ws-kpi-label">Completed</span>
                        <strong className="ws-kpi-value">
                          {summary.completedTasks}
                        </strong>
                        <span className="ws-kpi-note">
                          {summary.completionRate}% done
                        </span>
                      </div>
                    </div>
                    <div className="ws-kpi-card tone-amber">
                      <div className="ws-kpi-icon">
                        <Clock size={20} />
                      </div>
                      <div className="ws-kpi-body">
                        <span className="ws-kpi-label">Pending Tasks</span>
                        <strong className="ws-kpi-value">
                          {summary.pendingTasks}
                        </strong>
                        <span className="ws-kpi-note">
                          {summary.overdueCount} overdue
                        </span>
                      </div>
                    </div>
                  </section>

                  {/* Middle Row: Progress + Chart + Upcoming Deadlines */}
                  <section className="dev-overview-grid">
                    <article className="ws-card">
                      <div className="ws-card-head">
                        <div>
                          <h2>My Task Breakdown</h2>
                          <p>Real-time status of your assigned tasks</p>
                        </div>
                      </div>
                      <div className="ws-progress-section">
                        <div className="ws-progress-labels">
                          <span>Overall Completion</span>
                          <strong>{summary.completionRate}%</strong>
                        </div>
                        <div className="ws-progress-track">
                          <div
                            className="ws-progress-fill"
                            style={{
                              width: `${summary.completionRate}%`,
                              background: "#10b981",
                            }}
                          />
                        </div>
                      </div>

                      {chartData.length === 0 ? (
                        <EmptyState message="No tasks assigned yet." />
                      ) : (
                        <div style={{ width: "100%", height: 220 }}>
                          <ResponsiveContainer width="100%" height={220}>
                            <PieChart>
                              <Pie
                                data={chartData}
                                dataKey="value"
                                nameKey="name"
                                cx="50%"
                                cy="50%"
                                innerRadius={50}
                                outerRadius={78}
                                paddingAngle={3}
                              >
                                {chartData.map((entry) => (
                                  <Cell key={entry.name} fill={entry.color} />
                                ))}
                              </Pie>
                              <Tooltip />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                      )}
                    </article>

                    <article className="ws-card">
                      <div className="ws-card-head">
                        <div>
                          <h2>Upcoming Deadlines</h2>
                          <p>Pending tasks sorted by nearest due date</p>
                        </div>
                      </div>
                      {upcomingDeadlines.length === 0 ? (
                        <EmptyState
                          title="No upcoming deadlines"
                          message="You have no pending tasks with due dates."
                        />
                      ) : (
                        <div className="dev-deadlines-list">
                          {upcomingDeadlines.map((task) => {
                            const isOverdue = task.dueDate < today;
                            return (
                              <div
                                key={task.id}
                                className={`dev-deadline-item ${isOverdue ? "overdue" : ""}`}
                              >
                                <div className="dev-deadline-icon">
                                  {isOverdue ? (
                                    <AlertTriangle size={16} />
                                  ) : (
                                    <Calendar size={16} />
                                  )}
                                </div>
                                <div className="dev-deadline-info">
                                  <strong>{task.title}</strong>
                                  <small>
                                    {task.projectName} · Due {task.dueDate}
                                    {isOverdue ? " (Overdue)" : ""}
                                  </small>
                                </div>
                                <PriorityBadge priority={task.priority} />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </article>
                  </section>

                  {/* Assigned Tasks Quick Update */}
                  <section className="ws-card">
                    <div className="ws-card-head">
                      <div>
                        <h2>My Active Tasks</h2>
                        <p>Update task progress directly</p>
                      </div>
                      <button
                        type="button"
                        className="ws-btn ws-btn-secondary ws-btn-sm"
                        onClick={() => setActiveTab("My Tasks")}
                      >
                        View All Tasks
                      </button>
                    </div>
                    <DeveloperTaskTable
                      tasks={tasks.slice(0, 6)}
                      today={today}
                      onStatusChange={handleStatusChange}
                      onInspect={setSelectedTask}
                    />
                  </section>
                </div>
              )}

              {activeTab === "My Projects" && (
                <div className="ws-view">
                  <div className="ws-page-header">
                    <div>
                      <h1>My Assigned Projects</h1>
                      <p>Projects you are currently collaborating on.</p>
                    </div>
                  </div>
                  {projects.length === 0 ? (
                    <div className="ws-card">
                      <EmptyState
                        title="No assigned projects"
                        message="Projects assigned to you by an Admin will appear here."
                      />
                    </div>
                  ) : (
                    <div className="ws-projects-grid">
                      {projects.map((p) => (
                        <article className="ws-project-card" key={p.id}>
                          <div className={`ws-project-banner banner-${p.status.toLowerCase().replace(/\s+/g, "-")}`}>
                            <span className="ws-project-code">{p.code}</span>
                            <div className="ws-project-banner-badges">
                              <SampleBadge isSample={p.isSample} />
                              <PriorityBadge priority={p.priority} />
                            </div>
                          </div>
                          <div className="ws-project-body">
                            <div className="ws-project-title-row">
                              <h3>{p.name}</h3>
                              <StatusBadge status={p.status} />
                            </div>
                            <p className="ws-project-desc">{p.description}</p>
                            <div className="ws-progress-section">
                              <div className="ws-progress-labels">
                                <span>Project Progress</span>
                                <strong>{p.progress}%</strong>
                              </div>
                              <div className="ws-progress-track">
                                <div
                                  className="ws-progress-fill"
                                  style={{ width: `${p.progress}%` }}
                                />
                              </div>
                            </div>
                            <div className="ws-project-meta-row">
                              <span>
                                <ListChecks size={14} /> {p.completedTaskCount}/
                                {p.taskCount} Tasks
                              </span>
                              <span>
                                <Calendar size={14} /> Due{" "}
                                {p.dueDate || "Not set"}
                              </span>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === "My Tasks" && (
                <div className="ws-view">
                  <div className="ws-page-header">
                    <div>
                      <h1>My Assigned Tasks</h1>
                      <p>Filter tasks, view details, and update your status.</p>
                    </div>
                  </div>
                  <div className="ws-toolbar">
                    <div className="ws-search-box">
                      <Search size={16} />
                      <input
                        type="search"
                        value={taskSearch}
                        onChange={(e) => setTaskSearch(e.target.value)}
                        placeholder="Search your tasks..."
                      />
                    </div>
                    <div className="ws-filter-group">
                      {["All", ...STATUSES].map((st) => (
                        <button
                          key={st}
                          type="button"
                          className={`ws-filter-pill ${taskFilter === st ? "active" : ""}`}
                          onClick={() => setTaskFilter(st)}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="ws-card ws-table-card">
                    <DeveloperTaskTable
                      tasks={filteredTasks}
                      today={today}
                      onStatusChange={handleStatusChange}
                      onInspect={setSelectedTask}
                    />
                  </div>
                </div>
              )}

              {activeTab === "Notifications" && (
                <NotificationsView
                  notifications={notifications}
                  onRefreshNotifications={loadData}
                  onNotify={notify}
                />
              )}

              {activeTab === "Profile" && (
                <div className="ws-view">
                  <div className="ws-page-header">
                    <div>
                      <h1>My Profile</h1>
                      <p>Manage your developer profile, theme, and password.</p>
                    </div>
                  </div>
                  <form
                    onSubmit={handleProfileSave}
                    className="ws-card ws-settings-form"
                    style={{ maxWidth: "680px" }}
                  >
                    <div className="ws-profile-hero">
                      <UserAvatar
                        name={profileForm.name}
                        avatarUrl={profileForm.avatarUrl}
                        size={64}
                      />
                      <div>
                        <h2 style={{ margin: 0 }}>{profileForm.name}</h2>
                        <p style={{ margin: "4px 0 0", color: "#64748b" }}>
                          {user?.email} · Developer Account
                        </p>
                      </div>
                    </div>

                    <div className="ws-form-grid">
                      <label>
                        Full Name
                        <input
                          type="text"
                          value={profileForm.name}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              name: e.target.value,
                            })
                          }
                          required
                        />
                      </label>
                      <label>
                        Position
                        <input
                          type="text"
                          value={profileForm.position}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              position: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label>
                        Department
                        <input
                          type="text"
                          value={profileForm.department}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              department: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label>
                        Contact Number
                        <input
                          type="text"
                          value={profileForm.contact}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              contact: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label>
                        Profile Photo URL
                        <input
                          type="url"
                          value={profileForm.avatarUrl}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              avatarUrl: e.target.value,
                            })
                          }
                          placeholder="https://..."
                        />
                      </label>
                      <label>
                        Theme Preference
                        <select
                          value={profileForm.themePreference}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              themePreference: e.target.value,
                            })
                          }
                        >
                          <option value="light">Light Mode</option>
                          <option value="dark">Dark Mode</option>
                        </select>
                      </label>
                      <label>
                        Current Password (optional)
                        <input
                          type="password"
                          value={profileForm.currentPassword}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              currentPassword: e.target.value,
                            })
                          }
                          placeholder="Only if changing password"
                        />
                      </label>
                      <label>
                        New Password (optional)
                        <input
                          type="password"
                          value={profileForm.newPassword}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              newPassword: e.target.value,
                            })
                          }
                          placeholder="Min 6 characters"
                        />
                      </label>
                    </div>

                    <div className="ws-settings-footer end">
                      <button
                        type="submit"
                        className="ws-btn ws-btn-primary"
                        disabled={savingProfile}
                      >
                        <Save size={15} />
                        {savingProfile ? "Saving..." : "Save Profile"}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Task Detail Modal */}
      <ModalDialog
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        title={selectedTask?.title || "Task Details"}
        subtitle={selectedTask?.projectName || ""}
        maxWidth="560px"
      >
        {selectedTask && (
          <div className="ws-detail-stack">
            <div className="ws-detail-badges">
              <StatusBadge status={selectedTask.status} />
              <PriorityBadge priority={selectedTask.priority} />
              <SampleBadge isSample={selectedTask.isSample} />
            </div>
            <p className="ws-detail-desc">
              {selectedTask.description || "No detailed description provided."}
            </p>
            <div className="ws-detail-meta-grid">
              <div>
                <span>Project</span>
                <strong>{selectedTask.projectName}</strong>
              </div>
              <div>
                <span>Due Date</span>
                <strong>{selectedTask.dueDate || "Not set"}</strong>
              </div>
            </div>
            <label className="ws-detail-status-update">
              <span>Update Task Status</span>
              <select
                value={selectedTask.status}
                onChange={(e) =>
                  handleStatusChange(selectedTask.id, e.target.value)
                }
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}

function DeveloperTaskTable({ tasks, today, onStatusChange, onInspect }) {
  if (tasks.length === 0) {
    return (
      <EmptyState
        title="No assigned tasks"
        message="Tasks assigned to you will show up here."
      />
    );
  }

  return (
    <div className="ws-table-scroll">
      <table className="ws-table">
        <thead>
          <tr>
            <th>Task</th>
            <th>Project</th>
            <th>Priority</th>
            <th>Status</th>
            <th>Deadline</th>
            <th className="ws-align-right">Details</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => {
            const isOverdue =
              task.status !== "Completed" && task.dueDate && task.dueDate < today;
            return (
              <tr key={task.id}>
                <td>
                  <div className="ws-table-title">
                    <strong>{task.title}</strong>
                    {task.description && <small>{task.description}</small>}
                  </div>
                </td>
                <td>
                  <span className="ws-project-pill">{task.projectName}</span>
                </td>
                <td>
                  <PriorityBadge priority={task.priority} />
                </td>
                <td>
                  <select
                    className="ws-inline-select"
                    value={task.status}
                    onChange={(e) => onStatusChange(task.id, e.target.value)}
                    aria-label={`Status for ${task.title}`}
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </td>
                <td className={isOverdue ? "ws-overdue-date" : ""}>
                  {task.dueDate || "Not set"}
                  {isOverdue ? " (Overdue)" : ""}
                </td>
                <td className="ws-align-right">
                  <button
                    type="button"
                    className="ws-icon-btn"
                    title="View task details"
                    onClick={() => onInspect(task)}
                  >
                    <Eye size={15} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
