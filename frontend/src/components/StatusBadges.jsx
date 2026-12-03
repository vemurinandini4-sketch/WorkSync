import { Sparkles, Inbox } from "lucide-react";

export function StatusBadge({ status }) {
  const map = {
    Completed: "ws-badge-completed",
    "In Progress": "ws-badge-progress",
    Review: "ws-badge-review",
    Planning: "ws-badge-planning",
    "To Do": "ws-badge-todo",
    "On Hold": "ws-badge-hold",
    Active: "ws-badge-completed",
    "On Leave": "ws-badge-todo",
    Inactive: "ws-badge-hold",
  };
  return (
    <span className={`ws-badge ${map[status] || "ws-badge-planning"}`}>
      {status}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const map = {
    Urgent: "ws-prio-urgent",
    High: "ws-prio-high",
    Medium: "ws-prio-medium",
    Low: "ws-prio-low",
  };
  return (
    <span className={`ws-prio ${map[priority] || "ws-prio-medium"}`}>
      {priority}
    </span>
  );
}

export function SampleBadge({ isSample }) {
  if (!isSample) {
    return <span className="ws-source-badge real">Live</span>;
  }
  return (
    <span className="ws-source-badge sample" title="Sample demonstration record">
      <Sparkles size={11} />
      Sample
    </span>
  );
}

const AVATAR_COLORS = [
  "#4f46e5",
  "#2563eb",
  "#7c3aed",
  "#059669",
  "#d97706",
  "#db2777",
];

export function UserAvatar({ name = "U", avatarUrl = "", size = 36 }) {
  const initials = (name || "U")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

  const colorIdx =
    (name || "").split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0) %
    AVATAR_COLORS.length;

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className="ws-avatar-img"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      className="ws-avatar-fallback"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(11, Math.round(size * 0.36)),
        background: AVATAR_COLORS[colorIdx],
      }}
      aria-hidden="true"
    >
      {initials || "U"}
    </span>
  );
}

export function EmptyState({ title = "Nothing here yet", message = "No matching records found.", action = null }) {
  return (
    <div className="ws-empty-state">
      <div className="ws-empty-icon">
        <Inbox size={26} />
      </div>
      <h3>{title}</h3>
      <p>{message}</p>
      {action}
    </div>
  );
}
