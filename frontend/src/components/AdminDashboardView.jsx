import {
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  ListChecks,
  TrendingUp,
  Users,
  ArrowRight,
  AlertTriangle,
} from "lucide-react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from "recharts";

export default function AdminDashboardView({
  user,
  dashboardData,
  workspaceName,
  onNavigate,
}) {
  const summary = dashboardData?.summary || {
    totalProjects: 0,
    totalTasks: 0,
    completedTasks: 0,
    pendingTasks: 0,
    activeDevelopers: 0,
    overallProgress: 0,
    overdueTasks: 0,
    sampleCount: 0,
    realCount: 0,
  };

  const charts = dashboardData?.charts || {
    projectStatusDistribution: [],
    taskStatusCounts: [],
    taskCompletionTrend: [],
    monthlyProjectCreation: [],
    developerWorkload: [],
    weeklyTaskActivity: [],
  };

  const todayFormatted = new Date().toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const inProgressProjectsCount =
    charts.projectStatusDistribution.find((p) => p.name === "In Progress")
      ?.value || 0;
  const inProgressPct = summary.totalProjects
    ? Math.round((inProgressProjectsCount / summary.totalProjects) * 100)
    : 0;

  const progressRingStyle = {
    background: `conic-gradient(#10b981 ${summary.overallProgress * 3.6}deg, #e2e8f0 0deg)`,
  };

  return (
    <div className="ws-view">
      {/* Welcome & Date Header */}
      <div className="ws-welcome-banner">
        <div>
          <span className="ws-eyebrow">{workspaceName || "WORKSYNC WORKSPACE"}</span>
          <h1>Welcome back, {user?.name || "Admin"}!</h1>
          <p>
            Here&apos;s what&apos;s happening across your projects and team today.
            {summary.overdueTasks > 0 && (
              <span className="ws-inline-alert">
                {" "}
                <AlertTriangle size={14} /> {summary.overdueTasks} overdue task(s) need attention.
              </span>
            )}
          </p>
        </div>
        <div className="ws-welcome-actions">
          <div className="ws-date-pill">
            <Calendar size={15} />
            <span>{todayFormatted}</span>
          </div>
          <button
            type="button"
            className="ws-btn ws-btn-light"
            onClick={() => onNavigate("Projects")}
          >
            Manage Projects <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {/* 6 Summary Cards */}
      <section className="ws-kpi-grid" aria-label="Workspace Summary">
        <KpiCard
          icon={<FolderKanban size={20} />}
          label="Total Projects"
          value={summary.totalProjects}
          note={`${summary.realCount} live · ${summary.sampleCount} sample`}
          tone="indigo"
        />
        <KpiCard
          icon={<ListChecks size={20} />}
          label="Total Tasks"
          value={summary.totalTasks}
          note="Across all projects"
          tone="blue"
        />
        <KpiCard
          icon={<CheckCircle2 size={20} />}
          label="Completed Tasks"
          value={summary.completedTasks}
          note={
            summary.totalTasks
              ? `${Math.round((summary.completedTasks / summary.totalTasks) * 100)}% completion rate`
              : "No tasks yet"
          }
          tone="green"
        />
        <KpiCard
          icon={<Clock size={20} />}
          label="Pending Tasks"
          value={summary.pendingTasks}
          note={`${summary.overdueTasks} overdue`}
          tone="amber"
        />
        <KpiCard
          icon={<Users size={20} />}
          label="Active Developers"
          value={summary.activeDevelopers}
          note="Ready for assignment"
          tone="purple"
        />
        <KpiCard
          icon={<TrendingUp size={20} />}
          label="Overall Progress"
          value={`${summary.overallProgress}%`}
          note="Average project progress"
          tone="teal"
        />
      </section>

      {/* Top Row Charts: Project Status, Task Completion Trend, Overall Progress Gauge */}
      <section className="ws-chart-row-3">
        <article className="ws-card">
          <div className="ws-card-head">
            <div>
              <h2>Project Status</h2>
              <p>Distribution across all projects</p>
            </div>
          </div>

          <div className="ws-donut-wrap">
            <div className="ws-donut-chart-box">
              <ResponsiveContainer width="100%" height={210}>
                <PieChart>
                  <Pie
                    data={charts.projectStatusDistribution}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {charts.projectStatusDistribution.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="ws-donut-center-text">
                <strong>{inProgressPct}%</strong>
                <span>In Progress</span>
              </div>
            </div>

            <div className="ws-chart-legend">
              {charts.projectStatusDistribution.map((item) => (
                <div className="ws-legend-item" key={item.name}>
                  <span
                    className="ws-legend-dot"
                    style={{ background: item.color }}
                  />
                  <span>{item.name}</span>
                  <strong>{item.value}</strong>
                </div>
              ))}
            </div>
          </div>
        </article>

        <article className="ws-card">
          <div className="ws-card-head">
            <div>
              <h2>Task Completion Statistics</h2>
              <p>Monthly created vs. completed tasks</p>
            </div>
          </div>
          <div className="ws-chart-box">
            <ResponsiveContainer width="100%" height={225}>
              <LineChart data={charts.taskCompletionTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748b" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Line
                  type="monotone"
                  dataKey="created"
                  name="Created"
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="completed"
                  name="Completed"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="ws-card ws-progress-gauge-card">
          <div className="ws-card-head">
            <div>
              <h2>Project Progress</h2>
              <p>Overall workspace health</p>
            </div>
          </div>
          <div className="ws-gauge-center">
            <div className="ws-gauge-ring" style={progressRingStyle}>
              <div className="ws-gauge-inner">
                <strong>{summary.overallProgress}%</strong>
                <span>Overall Progress</span>
              </div>
            </div>
          </div>
          <div className="ws-status-mini-bars">
            {charts.taskStatusCounts.map((s) => (
              <div key={s.name} className="ws-mini-bar-row">
                <span>{s.name}</span>
                <div className="ws-mini-bar-track">
                  <div
                    className="ws-mini-bar-fill"
                    style={{
                      width: `${summary.totalTasks ? (s.count / summary.totalTasks) * 100 : 0}%`,
                      background: s.color,
                    }}
                  />
                </div>
                <strong>{s.count}</strong>
              </div>
            ))}
          </div>
        </article>
      </section>

      {/* Bottom Row Charts: Monthly Project Creation, Developer Workload, Weekly Task Activity */}
      <section className="ws-chart-row-3">
        <article className="ws-card">
          <div className="ws-card-head">
            <div>
              <h2>Monthly Project Creation</h2>
              <p>New projects launched over the last 6 months</p>
            </div>
          </div>
          <div className="ws-chart-box">
            <ResponsiveContainer width="100%" height={235}>
              <BarChart data={charts.monthlyProjectCreation}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748b" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} />
                <Tooltip />
                <Bar
                  dataKey="projects"
                  name="Projects"
                  fill="#4f46e5"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="ws-card">
          <div className="ws-card-head">
            <div>
              <h2>Developer Workload</h2>
              <p>Completed vs. pending tasks per developer</p>
            </div>
          </div>
          <div className="ws-chart-box">
            <ResponsiveContainer width="100%" height={235}>
              <BarChart data={charts.developerWorkload}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#64748b" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar
                  dataKey="completed"
                  name="Completed"
                  stackId="a"
                  fill="#10b981"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="pending"
                  name="Pending"
                  stackId="a"
                  fill="#6366f1"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="ws-card">
          <div className="ws-card-head">
            <div>
              <h2>Weekly Task Activity</h2>
              <p>Last 7 days created, completed &amp; due</p>
            </div>
          </div>
          <div className="ws-chart-box">
            <ResponsiveContainer width="100%" height={235}>
              <AreaChart data={charts.weeklyTaskActivity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: "#64748b" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Area
                  type="monotone"
                  dataKey="created"
                  name="Created"
                  stroke="#3b82f6"
                  fill="#dbeafe"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="completed"
                  name="Completed"
                  stroke="#10b981"
                  fill="#d1fae5"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="due"
                  name="Due"
                  stroke="#f59e0b"
                  fill="#fef3c7"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>
    </div>
  );
}

function KpiCard({ icon, label, value, note, tone }) {
  return (
    <article className={`ws-kpi-card tone-${tone}`}>
      <div className="ws-kpi-icon">{icon}</div>
      <div className="ws-kpi-body">
        <span className="ws-kpi-label">{label}</span>
        <strong className="ws-kpi-value">{value}</strong>
        <span className="ws-kpi-note">{note}</span>
      </div>
    </article>
  );
}
