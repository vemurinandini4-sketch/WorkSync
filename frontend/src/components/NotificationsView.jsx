import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  Clock,
  FolderKanban,
  ListChecks,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import { EmptyState, SampleBadge } from "./StatusBadges";

export default function NotificationsView({
  notifications = [],
  onRefreshNotifications,
  onNotify,
}) {
  const [filter, setFilter] = useState("all"); // all | unread

  const displayed = useMemo(() => {
    if (filter === "unread") return notifications.filter((n) => !n.isRead);
    return notifications;
  }, [notifications, filter]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  async function handleMarkRead(id) {
    try {
      await api.markNotificationRead(id);
      await onRefreshNotifications();
    } catch (err) {
      onNotify?.(err.message, "error");
    }
  }

  async function handleMarkAllRead() {
    try {
      await api.markAllNotificationsRead();
      onNotify?.("All notifications marked as read.", "success");
      await onRefreshNotifications();
    } catch (err) {
      onNotify?.(err.message, "error");
    }
  }

  async function handleDelete(id) {
    try {
      await api.deleteNotification(id);
      await onRefreshNotifications();
    } catch (err) {
      onNotify?.(err.message, "error");
    }
  }

  function renderIcon(type) {
    switch (type) {
      case "task_overdue":
        return <AlertTriangle size={18} />;
      case "deadline_upcoming":
        return <Clock size={18} />;
      case "task_completed":
        return <Check size={18} />;
      case "project_update":
        return <FolderKanban size={18} />;
      case "task_assigned":
      default:
        return <ListChecks size={18} />;
    }
  }

  return (
    <div className="ws-view">
      <div className="ws-page-header">
        <div>
          <h1>Notifications</h1>
          <p>
            Stay updated on task assignments, project updates, upcoming
            deadlines, and completions.
          </p>
        </div>

        <div className="ws-header-actions">
          <div className="ws-view-toggle">
            <button
              type="button"
              className={filter === "all" ? "active" : ""}
              onClick={() => setFilter("all")}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              className={filter === "unread" ? "active" : ""}
              onClick={() => setFilter("unread")}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              className="ws-btn ws-btn-primary"
              onClick={handleMarkAllRead}
            >
              <CheckCheck size={16} /> Mark All Read
            </button>
          )}
        </div>
      </div>

      <div className="ws-card">
        {displayed.length === 0 ? (
          <EmptyState
            title="You're all caught up!"
            message={
              filter === "unread"
                ? "No unread notifications remaining."
                : "No notifications yet."
            }
          />
        ) : (
          <div className="ws-notif-list">
            {displayed.map((n) => (
              <article
                key={n.id}
                className={`ws-notif-item ${n.isRead ? "read" : "unread"}`}
              >
                <div className={`ws-notif-icon type-${n.type}`}>
                  {renderIcon(n.type)}
                </div>

                <div className="ws-notif-content">
                  <div className="ws-notif-top">
                    <strong>{n.title}</strong>
                    <div className="ws-notif-badges">
                      {!n.isRead && <span className="ws-unread-dot">New</span>}
                      <SampleBadge isSample={n.isSample} />
                    </div>
                  </div>
                  <p>{n.message}</p>
                  <small>
                    <Bell size={12} /> {n.createdAt}
                  </small>
                </div>

                <div className="ws-icon-actions">
                  {!n.isRead && (
                    <button
                      type="button"
                      className="ws-btn ws-btn-secondary ws-btn-sm"
                      onClick={() => handleMarkRead(n.id)}
                    >
                      <Check size={14} /> Mark Read
                    </button>
                  )}
                  <button
                    type="button"
                    className="ws-icon-btn danger"
                    title="Delete notification"
                    onClick={() => handleDelete(n.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
