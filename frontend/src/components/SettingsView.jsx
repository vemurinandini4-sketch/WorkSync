import { useState } from "react";
import {
  Bell,
  CheckCircle2,
  Database,
  Lock,
  Palette,
  Save,
  Settings as SettingsIcon,
  Sliders,
  User,
} from "lucide-react";
import { api, updateStoredUser } from "../api";

export default function SettingsView({
  user,
  settings,
  onSettingsUpdated,
  onUserUpdated,
  onRefreshAll,
  onNotify,
}) {
  const [workspaceForm, setWorkspaceForm] = useState({
    workspaceName: settings?.workspaceName || "WorkSync Workspace",
    description: settings?.description || "",
    defaultTaskPriority: settings?.defaultTaskPriority || "Medium",
    taskNotifications: settings?.taskNotifications ?? true,
    projectUpdates: settings?.projectUpdates ?? true,
    deadlineAlerts: settings?.deadlineAlerts ?? true,
    overdueAlerts: settings?.overdueAlerts ?? true,
    weeklyReports: settings?.weeklyReports ?? false,
    themePreference: settings?.themePreference || user?.themePreference || "light",
  });

  const [profileForm, setProfileForm] = useState({
    name: user?.name || "",
    avatarUrl: user?.avatarUrl || "",
    currentPassword: "",
    newPassword: "",
  });

  const [savingSettings, setSavingSettings] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);

  async function handleSaveSettings(e) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const updated = await api.updateSettings(workspaceForm);
      onSettingsUpdated(updated);
      onNotify?.("Workspace settings saved successfully!", "success");
    } catch (err) {
      onNotify?.(err.message, "error");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (!profileForm.name.trim()) {
      onNotify?.("Profile name cannot be empty.", "error");
      return;
    }

    setSavingProfile(true);
    try {
      const payload = {
        name: profileForm.name.trim(),
        avatarUrl: profileForm.avatarUrl.trim(),
        themePreference: workspaceForm.themePreference,
      };
      if (profileForm.newPassword) {
        payload.currentPassword = profileForm.currentPassword;
        payload.newPassword = profileForm.newPassword;
      }
      const res = await api.updateProfile(payload);
      updateStoredUser(res.user);
      onUserUpdated(res.user);
      setProfileForm((prev) => ({
        ...prev,
        currentPassword: "",
        newPassword: "",
      }));
      onNotify?.("Account profile updated successfully!", "success");
    } catch (err) {
      onNotify?.(err.message, "error");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSampleAction(action) {
    const confirmMsg =
      action === "clear"
        ? "Remove all sample demonstration projects, tasks, and sample developers? Your real user data will be kept."
        : "Verify and restore sample demonstration data?";
    if (!window.confirm(confirmMsg)) return;

    setSampleLoading(true);
    try {
      const res = await api.manageSampleData(action);
      onNotify?.(res.message, "success");
      await onRefreshAll();
    } catch (err) {
      onNotify?.(err.message, "error");
    } finally {
      setSampleLoading(false);
    }
  }

  return (
    <div className="ws-view">
      <div className="ws-page-header">
        <div>
          <h1>Settings &amp; Notifications</h1>
          <p>
            Configure workspace preferences, notifications, theme, and account
            security.
          </p>
        </div>
      </div>

      <div className="ws-settings-grid">
        {/* Workspace & Task Defaults + Notifications */}
        <form onSubmit={handleSaveSettings} className="ws-card ws-settings-form">
          <div className="ws-settings-head">
            <div className="ws-settings-icon">
              <SettingsIcon size={20} />
            </div>
            <div>
              <h2>Workspace Settings</h2>
              <p>Identity, task defaults, and theme preference</p>
            </div>
          </div>

          <div className="ws-form-grid">
            <label className="ws-span-2">
              Workspace Name
              <input
                type="text"
                value={workspaceForm.workspaceName}
                onChange={(e) =>
                  setWorkspaceForm({
                    ...workspaceForm,
                    workspaceName: e.target.value,
                  })
                }
                placeholder="WorkSync Team"
                required
              />
            </label>

            <label className="ws-span-2">
              Workspace Description
              <textarea
                rows="3"
                value={workspaceForm.description}
                onChange={(e) =>
                  setWorkspaceForm({
                    ...workspaceForm,
                    description: e.target.value,
                  })
                }
                placeholder="Describe your team workspace..."
              />
            </label>

            <label>
              <span className="ws-label-inline">
                <Sliders size={14} /> Default Task Priority
              </span>
              <select
                value={workspaceForm.defaultTaskPriority}
                onChange={(e) =>
                  setWorkspaceForm({
                    ...workspaceForm,
                    defaultTaskPriority: e.target.value,
                  })
                }
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </label>

            <label>
              <span className="ws-label-inline">
                <Palette size={14} /> Theme Preference
              </span>
              <select
                value={workspaceForm.themePreference}
                onChange={(e) =>
                  setWorkspaceForm({
                    ...workspaceForm,
                    themePreference: e.target.value,
                  })
                }
              >
                <option value="light">Light Mode (SaaS Clean)</option>
                <option value="dark">Dark Mode</option>
              </select>
            </label>
          </div>

          <div className="ws-settings-divider" />

          <div className="ws-settings-head">
            <div className="ws-settings-icon purple">
              <Bell size={20} />
            </div>
            <div>
              <h2>Notification Preferences</h2>
              <p>Control workspace alerts and reminders</p>
            </div>
          </div>

          <div className="ws-toggle-list">
            <ToggleOption
              title="Task Assignments"
              desc="Notify developers when new tasks are assigned."
              checked={workspaceForm.taskNotifications}
              onChange={(checked) =>
                setWorkspaceForm({
                  ...workspaceForm,
                  taskNotifications: checked,
                })
              }
            />
            <ToggleOption
              title="Project Updates"
              desc="Notify team members when projects or assignments change."
              checked={workspaceForm.projectUpdates}
              onChange={(checked) =>
                setWorkspaceForm({
                  ...workspaceForm,
                  projectUpdates: checked,
                })
              }
            />
            <ToggleOption
              title="Upcoming Deadlines"
              desc="Alert when tasks are due within 3 days."
              checked={workspaceForm.deadlineAlerts}
              onChange={(checked) =>
                setWorkspaceForm({
                  ...workspaceForm,
                  deadlineAlerts: checked,
                })
              }
            />
            <ToggleOption
              title="Overdue Tasks"
              desc="Flag tasks that pass their scheduled due date."
              checked={workspaceForm.overdueAlerts}
              onChange={(checked) =>
                setWorkspaceForm({
                  ...workspaceForm,
                  overdueAlerts: checked,
                })
              }
            />
            <ToggleOption
              title="Weekly Summary Reports"
              desc="Save preference for weekly productivity summaries."
              checked={workspaceForm.weeklyReports}
              onChange={(checked) =>
                setWorkspaceForm({
                  ...workspaceForm,
                  weeklyReports: checked,
                })
              }
            />
          </div>

          <div className="ws-settings-footer">
            <span className="ws-saved-note">
              <CheckCircle2 size={15} /> Persisted in SQLite database
            </span>
            <button
              type="submit"
              className="ws-btn ws-btn-primary"
              disabled={savingSettings}
            >
              <Save size={15} />
              {savingSettings ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>

        {/* Right Column: Profile & Account + Sample Data Manager */}
        <div className="ws-settings-side">
          <form onSubmit={handleSaveProfile} className="ws-card ws-settings-form">
            <div className="ws-settings-head">
              <div className="ws-settings-icon green">
                <User size={20} />
              </div>
              <div>
                <h2>Profile &amp; Account Settings</h2>
                <p>Update your display name, avatar, or password</p>
              </div>
            </div>

            <div className="ws-form-grid">
              <label className="ws-span-2">
                Display Name
                <input
                  type="text"
                  value={profileForm.name}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, name: e.target.value })
                  }
                  required
                />
              </label>

              <label className="ws-span-2">
                Email Address (Account ID)
                <input type="email" value={user?.email || ""} disabled />
              </label>

              <label className="ws-span-2">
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
                <span className="ws-label-inline">
                  <Lock size={14} /> Current Password
                </span>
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
                New Password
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
                {savingProfile ? "Updating..." : "Update Account"}
              </button>
            </div>
          </form>

          <section className="ws-card ws-settings-form">
            <div className="ws-settings-head">
              <div className="ws-settings-icon amber">
                <Database size={20} />
              </div>
              <div>
                <h2>Presentation Sample Data</h2>
                <p>
                  Sample records are labeled with a &ldquo;Sample&rdquo; badge
                  to distinguish them from real user data.
                </p>
              </div>
            </div>

            <div className="ws-sample-actions">
              <button
                type="button"
                className="ws-btn ws-btn-secondary"
                disabled={sampleLoading}
                onClick={() => handleSampleAction("restore")}
              >
                Verify / Restore Sample Data
              </button>
              <button
                type="button"
                className="ws-btn ws-btn-danger-outline"
                disabled={sampleLoading}
                onClick={() => handleSampleAction("clear")}
              >
                Clear Sample Data Only
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function ToggleOption({ title, desc, checked, onChange }) {
  return (
    <label className="ws-toggle-row">
      <div>
        <strong>{title}</strong>
        <small>{desc}</small>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}
