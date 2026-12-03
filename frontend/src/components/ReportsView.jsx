import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FolderKanban,
  ListChecks,
  Printer,
  RotateCcw,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { api } from "../api";
import { EmptyState, PriorityBadge, StatusBadge } from "./StatusBadges";

export default function ReportsView({ projects, developers, onNotify }) {
  const [filters, setFilters] = useState({
    startDate: "",
    endDate: "",
    projectId: "All",
    developerId: "All",
  });

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function fetchReport() {
      setLoading(true);
      try {
        const data = await api.getReports(filters);
        if (!cancelled) setReport(data);
      } catch (err) {
        if (!cancelled) onNotify?.(err.message, "error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchReport();
    return () => {
      cancelled = true;
    };
  }, [filters, onNotify]);

  function resetFilters() {
    setFilters({
      startDate: "",
      endDate: "",
      projectId: "All",
      developerId: "All",
    });
  }

  function exportCSV() {
    if (!report) return;
    const rows = [
      ["WorkSync Analytics Report", new Date().toISOString().slice(0, 10)],
      [],
      ["SUMMARY"],
      ["Total Projects", report.summary.totalProjects],
      ["Total Tasks", report.summary.totalTasks],
      ["Completed Tasks", report.summary.completedTasks],
      ["Pending Tasks", report.summary.pendingTasks],
      ["Overdue Tasks", report.summary.overdueCount],
      ["Task Completion Rate (%)", report.summary.completionRate],
      ["Average Project Progress (%)", report.summary.avgProjectProgress],
      [],
      ["PROJECT PROGRESS REPORT"],
      ["Code", "Project Name", "Status", "Priority", "Due Date", "Completed Tasks", "Total Tasks", "Progress (%)"],
      ...report.projectProgressReport.map((p) => [
        p.code,
        p.name,
        p.status,
        p.priority,
        p.dueDate || "Not set",
        p.completedTasks,
        p.totalTasks,
        p.progress,
      ]),
      [],
      ["DEVELOPER PERFORMANCE REPORT"],
      ["Developer", "Position", "Department", "Assigned Tasks", "Completed", "Pending", "Overdue", "Completion Rate (%)"],
      ...report.developerPerformanceReport.map((d) => [
        d.name,
        d.position,
        d.department,
        d.assigned,
        d.completed,
        d.pending,
        d.overdue,
        d.completionRate,
      ]),
      [],
      ["OVERDUE TASKS REPORT"],
      ["Title", "Project", "Assignee", "Priority", "Status", "Due Date"],
      ...report.overdueTasksReport.map((t) => [
        t.title,
        t.projectName,
        t.assigneeName,
        t.priority,
        t.status,
        t.dueDate,
      ]),
    ];

    const csvString = rows
      .map((row) =>
        row
          .map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\n");

    const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `worksync-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify?.("CSV report exported successfully.", "success");
  }

  function handlePrint() {
    window.print();
  }

  const summary = report?.summary || {
    totalProjects: 0,
    totalTasks: 0,
    completedTasks: 0,
    pendingTasks: 0,
    overdueCount: 0,
    completionRate: 0,
    avgProjectProgress: 0,
  };

  return (
    <div className="ws-view ws-reports-view">
      <div className="ws-page-header">
        <div>
          <h1>Reports &amp; Analytics</h1>
          <p>Insights calculated directly from live SQLite records.</p>
        </div>

        <div className="ws-header-actions no-print">
          <button
            type="button"
            className="ws-btn ws-btn-secondary"
            onClick={handlePrint}
          >
            <Printer size={16} />
            Print Report
          </button>
          <button
            type="button"
            className="ws-btn ws-btn-primary"
            onClick={exportCSV}
            disabled={!report}
          >
            <Download size={16} />
            Export CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="ws-toolbar no-print">
        <div className="ws-filter-group wrap">
          <label className="ws-inline-filter">
            <span>From</span>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) =>
                setFilters({ ...filters, startDate: e.target.value })
              }
            />
          </label>
          <label className="ws-inline-filter">
            <span>To</span>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) =>
                setFilters({ ...filters, endDate: e.target.value })
              }
            />
          </label>
          <select
            value={filters.projectId}
            onChange={(e) =>
              setFilters({ ...filters, projectId: e.target.value })
            }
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
            value={filters.developerId}
            onChange={(e) =>
              setFilters({ ...filters, developerId: e.target.value })
            }
            aria-label="Filter by developer"
          >
            <option value="All">All Developers</option>
            {developers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="ws-btn ws-btn-secondary"
            onClick={resetFilters}
          >
            <RotateCcw size={14} /> Reset
          </button>
        </div>
      </div>

      {loading && !report ? (
        <div className="ws-card ws-loading-box">Generating report...</div>
      ) : (
        <>
          {/* KPI Summary */}
          <section className="ws-kpi-grid report-4">
            <div className="ws-kpi-card tone-indigo">
              <div className="ws-kpi-icon">
                <FolderKanban size={20} />
              </div>
              <div className="ws-kpi-body">
                <span className="ws-kpi-label">Total Projects</span>
                <strong className="ws-kpi-value">{summary.totalProjects}</strong>
                <span className="ws-kpi-note">
                  {summary.avgProjectProgress}% avg progress
                </span>
              </div>
            </div>
            <div className="ws-kpi-card tone-blue">
              <div className="ws-kpi-icon">
                <ListChecks size={20} />
              </div>
              <div className="ws-kpi-body">
                <span className="ws-kpi-label">Total Tasks</span>
                <strong className="ws-kpi-value">{summary.totalTasks}</strong>
                <span className="ws-kpi-note">{summary.pendingTasks} pending</span>
              </div>
            </div>
            <div className="ws-kpi-card tone-green">
              <div className="ws-kpi-icon">
                <CheckCircle2 size={20} />
              </div>
              <div className="ws-kpi-body">
                <span className="ws-kpi-label">Task Completion</span>
                <strong className="ws-kpi-value">{summary.completionRate}%</strong>
                <span className="ws-kpi-note">
                  {summary.completedTasks} completed
                </span>
              </div>
            </div>
            <div className="ws-kpi-card tone-amber">
              <div className="ws-kpi-icon">
                <AlertTriangle size={20} />
              </div>
              <div className="ws-kpi-body">
                <span className="ws-kpi-label">Overdue Tasks</span>
                <strong className="ws-kpi-value">{summary.overdueCount}</strong>
                <span className="ws-kpi-note">Past deadline</span>
              </div>
            </div>
          </section>

          {/* Charts Grid */}
          <section className="ws-chart-row-2">
            <article className="ws-card">
              <div className="ws-card-head">
                <div>
                  <h2>Monthly Activity Report</h2>
                  <p>Projects created and tasks created vs. completed</p>
                </div>
              </div>
              <div className="ws-chart-box">
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={report?.monthlyActivityReport || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748b" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar dataKey="projectsCreated" name="Projects" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="tasksCreated" name="Tasks Created" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="tasksCompleted" name="Tasks Completed" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </article>

            <article className="ws-card">
              <div className="ws-card-head">
                <div>
                  <h2>Task Completion &amp; Project Status</h2>
                  <p>Breakdown of current statuses</p>
                </div>
              </div>
              <div className="ws-dual-pies">
                <div className="ws-mini-pie">
                  <h4>Task Completion ({summary.completionRate}%)</h4>
                  <ResponsiveContainer width="100%" height={190}>
                    <PieChart>
                      <Pie
                        data={(report?.taskCompletionReport || []).filter((x) => x.count > 0)}
                        dataKey="count"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={42}
                        outerRadius={68}
                      >
                        {(report?.taskCompletionReport || [])
                          .filter((x) => x.count > 0)
                          .map((item) => (
                            <Cell key={item.name} fill={item.color} />
                          ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="ws-mini-pie">
                  <h4>Project Status</h4>
                  <ResponsiveContainer width="100%" height={190}>
                    <PieChart>
                      <Pie
                        data={(report?.projectStatusReport || []).filter((x) => x.count > 0)}
                        dataKey="count"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={68}
                      >
                        {(report?.projectStatusReport || [])
                          .filter((x) => x.count > 0)
                          .map((item) => (
                            <Cell key={item.name} fill={item.color} />
                          ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </article>
          </section>

          {/* Developer Performance & Project Progress Reports */}
          <section className="ws-chart-row-2">
            <article className="ws-card">
              <div className="ws-card-head">
                <div>
                  <h2>Developer Performance Report</h2>
                  <p>Task completion rate &amp; workload by developer</p>
                </div>
              </div>
              {(report?.developerPerformanceReport || []).length === 0 ? (
                <EmptyState message="No developer metrics match the selected filters." />
              ) : (
                <div className="ws-progress-list">
                  {report.developerPerformanceReport.map((dev) => (
                    <div key={dev.id} className="ws-report-bar-item">
                      <div className="ws-report-bar-head">
                        <div>
                          <strong>{dev.name}</strong>
                          <small>
                            {dev.completed}/{dev.assigned} completed
                            {dev.overdue > 0 ? ` · ${dev.overdue} overdue` : ""}
                          </small>
                        </div>
                        <strong>{dev.completionRate}%</strong>
                      </div>
                      <div className="ws-progress-track">
                        <div
                          className="ws-progress-fill"
                          style={{
                            width: `${dev.completionRate}%`,
                            background:
                              dev.completionRate >= 75
                                ? "#10b981"
                                : dev.completionRate >= 40
                                  ? "#3b82f6"
                                  : "#f59e0b",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>

            <article className="ws-card">
              <div className="ws-card-head">
                <div>
                  <h2>Project Progress Report</h2>
                  <p>Completion across matching projects</p>
                </div>
              </div>
              {(report?.projectProgressReport || []).length === 0 ? (
                <EmptyState message="No projects match the selected filters." />
              ) : (
                <div className="ws-progress-list">
                  {report.projectProgressReport.map((proj) => (
                    <div key={proj.id} className="ws-report-bar-item">
                      <div className="ws-report-bar-head">
                        <div>
                          <strong>
                            {proj.code} · {proj.name}
                          </strong>
                          <small>
                            {proj.completedTasks}/{proj.totalTasks} tasks · Due{" "}
                            {proj.dueDate || "Not set"}
                          </small>
                        </div>
                        <div className="ws-report-right-badges">
                          <StatusBadge status={proj.status} />
                          <strong>{proj.progress}%</strong>
                        </div>
                      </div>
                      <div className="ws-progress-track">
                        <div
                          className="ws-progress-fill"
                          style={{ width: `${proj.progress}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </section>

          {/* Overdue Tasks Report */}
          <section className="ws-card">
            <div className="ws-card-head">
              <div>
                <h2>Overdue Tasks Report</h2>
                <p>Tasks that passed their deadline and are not yet completed</p>
              </div>
              <span className="ws-count-pill danger">
                {report?.overdueTasksReport?.length || 0} overdue
              </span>
            </div>

            {(report?.overdueTasksReport || []).length === 0 ? (
              <EmptyState
                title="No Overdue Tasks"
                message="All matching tasks are on schedule!"
              />
            ) : (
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
                    </tr>
                  </thead>
                  <tbody>
                    {report.overdueTasksReport.map((task) => (
                      <tr key={task.id}>
                        <td>
                          <strong>{task.title}</strong>
                        </td>
                        <td>{task.projectName}</td>
                        <td>{task.assigneeName}</td>
                        <td>
                          <PriorityBadge priority={task.priority} />
                        </td>
                        <td>
                          <StatusBadge status={task.status} />
                        </td>
                        <td className="ws-overdue-date">{task.dueDate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
