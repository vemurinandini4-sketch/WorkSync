import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronDown,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  Loader2,
  LogOut,
  Search,
  Settings,
  Users,
} from "lucide-react";
import { api, clearAuthSession, getAuthToken, getStoredUser } from "./api";
import Auth from "./Auth";
import DeveloperDashboard from "./DeveloperDashboard";
import AdminDashboardView from "./components/AdminDashboardView";
import ProjectsView from "./components/ProjectsView";
import TasksView from "./components/TasksView";
import DevelopersView from "./components/DevelopersView";
import ReportsView from "./components/ReportsView";
import NotificationsView from "./components/NotificationsView";
import SettingsView from "./components/SettingsView";
import { UserAvatar } from "./components/StatusBadges";
import "./App.css";

function App() {
  const [page, setPage] = useState("Dashboard");
  const [currentUser, setCurrentUser] = useState(() => getStoredUser());
  const [currentDeveloper, setCurrentDeveloper] = useState(null);
  const [authChecking, setAuthChecking] = useState(() => Boolean(getAuthToken()));

  const [dashboardData, setDashboardData] = useState(null);
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [developers, setDevelopers] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [settings, setSettings] = useState({
    workspaceName: "WorkSync Workspace",
    description: "",
    defaultTaskPriority: "Medium",
    themePreference: "light",
  });

  const [globalSearch, setGlobalSearch] = useState("");
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3600);
  }, []);

  const loadAdminWorkspace = useCallback(async () => {
    setLoadError("");
    try {
      const [dashRes, projRes, taskRes, devRes, notifRes, settingsRes] =
        await Promise.all([
          api.getDashboard(),
          api.getProjects(),
          api.getTasks(),
          api.getDevelopers(),
          api.getNotifications(),
          api.getSettings(),
        ]);

      setDashboardData(dashRes);
      setProjects(projRes);
      setTasks(taskRes);
      setDevelopers(devRes);
      setNotifications(notifRes.notifications || []);
      setUnreadCount(notifRes.unreadCount || 0);
      setSettings(settingsRes);
    } catch (err) {
      if (err.status === 401) {
        clearAuthSession();
        setCurrentUser(null);
      } else {
        setLoadError(err.message);
      }
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const notifRes = await api.getNotifications();
      setNotifications(notifRes.notifications || []);
      setUnreadCount(notifRes.unreadCount || 0);
    } catch {
      // Ignore background notification refresh errors
    }
  }, []);

  // Verify existing token on startup
  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      return;
    }

    let cancelled = false;
    async function verifySession() {
      try {
        const me = await api.getMe();
        if (cancelled) return;
        setCurrentUser(me.user);
        setCurrentDeveloper(me.developer);
        if (me.settings) setSettings(me.settings);
      } catch {
        if (!cancelled) {
          clearAuthSession();
          setCurrentUser(null);
          setCurrentDeveloper(null);
        }
      } finally {
        if (!cancelled) setAuthChecking(false);
      }
    }
    verifySession();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load workspace data when Admin signs in
  useEffect(() => {
    if (currentUser?.role !== "Admin") return;
    let cancelled = false;
    async function initWorkspace() {
      await Promise.resolve();
      if (!cancelled) {
        setLoadingWorkspace(true);
        await loadAdminWorkspace();
      }
    }
    initWorkspace();
    return () => {
      cancelled = true;
    };
  }, [currentUser, loadAdminWorkspace]);

  // Apply light/dark theme preference to document root
  useEffect(() => {
    const theme =
      currentUser?.themePreference || settings?.themePreference || "light";
    document.documentElement.setAttribute("data-theme", theme);
  }, [currentUser, settings]);

  function handleLogin(authData) {
    setCurrentUser(authData.user);
    setCurrentDeveloper(authData.developer || null);
    if (authData.settings) setSettings(authData.settings);
    setPage("Dashboard");
  }

  function handleLogout() {
    clearAuthSession();
    setCurrentUser(null);
    setCurrentDeveloper(null);
    setDashboardData(null);
    setProfileMenuOpen(false);
    setNotifPopoverOpen(false);
    document.documentElement.setAttribute("data-theme", "light");
  }

  if (authChecking) {
    return (
      <div className="ws-boot-screen">
        <Loader2 size={28} className="spin" />
        <p>Verifying WorkSync session...</p>
      </div>
    );
  }

  if (!currentUser) {
    return <Auth onLogin={handleLogin} />;
  }

  if (currentUser.role === "Developer") {
    return (
      <DeveloperDashboard
        user={currentUser}
        developer={currentDeveloper}
        settings={settings}
        onUserUpdated={(updatedUser, updatedDev) => {
          setCurrentUser(updatedUser);
          if (updatedDev) setCurrentDeveloper(updatedDev);
        }}
        onLogout={handleLogout}
      />
    );
  }

  const navItems = [
    { name: "Dashboard", icon: <LayoutDashboard size={18} /> },
    { name: "Projects", icon: <FolderKanban size={18} /> },
    { name: "Tasks", icon: <ListChecks size={18} /> },
    { name: "Developers", icon: <Users size={18} /> },
    { name: "Reports", icon: <BarChart3 size={18} /> },
    { name: "Notifications", icon: <Bell size={18} />, badge: unreadCount },
    { name: "Settings", icon: <Settings size={18} /> },
  ];

  const todayDisplay = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div className="ws-layout">
      {/* Sidebar */}
      <aside className="ws-sidebar">
        <div className="ws-brand">
          <span className="ws-brand-mark">
            <CheckCircle2 size={20} strokeWidth={2.5} />
          </span>
          <div>
            <strong>WorkSync</strong>
            <small>{settings.workspaceName || "Workspace"}</small>
          </div>
        </div>

        <span className="ws-nav-label">WORKSPACE</span>

        <nav className="ws-nav-menu" aria-label="Admin Navigation">
          {navItems.map((item) => (
            <button
              key={item.name}
              type="button"
              className={`ws-nav-item ${page === item.name ? "active" : ""}`}
              onClick={() => setPage(item.name)}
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
              name={currentUser.name}
              avatarUrl={currentUser.avatarUrl}
              size={36}
            />
            <div className="ws-sidebar-user-meta">
              <strong>{currentUser.name}</strong>
              <small>Administrator</small>
            </div>
          </div>
          <button
            type="button"
            className="ws-logout-btn"
            onClick={handleLogout}
          >
            <LogOut size={15} /> Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="ws-main">
        <header className="ws-topbar">
          <div className="ws-topbar-search">
            <Search size={16} />
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search projects, tasks, developers..."
              aria-label="Global workspace search"
            />
          </div>

          <div className="ws-topbar-right">
            <span className="ws-date-pill hide-sm">
              <Calendar size={14} /> {todayDisplay}
            </span>

            {/* Notification Bell Dropdown */}
            <div className="ws-dropdown-wrap">
              <button
                type="button"
                className="ws-bell-btn"
                aria-label="Toggle notifications menu"
                onClick={() => {
                  setNotifPopoverOpen((p) => !p);
                  setProfileMenuOpen(false);
                }}
              >
                <Bell size={18} />
                {unreadCount > 0 && (
                  <span className="ws-bell-badge">{unreadCount}</span>
                )}
              </button>

              {notifPopoverOpen && (
                <div className="ws-dropdown-panel ws-notif-dropdown">
                  <div className="ws-dropdown-head">
                    <strong>Notifications ({unreadCount} unread)</strong>
                    <button
                      type="button"
                      className="ws-text-link"
                      onClick={() => {
                        setNotifPopoverOpen(false);
                        setPage("Notifications");
                      }}
                    >
                      View all
                    </button>
                  </div>
                  <div className="ws-dropdown-list">
                    {notifications.slice(0, 4).map((n) => (
                      <div
                        key={n.id}
                        className={`ws-dropdown-notif ${n.isRead ? "read" : "unread"}`}
                      >
                        <strong>{n.title}</strong>
                        <p>{n.message}</p>
                      </div>
                    ))}
                    {notifications.length === 0 && (
                      <p className="ws-muted-small" style={{ padding: "12px" }}>
                        No notifications yet.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="ws-dropdown-wrap">
              <button
                type="button"
                className="ws-profile-chip"
                onClick={() => {
                  setProfileMenuOpen((p) => !p);
                  setNotifPopoverOpen(false);
                }}
              >
                <UserAvatar
                  name={currentUser.name}
                  avatarUrl={currentUser.avatarUrl}
                  size={30}
                />
                <span className="hide-sm">{currentUser.name}</span>
                <ChevronDown size={14} />
              </button>

              {profileMenuOpen && (
                <div className="ws-dropdown-panel ws-profile-dropdown">
                  <div className="ws-dropdown-user">
                    <strong>{currentUser.name}</strong>
                    <small>{currentUser.email}</small>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setPage("Settings");
                    }}
                  >
                    <Settings size={14} /> Workspace &amp; Profile Settings
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={handleLogout}
                  >
                    <LogOut size={14} /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {toast && (
          <div className={`ws-toast ${toast.type}`} role="status">
            {toast.message}
          </div>
        )}

        <main className="ws-content">
          {loadError && (
            <div className="ws-error-banner">
              <span>{loadError}</span>
              <button
                type="button"
                className="ws-btn ws-btn-secondary ws-btn-sm"
                onClick={loadAdminWorkspace}
              >
                Retry
              </button>
            </div>
          )}

          {loadingWorkspace && !dashboardData ? (
            <div className="ws-card ws-loading-box">
              <Loader2 size={22} className="spin" />
              <span>Loading WorkSync workspace...</span>
            </div>
          ) : (
            <>
              {page === "Dashboard" && (
                <AdminDashboardView
                  user={currentUser}
                  dashboardData={dashboardData}
                  workspaceName={settings.workspaceName}
                  onNavigate={setPage}
                />
              )}

              {page === "Projects" && (
                <ProjectsView
                  projects={projects}
                  developers={developers}
                  tasks={tasks}
                  globalSearch={globalSearch}
                  onRefresh={loadAdminWorkspace}
                  onNotify={notify}
                />
              )}

              {page === "Tasks" && (
                <TasksView
                  tasks={tasks}
                  projects={projects}
                  developers={developers}
                  defaultPriority={settings.defaultTaskPriority || "Medium"}
                  globalSearch={globalSearch}
                  onRefresh={loadAdminWorkspace}
                  onNotify={notify}
                />
              )}

              {page === "Developers" && (
                <DevelopersView
                  developers={developers}
                  projects={projects}
                  tasks={tasks}
                  globalSearch={globalSearch}
                  onRefresh={loadAdminWorkspace}
                  onNotify={notify}
                />
              )}

              {page === "Reports" && (
                <ReportsView
                  projects={projects}
                  developers={developers}
                  onNotify={notify}
                />
              )}

              {page === "Notifications" && (
                <NotificationsView
                  notifications={notifications}
                  onRefreshNotifications={refreshNotifications}
                  onNotify={notify}
                />
              )}

              {page === "Settings" && (
                <SettingsView
                  user={currentUser}
                  settings={settings}
                  onSettingsUpdated={(updated) => setSettings(updated)}
                  onUserUpdated={(updatedUser) => setCurrentUser(updatedUser)}
                  onRefreshAll={loadAdminWorkspace}
                  onNotify={notify}
                />
              )}
            </>
          )}
        </main>

        <footer className="ws-footer">
          © 2026 WorkSync · {settings.workspaceName || "Team Productivity Workspace"}
        </footer>
      </div>
    </div>
  );
}

export default App;
