const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const express = require("express");
const cors = require("cors");
const crypto = require("crypto");

const { query, withTransaction, initSchema } = require("./db");
const {
  toIsoString,
  hashPassword,
  verifyPassword,
  createToken,
  sanitizeUser,
  requireAuth,
  requireAdmin,
} = require("./auth");
const { seedDatabase, syncProjectProgress, seedSettings } = require("./seed");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(
  cors({
    origin: ["http://localhost:5173", "http://127.0.0.1:5173"],
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));

// --- Helper functions ---

function getTodayISO() {
  return new Date().toISOString().slice(0, 10);
}

async function getSettingsObject() {
  const res = await query("SELECT key, value FROM settings");
  const result = {};
  for (const row of res.rows) {
    try {
      result[row.key] = JSON.parse(row.value);
    } catch {
      result[row.key] = row.value;
    }
  }
  return result;
}

async function createNotification(
  {
    userId = null,
    targetRole = null,
    type,
    title,
    message,
    relatedType = null,
    relatedId = null,
  },
  runner = { query }
) {
  await runner.query(
    `INSERT INTO notifications (user_id, target_role, type, title, message, related_type, related_id, is_sample)
     VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE)`,
    [userId, targetRole, type, title, message, relatedType, relatedId]
  );
}

async function hydrateProjects(projectRows) {
  if (projectRows.length === 0) return [];
  const ids = projectRows.map((p) => p.id);

  const assignRes = await query(
    `SELECT pa.project_id, d.id, d.name, d.email, d.position, d.department, d.avatar_url AS "avatarUrl", d.status
     FROM project_assignments pa
     JOIN developers d ON d.id = pa.developer_id
     WHERE pa.project_id = ANY($1::int[])
     ORDER BY d.name ASC`,
    [ids]
  );

  const taskStatsRes = await query(
    `SELECT
      project_id,
      COUNT(*)::int AS "totalTasks",
      SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END)::int AS "completedTasks"
     FROM tasks
     WHERE project_id = ANY($1::int[])
     GROUP BY project_id`,
    [ids]
  );

  const devsByProject = {};
  for (const row of assignRes.rows) {
    if (!devsByProject[row.project_id]) devsByProject[row.project_id] = [];
    const { project_id, ...devInfo } = row;
    devsByProject[row.project_id].push(devInfo);
  }

  const statsByProject = {};
  for (const row of taskStatsRes.rows) {
    statsByProject[row.project_id] = row;
  }

  return projectRows.map((projectRow) => {
    const assignedDevelopers = devsByProject[projectRow.id] || [];
    const stats = statsByProject[projectRow.id];
    const totalTasks = stats?.totalTasks || 0;
    const completedTasks = stats?.completedTasks || 0;
    const computedProgress =
      totalTasks > 0
        ? Math.round((completedTasks / totalTasks) * 100)
        : Number(projectRow.progress || 0);

    return {
      id: projectRow.id,
      code: projectRow.code,
      name: projectRow.name,
      description: projectRow.description || "",
      startDate: projectRow.start_date || "",
      dueDate: projectRow.due_date || "",
      status: projectRow.status,
      priority: projectRow.priority,
      progress: computedProgress,
      taskCount: totalTasks,
      completedTaskCount: completedTasks,
      assignedDevelopers,
      developerIds: assignedDevelopers.map((d) => d.id),
      isSample: Boolean(projectRow.is_sample),
      createdAt: toIsoString(projectRow.created_at),
    };
  });
}

function hydrateTask(taskRow) {
  return {
    id: taskRow.id,
    title: taskRow.title,
    description: taskRow.description || "",
    projectId: taskRow.project_id,
    projectName: taskRow.project_name || "Unassigned Project",
    projectCode: taskRow.project_code || "",
    developerId: taskRow.developer_id,
    assigneeName: taskRow.assignee_name || "Unassigned",
    assigneeEmail: taskRow.assignee_email || "",
    assigneeAvatar: taskRow.assignee_avatar || "",
    priority: taskRow.priority,
    status: taskRow.status,
    dueDate: taskRow.due_date || "",
    isSample: Boolean(taskRow.is_sample),
    createdAt: toIsoString(taskRow.created_at),
    completedAt: taskRow.completed_at ? toIsoString(taskRow.completed_at) : null,
  };
}

async function hydrateDevelopers(devRows) {
  if (devRows.length === 0) return [];
  const ids = devRows.map((d) => d.id);

  const taskStatsRes = await query(
    `SELECT
      developer_id,
      COUNT(*)::int AS "totalTasks",
      SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END)::int AS "completedTasks",
      SUM(CASE WHEN status != 'Completed' THEN 1 ELSE 0 END)::int AS "pendingTasks"
     FROM tasks
     WHERE developer_id = ANY($1::int[])
     GROUP BY developer_id`,
    [ids]
  );

  const projRes = await query(
    `SELECT pa.developer_id, p.id, p.code, p.name, p.status, p.progress, p.due_date AS "dueDate"
     FROM project_assignments pa
     JOIN projects p ON p.id = pa.project_id
     WHERE pa.developer_id = ANY($1::int[])
     ORDER BY p.name ASC`,
    [ids]
  );

  const statsByDev = {};
  for (const row of taskStatsRes.rows) {
    statsByDev[row.developer_id] = row;
  }

  const projectsByDev = {};
  for (const row of projRes.rows) {
    if (!projectsByDev[row.developer_id]) projectsByDev[row.developer_id] = [];
    const { developer_id, ...projInfo } = row;
    projectsByDev[row.developer_id].push(projInfo);
  }

  return devRows.map((devRow) => {
    const taskStats = statsByDev[devRow.id];
    const assignedProjects = projectsByDev[devRow.id] || [];
    const totalTasks = taskStats?.totalTasks || 0;
    const completedTasks = taskStats?.completedTasks || 0;
    const pendingTasks = taskStats?.pendingTasks || 0;
    const completionRate = totalTasks
      ? Math.round((completedTasks / totalTasks) * 100)
      : 0;

    return {
      id: devRow.id,
      userId: devRow.user_id,
      name: devRow.name,
      email: devRow.email,
      position: devRow.position,
      department: devRow.department,
      contact: devRow.contact || "",
      avatarUrl: devRow.avatar_url || "",
      status: devRow.status,
      isSample: Boolean(devRow.is_sample),
      createdAt: toIsoString(devRow.created_at),
      totalTasks,
      completedTasks,
      pendingTasks,
      completionRate,
      assignedProjects,
      assignedProjectIds: assignedProjects.map((p) => p.id),
    };
  });
}

async function generateNextProjectCode() {
  const res = await query("SELECT COALESCE(MAX(id), 0)::int AS max_id FROM projects");
  const nextNum = 101 + (res.rows[0]?.max_id || 0);
  return `PRJ-${nextNum}`;
}

async function syncDynamicDeadlineNotifications(user, developer) {
  const settings = await getSettingsObject();
  const today = getTodayISO();
  const threeDaysOut = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  if (!settings.overdueAlerts && !settings.deadlineAlerts) return;

  const tasksRes =
    user.role === "Admin"
      ? await query(
          `SELECT t.id, t.title, t.due_date, t.developer_id, p.name AS project_name
           FROM tasks t
           LEFT JOIN projects p ON p.id = t.project_id
           WHERE t.status != 'Completed' AND t.due_date != ''`
        )
      : developer
        ? await query(
            `SELECT t.id, t.title, t.due_date, t.developer_id, p.name AS project_name
             FROM tasks t
             LEFT JOIN projects p ON p.id = t.project_id
             WHERE t.developer_id = $1 AND t.status != 'Completed' AND t.due_date != ''`,
            [developer.id]
          )
        : { rows: [] };

  for (const t of tasksRes.rows) {
    if (settings.overdueAlerts && t.due_date < today) {
      const exists = await query(
        `SELECT id FROM notifications
         WHERE type = 'task_overdue' AND related_type = 'task' AND related_id = $1 AND user_id = $2`,
        [t.id, user.id]
      );

      if (exists.rows.length === 0) {
        await createNotification({
          userId: user.id,
          targetRole: user.role,
          type: "task_overdue",
          title: "Overdue Task",
          message: `"${t.title}" (${t.project_name || "No project"}) was due on ${t.due_date}.`,
          relatedType: "task",
          relatedId: t.id,
        });
      }
    } else if (
      settings.deadlineAlerts &&
      t.due_date >= today &&
      t.due_date <= threeDaysOut
    ) {
      const exists = await query(
        `SELECT id FROM notifications
         WHERE type = 'deadline_upcoming' AND related_type = 'task' AND related_id = $1 AND user_id = $2`,
        [t.id, user.id]
      );

      if (exists.rows.length === 0) {
        await createNotification({
          userId: user.id,
          targetRole: user.role,
          type: "deadline_upcoming",
          title: "Upcoming Deadline",
          message: `"${t.title}" is due soon on ${t.due_date}.`,
          relatedType: "task",
          relatedId: t.id,
        });
      }
    }
  }
}

// --- Routes ---

app.get("/api/health", async (req, res) => {
  await query("SELECT 1");
  res.json({
    status: "ok",
    database: "postgresql",
    message: "WorkSync backend is running (Supabase PostgreSQL)",
  });
});

// AUTH ROUTES
app.post("/api/auth/login", async (req, res) => {
  const { email, password, role, rememberMe } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  const userRes = await query(
    "SELECT * FROM users WHERE lower(email) = lower($1)",
    [String(email).trim()]
  );
  const user = userRes.rows[0];

  if (!user || !verifyPassword(String(password), user.password_hash)) {
    return res.status(401).json({ error: "Invalid email or password." });
  }

  if (role && user.role !== role) {
    return res.status(403).json({
      error: `This account is registered under the ${user.role} portal. Please switch to ${user.role} login.`,
    });
  }

  let developer = null;
  if (user.role === "Developer") {
    const devRes = await query(
      "SELECT * FROM developers WHERE user_id = $1 OR lower(email) = lower($2) LIMIT 1",
      [user.id, user.email]
    );
    const devRow = devRes.rows[0];

    if (devRow && devRow.status === "Inactive") {
      return res.status(403).json({
        error:
          "Your developer account is currently inactive. Please contact an administrator.",
      });
    }
    if (devRow) {
      const [hydrated] = await hydrateDevelopers([devRow]);
      developer = hydrated;
    }
  }

  const token = createToken(user, Boolean(rememberMe));
  const settings = await getSettingsObject();

  res.json({
    token,
    user: sanitizeUser(user),
    developer,
    settings,
  });
});

app.post("/api/auth/register", async (req, res) => {
  const { name, email, password, position, department, contact, role } =
    req.body || {};

  if (role && role !== "Developer") {
    return res.status(403).json({
      error:
        "Admin accounts cannot be self-registered. Please register via Developer Portal.",
    });
  }

  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: "Full name is required." });
  }

  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return res.status(400).json({ error: "A valid email address is required." });
  }

  if (!password || String(password).length < 6) {
    return res
      .status(400)
      .json({ error: "Password must be at least 6 characters long." });
  }

  const existingUser = await query(
    "SELECT id FROM users WHERE lower(email) = lower($1)",
    [normalizedEmail]
  );

  if (existingUser.rows.length > 0) {
    return res
      .status(409)
      .json({ error: "An account with this email already exists." });
  }

  const cleanName = String(name).trim();
  const cleanPosition = String(position || "Software Developer").trim();
  const cleanDepartment = String(department || "Engineering").trim();
  const cleanContact = String(contact || "").trim();

  const { userId, devId } = await withTransaction(async (client) => {
    const userRes = await client.query(
      `INSERT INTO users (name, email, password_hash, role, theme_preference)
       VALUES ($1, $2, $3, 'Developer', 'light')
       RETURNING id`,
      [cleanName, normalizedEmail, hashPassword(String(password))]
    );
    const createdUserId = userRes.rows[0].id;

    const existingDev = await client.query(
      "SELECT id FROM developers WHERE lower(email) = lower($1)",
      [normalizedEmail]
    );

    let createdDevId;
    if (existingDev.rows.length > 0) {
      createdDevId = existingDev.rows[0].id;
      await client.query(
        `UPDATE developers
         SET user_id = $1, name = $2,
             position = COALESCE(NULLIF($3, ''), position),
             department = COALESCE(NULLIF($4, ''), department),
             contact = COALESCE(NULLIF($5, ''), contact),
             status = 'Active', is_sample = FALSE
         WHERE id = $6`,
        [
          createdUserId,
          cleanName,
          cleanPosition,
          cleanDepartment,
          cleanContact,
          createdDevId,
        ]
      );
    } else {
      const devRes = await client.query(
        `INSERT INTO developers (user_id, name, email, position, department, contact, status, is_sample)
         VALUES ($1, $2, $3, $4, $5, $6, 'Active', FALSE)
         RETURNING id`,
        [
          createdUserId,
          cleanName,
          normalizedEmail,
          cleanPosition,
          cleanDepartment,
          cleanContact,
        ]
      );
      createdDevId = devRes.rows[0].id;
    }

    const admins = await client.query("SELECT id FROM users WHERE role = 'Admin'");
    for (const admin of admins.rows) {
      await createNotification(
        {
          userId: admin.id,
          targetRole: "Admin",
          type: "project_update",
          title: "New Developer Registered",
          message: `${cleanName} (${normalizedEmail}) registered via the Developer Portal.`,
          relatedType: "developer",
          relatedId: createdDevId,
        },
        client
      );
    }

    return { userId: createdUserId, devId: createdDevId };
  });

  const userRes = await query("SELECT * FROM users WHERE id = $1", [userId]);
  const devRes = await query("SELECT * FROM developers WHERE id = $1", [devId]);
  const [hydratedDev] = await hydrateDevelopers(devRes.rows);

  res.status(201).json({
    message: "Developer account created successfully! You can now sign in.",
    user: sanitizeUser(userRes.rows[0]),
    developer: hydratedDev,
  });
});

app.post("/api/auth/forgot-password", async (req, res) => {
  const { email } = req.body || {};
  const normalizedEmail = String(email || "").trim().toLowerCase();

  if (!normalizedEmail) {
    return res.status(400).json({ error: "Please enter your email address." });
  }

  const userRes = await query(
    "SELECT id, email, name FROM users WHERE lower(email) = lower($1)",
    [normalizedEmail]
  );

  if (userRes.rows.length === 0) {
    return res
      .status(404)
      .json({ error: "No account found with that email address." });
  }

  const rawCode = `WS-${Math.floor(100000 + Math.random() * 900000)}`;
  const codeHash = crypto.createHash("sha256").update(rawCode).digest("hex");
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  await query(
    `INSERT INTO password_resets (email, code_hash, expires_at) VALUES ($1, $2, $3)`,
    [normalizedEmail, codeHash, expiresAt]
  );

  res.json({
    message:
      "Verification code generated. Use the code below to set a new password.",
    demoCode: rawCode,
  });
});

app.post("/api/auth/reset-password", async (req, res) => {
  const { email, code, newPassword } = req.body || {};
  const normalizedEmail = String(email || "").trim().toLowerCase();

  if (!normalizedEmail || !code || !newPassword) {
    return res.status(400).json({
      error: "Email, verification code, and new password are required.",
    });
  }

  if (String(newPassword).length < 6) {
    return res
      .status(400)
      .json({ error: "New password must be at least 6 characters." });
  }

  const codeHash = crypto
    .createHash("sha256")
    .update(String(code).trim())
    .digest("hex");
  const resetRes = await query(
    `SELECT * FROM password_resets
     WHERE lower(email) = lower($1) AND code_hash = $2 AND used = FALSE
     ORDER BY id DESC LIMIT 1`,
    [normalizedEmail, codeHash]
  );
  const resetRow = resetRes.rows[0];

  if (!resetRow || new Date(resetRow.expires_at).getTime() < Date.now()) {
    return res
      .status(400)
      .json({ error: "Invalid or expired verification code." });
  }

  await withTransaction(async (client) => {
    await client.query(
      "UPDATE users SET password_hash = $1 WHERE lower(email) = lower($2)",
      [hashPassword(String(newPassword)), normalizedEmail]
    );
    await client.query("UPDATE password_resets SET used = TRUE WHERE id = $1", [
      resetRow.id,
    ]);
  });

  res.json({
    message:
      "Password updated successfully! Please sign in with your new password.",
  });
});

app.get("/api/auth/me", requireAuth, async (req, res) => {
  let developer = null;
  if (req.developer) {
    const [hydrated] = await hydrateDevelopers([req.developer]);
    developer = hydrated;
  }
  const settings = await getSettingsObject();
  res.json({
    user: req.user,
    developer,
    settings,
  });
});

app.put("/api/auth/profile", requireAuth, async (req, res) => {
  const {
    name,
    position,
    department,
    contact,
    avatarUrl,
    themePreference,
    currentPassword,
    newPassword,
  } = req.body || {};

  const userRes = await query("SELECT * FROM users WHERE id = $1", [req.user.id]);
  const userRow = userRes.rows[0];
  if (!userRow) return res.status(404).json({ error: "User not found." });

  if (newPassword) {
    if (
      !currentPassword ||
      !verifyPassword(String(currentPassword), userRow.password_hash)
    ) {
      return res.status(400).json({ error: "Current password is incorrect." });
    }
    if (String(newPassword).length < 6) {
      return res
        .status(400)
        .json({ error: "New password must be at least 6 characters." });
    }
  }

  const nextName = name ? String(name).trim() : userRow.name;
  const nextAvatar =
    avatarUrl !== undefined ? String(avatarUrl) : userRow.avatar_url;
  const nextTheme = themePreference || userRow.theme_preference || "light";
  const nextPasswordHash = newPassword
    ? hashPassword(String(newPassword))
    : userRow.password_hash;

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE users
       SET name = $1, avatar_url = $2, theme_preference = $3, password_hash = $4
       WHERE id = $5`,
      [nextName, nextAvatar, nextTheme, nextPasswordHash, req.user.id]
    );

    if (req.developer) {
      await client.query(
        `UPDATE developers
         SET name = $1,
             position = COALESCE($2, position),
             department = COALESCE($3, department),
             contact = COALESCE($4, contact),
             avatar_url = $5
         WHERE id = $6`,
        [
          nextName,
          position !== undefined ? String(position).trim() : null,
          department !== undefined ? String(department).trim() : null,
          contact !== undefined ? String(contact).trim() : null,
          nextAvatar,
          req.developer.id,
        ]
      );
    }
  });

  const updatedUserRes = await query("SELECT * FROM users WHERE id = $1", [
    req.user.id,
  ]);
  let developer = null;
  if (req.developer) {
    const devRes = await query("SELECT * FROM developers WHERE id = $1", [
      req.developer.id,
    ]);
    if (devRes.rows[0]) {
      const [hydrated] = await hydrateDevelopers([devRes.rows[0]]);
      developer = hydrated;
    }
  }

  res.json({
    user: sanitizeUser(updatedUserRes.rows[0]),
    developer,
    message: "Profile updated successfully.",
  });
});

// DASHBOARD ROUTE
app.get("/api/dashboard", requireAuth, async (req, res) => {
  const today = getTodayISO();

  if (req.user.role === "Developer") {
    const devId = req.developer?.id || -1;
    const assignedProjectRes = await query(
      `SELECT DISTINCT p.*
       FROM projects p
       LEFT JOIN project_assignments pa ON pa.project_id = p.id
       LEFT JOIN tasks t ON t.project_id = p.id
       WHERE pa.developer_id = $1 OR t.developer_id = $1
       ORDER BY p.due_date ASC`,
      [devId]
    );

    const myTaskRes = await query(
      `SELECT t.*, p.name AS project_name, p.code AS project_code,
              d.name AS assignee_name, d.email AS assignee_email, d.avatar_url AS assignee_avatar
       FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id
       LEFT JOIN developers d ON d.id = t.developer_id
       WHERE t.developer_id = $1
       ORDER BY CASE WHEN t.due_date = '' THEN 1 ELSE 0 END, t.due_date ASC`,
      [devId]
    );

    const projects = await hydrateProjects(assignedProjectRes.rows);
    const tasks = myTaskRes.rows.map(hydrateTask);

    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) => t.status === "Completed").length;
    const pendingTasks = totalTasks - completedTasks;
    const inProgressTasks = tasks.filter(
      (t) => t.status === "In Progress"
    ).length;
    const reviewTasks = tasks.filter((t) => t.status === "Review").length;
    const todoTasks = tasks.filter((t) => t.status === "To Do").length;
    const completionRate = totalTasks
      ? Math.round((completedTasks / totalTasks) * 100)
      : 0;

    const upcomingDeadlines = tasks.filter(
      (t) => t.status !== "Completed" && t.dueDate
    );
    const overdueTasks = upcomingDeadlines.filter((t) => t.dueDate < today);

    return res.json({
      role: "Developer",
      summary: {
        assignedProjectsCount: projects.length,
        totalTasks,
        completedTasks,
        pendingTasks,
        inProgressTasks,
        reviewTasks,
        todoTasks,
        overdueCount: overdueTasks.length,
        completionRate,
      },
      projects,
      tasks,
      upcomingDeadlines: upcomingDeadlines.slice(0, 8),
    });
  }

  // Admin Dashboard Analytics
  const [projectRes, taskRes, devRes] = await Promise.all([
    query("SELECT * FROM projects ORDER BY id DESC"),
    query(
      `SELECT t.*, p.name AS project_name, p.code AS project_code,
              d.name AS assignee_name, d.email AS assignee_email, d.avatar_url AS assignee_avatar
       FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id
       LEFT JOIN developers d ON d.id = t.developer_id
       ORDER BY t.id DESC`
    ),
    query("SELECT * FROM developers ORDER BY name ASC"),
  ]);

  const projects = await hydrateProjects(projectRes.rows);
  const tasks = taskRes.rows.map(hydrateTask);
  const developers = await hydrateDevelopers(devRes.rows);

  const totalProjects = projects.length;
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === "Completed").length;
  const pendingTasks = totalTasks - completedTasks;
  const activeDevelopers = developers.filter(
    (d) => d.status === "Active"
  ).length;
  const overdueTasks = tasks.filter(
    (t) => t.status !== "Completed" && t.dueDate && t.dueDate < today
  ).length;
  const overallProgress = totalProjects
    ? Math.round(
        projects.reduce((sum, p) => sum + Number(p.progress || 0), 0) /
          totalProjects
      )
    : 0;

  const projectStatusDistribution = [
    {
      name: "Completed",
      value: projects.filter((p) => p.status === "Completed").length,
      color: "#10b981",
    },
    {
      name: "In Progress",
      value: projects.filter((p) => p.status === "In Progress").length,
      color: "#3b82f6",
    },
    {
      name: "Planning",
      value: projects.filter((p) => p.status === "Planning").length,
      color: "#8b5cf6",
    },
    {
      name: "On Hold",
      value: projects.filter((p) => p.status === "On Hold").length,
      color: "#f59e0b",
    },
  ].filter((item) => item.value > 0 || item.name !== "On Hold");

  const taskStatusCounts = [
    {
      name: "To Do",
      count: tasks.filter((t) => t.status === "To Do").length,
      color: "#f59e0b",
    },
    {
      name: "In Progress",
      count: tasks.filter((t) => t.status === "In Progress").length,
      color: "#3b82f6",
    },
    {
      name: "Review",
      count: tasks.filter((t) => t.status === "Review").length,
      color: "#8b5cf6",
    },
    { name: "Completed", count: completedTasks, color: "#10b981" },
  ];

  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const now = new Date();
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    months.push({ key, label: monthNames[d.getMonth()] });
  }

  const monthlyProjectCreation = months.map((m) => ({
    month: m.label,
    projects: projects.filter((p) => {
      const refDate = p.startDate || p.createdAt || "";
      return refDate.startsWith(m.key);
    }).length,
  }));

  const taskCompletionTrend = months.map((m) => ({
    month: m.label,
    created: tasks.filter((t) => (t.createdAt || "").startsWith(m.key)).length,
    completed: tasks.filter((t) => (t.completedAt || "").startsWith(m.key))
      .length,
  }));

  const developerWorkload = developers.map((d) => ({
    id: d.id,
    name: d.name.split(" ")[0],
    fullName: d.name,
    assigned: d.totalTasks,
    completed: d.completedTasks,
    pending: d.pendingTasks,
    completionRate: d.completionRate,
  }));

  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const weeklyTaskActivity = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    weeklyTaskActivity.push({
      day: dayNames[d.getDay()],
      date: iso,
      created: tasks.filter((t) => (t.createdAt || "").slice(0, 10) === iso)
        .length,
      completed: tasks.filter(
        (t) => (t.completedAt || "").slice(0, 10) === iso
      ).length,
      due: tasks.filter((t) => t.dueDate === iso).length,
    });
  }

  res.json({
    role: "Admin",
    summary: {
      totalProjects,
      totalTasks,
      completedTasks,
      pendingTasks,
      activeDevelopers,
      overallProgress,
      overdueTasks,
      sampleCount: projects.filter((p) => p.isSample).length,
      realCount: projects.filter((p) => !p.isSample).length,
    },
    charts: {
      projectStatusDistribution,
      taskStatusCounts,
      taskCompletionTrend,
      monthlyProjectCreation,
      developerWorkload,
      weeklyTaskActivity,
    },
  });
});

// PROJECTS ROUTES
app.get("/api/projects", requireAuth, async (req, res) => {
  const {
    search = "",
    status = "All",
    priority = "All",
    sort = "newest",
    source = "all",
  } = req.query;

  let rowsRes;
  if (req.user.role === "Developer") {
    const devId = req.developer?.id || -1;
    rowsRes = await query(
      `SELECT DISTINCT p.*
       FROM projects p
       LEFT JOIN project_assignments pa ON pa.project_id = p.id
       LEFT JOIN tasks t ON t.project_id = p.id
       WHERE pa.developer_id = $1 OR t.developer_id = $1
       ORDER BY p.id DESC`,
      [devId]
    );
  } else {
    rowsRes = await query("SELECT * FROM projects ORDER BY id DESC");
  }

  let hydrated = await hydrateProjects(rowsRes.rows);

  if (search) {
    const q = String(search).toLowerCase();
    hydrated = hydrated.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }
  if (status && status !== "All") {
    hydrated = hydrated.filter((p) => p.status === status);
  }
  if (priority && priority !== "All") {
    hydrated = hydrated.filter((p) => p.priority === priority);
  }
  if (source === "sample") {
    hydrated = hydrated.filter((p) => p.isSample);
  } else if (source === "real") {
    hydrated = hydrated.filter((p) => !p.isSample);
  }

  if (sort === "deadline-asc") {
    hydrated.sort((a, b) =>
      (a.dueDate || "9999-99-99").localeCompare(b.dueDate || "9999-99-99")
    );
  } else if (sort === "deadline-desc") {
    hydrated.sort((a, b) => (b.dueDate || "").localeCompare(a.dueDate || ""));
  } else if (sort === "progress-desc") {
    hydrated.sort((a, b) => b.progress - a.progress);
  }

  res.json(hydrated);
});

app.get("/api/projects/:id", requireAuth, async (req, res) => {
  const projectId = Number(req.params.id);
  const projRes = await query("SELECT * FROM projects WHERE id = $1", [
    projectId,
  ]);
  const projectRow = projRes.rows[0];
  if (!projectRow) return res.status(404).json({ error: "Project not found." });

  if (req.user.role === "Developer") {
    const devId = req.developer?.id || -1;
    const accessRes = await query(
      `SELECT 1 FROM project_assignments WHERE project_id = $1 AND developer_id = $2
       UNION
       SELECT 1 FROM tasks WHERE project_id = $1 AND developer_id = $2`,
      [projectId, devId]
    );
    if (accessRes.rows.length === 0) {
      return res
        .status(403)
        .json({ error: "You are not assigned to this project." });
    }
  }

  const tasksRes = await query(
    `SELECT t.*, p.name AS project_name, p.code AS project_code,
            d.name AS assignee_name, d.email AS assignee_email, d.avatar_url AS assignee_avatar
     FROM tasks t
     LEFT JOIN projects p ON p.id = t.project_id
     LEFT JOIN developers d ON d.id = t.developer_id
     WHERE t.project_id = $1
     ORDER BY t.id DESC`,
    [projectId]
  );

  const [hydratedProj] = await hydrateProjects([projectRow]);
  res.json({ ...hydratedProj, tasks: tasksRes.rows.map(hydrateTask) });
});

app.post("/api/projects", requireAuth, requireAdmin, async (req, res) => {
  const {
    name,
    description = "",
    startDate = "",
    dueDate = "",
    status = "Planning",
    priority = "Medium",
    progress = 0,
    developerIds = [],
  } = req.body || {};

  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: "Project name is required." });
  }

  const validStatuses = ["Planning", "In Progress", "On Hold", "Completed"];
  const validPriorities = ["Low", "Medium", "High", "Urgent"];
  const safeStatus = validStatuses.includes(status) ? status : "Planning";
  const safePriority = validPriorities.includes(priority) ? priority : "Medium";
  const safeProgress = Math.max(0, Math.min(100, Number(progress) || 0));
  const code = await generateNextProjectCode();

  const createdId = await withTransaction(async (client) => {
    const result = await client.query(
      `INSERT INTO projects (code, name, description, start_date, due_date, status, priority, progress, is_sample)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE)
       RETURNING id`,
      [
        code,
        String(name).trim(),
        String(description).trim(),
        startDate || getTodayISO(),
        dueDate || "",
        safeStatus,
        safePriority,
        safeProgress,
      ]
    );
    const projectId = result.rows[0].id;

    if (Array.isArray(developerIds)) {
      for (const devId of developerIds) {
        const numericId = Number(devId);
        if (numericId > 0) {
          await client.query(
            `INSERT INTO project_assignments (project_id, developer_id)
             VALUES ($1, $2)
             ON CONFLICT (project_id, developer_id) DO NOTHING`,
            [projectId, numericId]
          );
          const devRes = await client.query(
            "SELECT user_id FROM developers WHERE id = $1",
            [numericId]
          );
          const dev = devRes.rows[0];
          if (dev?.user_id) {
            await createNotification(
              {
                userId: dev.user_id,
                targetRole: "Developer",
                type: "project_update",
                title: "Assigned to New Project",
                message: `You have been assigned to "${String(name).trim()}".`,
                relatedType: "project",
                relatedId: projectId,
              },
              client
            );
          }
        }
      }
    }

    return projectId;
  });

  const projRes = await query("SELECT * FROM projects WHERE id = $1", [
    createdId,
  ]);
  const [hydrated] = await hydrateProjects(projRes.rows);
  res.status(201).json(hydrated);
});

app.put("/api/projects/:id", requireAuth, requireAdmin, async (req, res) => {
  const projectId = Number(req.params.id);
  const existingRes = await query("SELECT * FROM projects WHERE id = $1", [
    projectId,
  ]);
  const existing = existingRes.rows[0];
  if (!existing) return res.status(404).json({ error: "Project not found." });

  const {
    name,
    description,
    startDate,
    dueDate,
    status,
    priority,
    progress,
    developerIds,
  } = req.body || {};

  if (name !== undefined && !String(name).trim()) {
    return res.status(400).json({ error: "Project name cannot be empty." });
  }

  const validStatuses = ["Planning", "In Progress", "On Hold", "Completed"];
  const validPriorities = ["Low", "Medium", "High", "Urgent"];

  const nextName = name !== undefined ? String(name).trim() : existing.name;
  const nextDesc =
    description !== undefined ? String(description).trim() : existing.description;
  const nextStart = startDate !== undefined ? startDate : existing.start_date;
  const nextDue = dueDate !== undefined ? dueDate : existing.due_date;
  const nextStatus = validStatuses.includes(status) ? status : existing.status;
  const nextPriority = validPriorities.includes(priority)
    ? priority
    : existing.priority;
  const nextProgress =
    progress !== undefined
      ? Math.max(0, Math.min(100, Number(progress) || 0))
      : existing.progress;

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE projects
       SET name = $1, description = $2, start_date = $3, due_date = $4, status = $5, priority = $6, progress = $7
       WHERE id = $8`,
      [
        nextName,
        nextDesc,
        nextStart,
        nextDue,
        nextStatus,
        nextPriority,
        nextProgress,
        projectId,
      ]
    );

    if (Array.isArray(developerIds)) {
      await client.query(
        "DELETE FROM project_assignments WHERE project_id = $1",
        [projectId]
      );
      for (const devId of developerIds) {
        const numericId = Number(devId);
        if (numericId > 0) {
          await client.query(
            `INSERT INTO project_assignments (project_id, developer_id)
             VALUES ($1, $2)
             ON CONFLICT (project_id, developer_id) DO NOTHING`,
            [projectId, numericId]
          );
        }
      }
    }

    await syncProjectProgress(projectId, client);
  });

  const updatedRes = await query("SELECT * FROM projects WHERE id = $1", [
    projectId,
  ]);
  const [hydrated] = await hydrateProjects(updatedRes.rows);
  res.json(hydrated);
});

app.delete("/api/projects/:id", requireAuth, requireAdmin, async (req, res) => {
  const projectId = Number(req.params.id);
  const existing = await query("SELECT id FROM projects WHERE id = $1", [
    projectId,
  ]);
  if (existing.rows.length === 0) {
    return res.status(404).json({ error: "Project not found." });
  }

  await query("DELETE FROM projects WHERE id = $1", [projectId]);
  res.json({ message: "Project deleted successfully." });
});

// TASKS ROUTES
app.get("/api/tasks", requireAuth, async (req, res) => {
  const {
    search = "",
    status = "All",
    priority = "All",
    projectId = "All",
    developerId = "All",
    source = "all",
  } = req.query;

  let tasksRes;
  if (req.user.role === "Developer") {
    const devId = req.developer?.id || -1;
    tasksRes = await query(
      `SELECT t.*, p.name AS project_name, p.code AS project_code,
              d.name AS assignee_name, d.email AS assignee_email, d.avatar_url AS assignee_avatar
       FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id
       LEFT JOIN developers d ON d.id = t.developer_id
       WHERE t.developer_id = $1
       ORDER BY t.id DESC`,
      [devId]
    );
  } else {
    tasksRes = await query(
      `SELECT t.*, p.name AS project_name, p.code AS project_code,
              d.name AS assignee_name, d.email AS assignee_email, d.avatar_url AS assignee_avatar
       FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id
       LEFT JOIN developers d ON d.id = t.developer_id
       ORDER BY t.id DESC`
    );
  }

  let hydrated = tasksRes.rows.map(hydrateTask);

  if (search) {
    const q = String(search).toLowerCase();
    hydrated = hydrated.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.projectName.toLowerCase().includes(q) ||
        t.assigneeName.toLowerCase().includes(q)
    );
  }
  if (status && status !== "All") {
    hydrated = hydrated.filter((t) => t.status === status);
  }
  if (priority && priority !== "All") {
    hydrated = hydrated.filter((t) => t.priority === priority);
  }
  if (projectId && projectId !== "All") {
    hydrated = hydrated.filter((t) => String(t.projectId) === String(projectId));
  }
  if (developerId && developerId !== "All" && req.user.role === "Admin") {
    hydrated = hydrated.filter(
      (t) => String(t.developerId) === String(developerId)
    );
  }
  if (source === "sample") {
    hydrated = hydrated.filter((t) => t.isSample);
  } else if (source === "real") {
    hydrated = hydrated.filter((t) => !t.isSample);
  }

  res.json(hydrated);
});

app.post("/api/tasks", requireAuth, requireAdmin, async (req, res) => {
  const {
    title,
    description = "",
    projectId = null,
    developerId = null,
    priority = "Medium",
    status = "To Do",
    dueDate = "",
  } = req.body || {};

  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: "Task title is required." });
  }

  const validStatuses = ["To Do", "In Progress", "Review", "Completed"];
  const validPriorities = ["Low", "Medium", "High", "Urgent"];
  const safeStatus = validStatuses.includes(status) ? status : "To Do";
  const safePriority = validPriorities.includes(priority) ? priority : "Medium";
  const projId = projectId ? Number(projectId) : null;
  const devId = developerId ? Number(developerId) : null;
  const completedAt =
    safeStatus === "Completed" ? new Date().toISOString() : null;

  const taskId = await withTransaction(async (client) => {
    const result = await client.query(
      `INSERT INTO tasks (title, description, project_id, developer_id, priority, status, due_date, is_sample, completed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE, $8)
       RETURNING id`,
      [
        String(title).trim(),
        String(description).trim(),
        projId,
        devId,
        safePriority,
        safeStatus,
        dueDate || "",
        completedAt,
      ]
    );
    const createdTaskId = result.rows[0].id;

    if (projId && devId) {
      await client.query(
        `INSERT INTO project_assignments (project_id, developer_id)
         VALUES ($1, $2)
         ON CONFLICT (project_id, developer_id) DO NOTHING`,
        [projId, devId]
      );
    }

    if (projId) {
      await syncProjectProgress(projId, client);
    }

    if (devId) {
      const devRes = await client.query(
        "SELECT user_id, name FROM developers WHERE id = $1",
        [devId]
      );
      const dev = devRes.rows[0];
      if (dev?.user_id) {
        await createNotification(
          {
            userId: dev.user_id,
            targetRole: "Developer",
            type: "task_assigned",
            title: "New Task Assigned",
            message: `You were assigned "${String(title).trim()}" (${safePriority} priority).`,
            relatedType: "task",
            relatedId: createdTaskId,
          },
          client
        );
      }
    }

    return createdTaskId;
  });

  const taskRes = await query(
    `SELECT t.*, p.name AS project_name, p.code AS project_code,
            d.name AS assignee_name, d.email AS assignee_email, d.avatar_url AS assignee_avatar
     FROM tasks t
     LEFT JOIN projects p ON p.id = t.project_id
     LEFT JOIN developers d ON d.id = t.developer_id
     WHERE t.id = $1`,
    [taskId]
  );

  res.status(201).json(hydrateTask(taskRes.rows[0]));
});

app.put("/api/tasks/:id", requireAuth, async (req, res) => {
  const taskId = Number(req.params.id);
  const existingRes = await query("SELECT * FROM tasks WHERE id = $1", [taskId]);
  const existing = existingRes.rows[0];
  if (!existing) return res.status(404).json({ error: "Task not found." });

  const validStatuses = ["To Do", "In Progress", "Review", "Completed"];
  const validPriorities = ["Low", "Medium", "High", "Urgent"];

  // Developers can ONLY update status of their own assigned tasks
  if (req.user.role === "Developer") {
    if (!req.developer || existing.developer_id !== req.developer.id) {
      return res
        .status(403)
        .json({ error: "You can only update tasks assigned to you." });
    }

    const { status } = req.body || {};
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: "Invalid task status." });
    }

    const completedAt =
      status === "Completed"
        ? existing.completed_at || new Date().toISOString()
        : null;

    await withTransaction(async (client) => {
      await client.query(
        "UPDATE tasks SET status = $1, completed_at = $2 WHERE id = $3",
        [status, completedAt, taskId]
      );
      if (existing.project_id) {
        await syncProjectProgress(existing.project_id, client);
      }
      if (status === "Completed" && existing.status !== "Completed") {
        const admins = await client.query(
          "SELECT id FROM users WHERE role = 'Admin'"
        );
        for (const admin of admins.rows) {
          await createNotification(
            {
              userId: admin.id,
              targetRole: "Admin",
              type: "task_completed",
              title: "Task Completed",
              message: `${req.developer.name} completed "${existing.title}".`,
              relatedType: "task",
              relatedId: taskId,
            },
            client
          );
        }
      }
    });

    const updatedRes = await query(
      `SELECT t.*, p.name AS project_name, p.code AS project_code,
              d.name AS assignee_name, d.email AS assignee_email, d.avatar_url AS assignee_avatar
       FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id
       LEFT JOIN developers d ON d.id = t.developer_id
       WHERE t.id = $1`,
      [taskId]
    );
    return res.json(hydrateTask(updatedRes.rows[0]));
  }

  // Admin full update
  const {
    title,
    description,
    projectId,
    developerId,
    priority,
    status,
    dueDate,
  } = req.body || {};

  if (title !== undefined && !String(title).trim()) {
    return res.status(400).json({ error: "Task title cannot be empty." });
  }

  const nextTitle = title !== undefined ? String(title).trim() : existing.title;
  const nextDesc =
    description !== undefined ? String(description).trim() : existing.description;
  const nextProjId =
    projectId !== undefined
      ? projectId
        ? Number(projectId)
        : null
      : existing.project_id;
  const nextDevId =
    developerId !== undefined
      ? developerId
        ? Number(developerId)
        : null
      : existing.developer_id;
  const nextPriority = validPriorities.includes(priority)
    ? priority
    : existing.priority;
  const nextStatus = validStatuses.includes(status) ? status : existing.status;
  const nextDue = dueDate !== undefined ? dueDate : existing.due_date;
  const nextCompletedAt =
    nextStatus === "Completed"
      ? existing.completed_at || new Date().toISOString()
      : null;

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE tasks
       SET title = $1, description = $2, project_id = $3, developer_id = $4, priority = $5, status = $6, due_date = $7, completed_at = $8
       WHERE id = $9`,
      [
        nextTitle,
        nextDesc,
        nextProjId,
        nextDevId,
        nextPriority,
        nextStatus,
        nextDue,
        nextCompletedAt,
        taskId,
      ]
    );

    if (nextProjId && nextDevId) {
      await client.query(
        `INSERT INTO project_assignments (project_id, developer_id)
         VALUES ($1, $2)
         ON CONFLICT (project_id, developer_id) DO NOTHING`,
        [nextProjId, nextDevId]
      );
    }

    if (existing.project_id) {
      await syncProjectProgress(existing.project_id, client);
    }
    if (nextProjId && nextProjId !== existing.project_id) {
      await syncProjectProgress(nextProjId, client);
    }

    if (nextDevId && nextDevId !== existing.developer_id) {
      const devRes = await client.query(
        "SELECT user_id FROM developers WHERE id = $1",
        [nextDevId]
      );
      const dev = devRes.rows[0];
      if (dev?.user_id) {
        await createNotification(
          {
            userId: dev.user_id,
            targetRole: "Developer",
            type: "task_assigned",
            title: "Task Assigned",
            message: `You were assigned "${nextTitle}".`,
            relatedType: "task",
            relatedId: taskId,
          },
          client
        );
      }
    }
  });

  const updatedRes = await query(
    `SELECT t.*, p.name AS project_name, p.code AS project_code,
            d.name AS assignee_name, d.email AS assignee_email, d.avatar_url AS assignee_avatar
     FROM tasks t
     LEFT JOIN projects p ON p.id = t.project_id
     LEFT JOIN developers d ON d.id = t.developer_id
     WHERE t.id = $1`,
    [taskId]
  );
  res.json(hydrateTask(updatedRes.rows[0]));
});

app.delete("/api/tasks/:id", requireAuth, requireAdmin, async (req, res) => {
  const taskId = Number(req.params.id);
  const existingRes = await query("SELECT * FROM tasks WHERE id = $1", [taskId]);
  const existing = existingRes.rows[0];
  if (!existing) return res.status(404).json({ error: "Task not found." });

  await query("DELETE FROM tasks WHERE id = $1", [taskId]);
  if (existing.project_id) {
    await syncProjectProgress(existing.project_id);
  }
  res.json({ message: "Task deleted successfully." });
});

// DEVELOPERS ROUTES (Admin only)
app.get("/api/developers", requireAuth, requireAdmin, async (req, res) => {
  const { search = "", status = "All", source = "all" } = req.query;
  const rowsRes = await query("SELECT * FROM developers ORDER BY id DESC");
  let hydrated = await hydrateDevelopers(rowsRes.rows);

  if (search) {
    const q = String(search).toLowerCase();
    hydrated = hydrated.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q) ||
        d.position.toLowerCase().includes(q) ||
        d.department.toLowerCase().includes(q)
    );
  }
  if (status && status !== "All") {
    hydrated = hydrated.filter((d) => d.status === status);
  }
  if (source === "sample") {
    hydrated = hydrated.filter((d) => d.isSample);
  } else if (source === "real") {
    hydrated = hydrated.filter((d) => !d.isSample);
  }

  res.json(hydrated);
});

app.get("/api/developers/:id", requireAuth, requireAdmin, async (req, res) => {
  const devId = Number(req.params.id);
  const devRes = await query("SELECT * FROM developers WHERE id = $1", [devId]);
  const devRow = devRes.rows[0];
  if (!devRow) return res.status(404).json({ error: "Developer not found." });

  const tasksRes = await query(
    `SELECT t.*, p.name AS project_name, p.code AS project_code,
            d.name AS assignee_name, d.email AS assignee_email, d.avatar_url AS assignee_avatar
     FROM tasks t
     LEFT JOIN projects p ON p.id = t.project_id
     LEFT JOIN developers d ON d.id = t.developer_id
     WHERE t.developer_id = $1
     ORDER BY t.id DESC`,
    [devId]
  );

  const [hydratedDev] = await hydrateDevelopers([devRow]);
  res.json({ ...hydratedDev, tasks: tasksRes.rows.map(hydrateTask) });
});

app.post("/api/developers", requireAuth, requireAdmin, async (req, res) => {
  const {
    name,
    email,
    position = "Software Developer",
    department = "Engineering",
    contact = "",
    avatarUrl = "",
    status = "Active",
    password = "",
    projectIds = [],
  } = req.body || {};

  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: "Developer name is required." });
  }
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return res
      .status(400)
      .json({ error: "Valid developer email is required." });
  }

  const existingDev = await query(
    "SELECT id FROM developers WHERE lower(email) = lower($1)",
    [normalizedEmail]
  );
  if (existingDev.rows.length > 0) {
    return res
      .status(409)
      .json({ error: "A developer with this email already exists." });
  }

  const validStatuses = ["Active", "Inactive", "On Leave"];
  const safeStatus = validStatuses.includes(status) ? status : "Active";

  const devId = await withTransaction(async (client) => {
    let userRes = await client.query(
      "SELECT id FROM users WHERE lower(email) = lower($1)",
      [normalizedEmail]
    );
    let userId = userRes.rows[0]?.id;

    if (!userId) {
      const initialPass =
        password && String(password).length >= 6 ? String(password) : "dev123";
      const userInsert = await client.query(
        `INSERT INTO users (name, email, password_hash, role, avatar_url)
         VALUES ($1, $2, $3, 'Developer', $4)
         RETURNING id`,
        [
          String(name).trim(),
          normalizedEmail,
          hashPassword(initialPass),
          String(avatarUrl),
        ]
      );
      userId = userInsert.rows[0].id;
    }

    const devInsert = await client.query(
      `INSERT INTO developers (user_id, name, email, position, department, contact, avatar_url, status, is_sample)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE)
       RETURNING id`,
      [
        userId,
        String(name).trim(),
        normalizedEmail,
        String(position).trim(),
        String(department).trim(),
        String(contact).trim(),
        String(avatarUrl),
        safeStatus,
      ]
    );

    const newDevId = devInsert.rows[0].id;

    if (Array.isArray(projectIds)) {
      for (const pid of projectIds) {
        if (Number(pid) > 0) {
          await client.query(
            `INSERT INTO project_assignments (project_id, developer_id)
             VALUES ($1, $2)
             ON CONFLICT (project_id, developer_id) DO NOTHING`,
            [Number(pid), newDevId]
          );
        }
      }
    }

    return newDevId;
  });

  const createdRes = await query("SELECT * FROM developers WHERE id = $1", [
    devId,
  ]);
  const [hydrated] = await hydrateDevelopers(createdRes.rows);
  res.status(201).json(hydrated);
});

app.put("/api/developers/:id", requireAuth, requireAdmin, async (req, res) => {
  const devId = Number(req.params.id);
  const existingRes = await query("SELECT * FROM developers WHERE id = $1", [
    devId,
  ]);
  const existing = existingRes.rows[0];
  if (!existing) return res.status(404).json({ error: "Developer not found." });

  const {
    name,
    email,
    position,
    department,
    contact,
    avatarUrl,
    status,
    projectIds,
  } = req.body || {};

  const nextName = name !== undefined ? String(name).trim() : existing.name;
  const nextEmail =
    email !== undefined ? String(email).trim().toLowerCase() : existing.email;
  const nextPosition =
    position !== undefined ? String(position).trim() : existing.position;
  const nextDepartment =
    department !== undefined ? String(department).trim() : existing.department;
  const nextContact =
    contact !== undefined ? String(contact).trim() : existing.contact;
  const nextAvatar =
    avatarUrl !== undefined ? String(avatarUrl) : existing.avatar_url;
  const validStatuses = ["Active", "Inactive", "On Leave"];
  const nextStatus = validStatuses.includes(status) ? status : existing.status;

  if (!nextName || !nextEmail) {
    return res.status(400).json({ error: "Name and email cannot be empty." });
  }

  const emailConflict = await query(
    "SELECT id FROM developers WHERE lower(email) = lower($1) AND id != $2",
    [nextEmail, devId]
  );
  if (emailConflict.rows.length > 0) {
    return res
      .status(409)
      .json({ error: "Another developer already uses this email." });
  }

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE developers
       SET name = $1, email = $2, position = $3, department = $4, contact = $5, avatar_url = $6, status = $7
       WHERE id = $8`,
      [
        nextName,
        nextEmail,
        nextPosition,
        nextDepartment,
        nextContact,
        nextAvatar,
        nextStatus,
        devId,
      ]
    );

    if (existing.user_id) {
      await client.query(
        "UPDATE users SET name = $1, email = $2, avatar_url = $3 WHERE id = $4",
        [nextName, nextEmail, nextAvatar, existing.user_id]
      );
    }

    if (Array.isArray(projectIds)) {
      await client.query(
        "DELETE FROM project_assignments WHERE developer_id = $1",
        [devId]
      );
      for (const pid of projectIds) {
        if (Number(pid) > 0) {
          await client.query(
            `INSERT INTO project_assignments (project_id, developer_id)
             VALUES ($1, $2)
             ON CONFLICT (project_id, developer_id) DO NOTHING`,
            [Number(pid), devId]
          );
        }
      }
    }
  });

  const updatedRes = await query("SELECT * FROM developers WHERE id = $1", [
    devId,
  ]);
  const [hydrated] = await hydrateDevelopers(updatedRes.rows);
  res.json(hydrated);
});

app.delete("/api/developers/:id", requireAuth, requireAdmin, async (req, res) => {
  const devId = Number(req.params.id);
  const existingRes = await query("SELECT * FROM developers WHERE id = $1", [
    devId,
  ]);
  const existing = existingRes.rows[0];
  if (!existing) return res.status(404).json({ error: "Developer not found." });

  await withTransaction(async (client) => {
    await client.query("DELETE FROM developers WHERE id = $1", [devId]);
    if (existing.user_id) {
      await client.query(
        "DELETE FROM users WHERE id = $1 AND role = 'Developer'",
        [existing.user_id]
      );
    }
  });

  res.json({ message: "Developer removed successfully." });
});

// REPORTS ROUTE (Admin only)
app.get("/api/reports", requireAuth, requireAdmin, async (req, res) => {
  const {
    startDate = "",
    endDate = "",
    projectId = "All",
    developerId = "All",
  } = req.query;
  const today = getTodayISO();

  const [projRes, taskRes, devRes] = await Promise.all([
    query("SELECT * FROM projects ORDER BY id DESC"),
    query(
      `SELECT t.*, p.name AS project_name, p.code AS project_code,
              d.name AS assignee_name, d.email AS assignee_email, d.avatar_url AS assignee_avatar
       FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id
       LEFT JOIN developers d ON d.id = t.developer_id
       ORDER BY t.id DESC`
    ),
    query("SELECT * FROM developers ORDER BY name ASC"),
  ]);

  let projects = await hydrateProjects(projRes.rows);
  let tasks = taskRes.rows.map(hydrateTask);
  let developers = await hydrateDevelopers(devRes.rows);

  if (projectId && projectId !== "All") {
    projects = projects.filter((p) => String(p.id) === String(projectId));
    tasks = tasks.filter((t) => String(t.projectId) === String(projectId));
  }

  if (developerId && developerId !== "All") {
    const devNumeric = Number(developerId);
    tasks = tasks.filter((t) => t.developerId === devNumeric);
    projects = projects.filter((p) => p.developerIds.includes(devNumeric));
    developers = developers.filter((d) => d.id === devNumeric);
  }

  if (startDate) {
    tasks = tasks.filter((t) => {
      const ref = t.dueDate || (t.createdAt || "").slice(0, 10);
      return !ref || ref >= startDate;
    });
  }

  if (endDate) {
    tasks = tasks.filter((t) => {
      const ref = t.dueDate || (t.createdAt || "").slice(0, 10);
      return !ref || ref <= endDate;
    });
  }

  const totalProjects = projects.length;
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === "Completed").length;
  const pendingTasks = totalTasks - completedTasks;
  const overdueTasks = tasks.filter(
    (t) => t.status !== "Completed" && t.dueDate && t.dueDate < today
  );
  const completionRate = totalTasks
    ? Math.round((completedTasks / totalTasks) * 100)
    : 0;
  const avgProjectProgress = totalProjects
    ? Math.round(
        projects.reduce((s, p) => s + p.progress, 0) / totalProjects
      )
    : 0;

  const projectStatusReport = [
    {
      name: "Completed",
      count: projects.filter((p) => p.status === "Completed").length,
      color: "#10b981",
    },
    {
      name: "In Progress",
      count: projects.filter((p) => p.status === "In Progress").length,
      color: "#3b82f6",
    },
    {
      name: "Planning",
      count: projects.filter((p) => p.status === "Planning").length,
      color: "#8b5cf6",
    },
    {
      name: "On Hold",
      count: projects.filter((p) => p.status === "On Hold").length,
      color: "#f59e0b",
    },
  ];

  const taskCompletionReport = [
    {
      name: "To Do",
      count: tasks.filter((t) => t.status === "To Do").length,
      color: "#f59e0b",
    },
    {
      name: "In Progress",
      count: tasks.filter((t) => t.status === "In Progress").length,
      color: "#3b82f6",
    },
    {
      name: "Review",
      count: tasks.filter((t) => t.status === "Review").length,
      color: "#8b5cf6",
    },
    { name: "Completed", count: completedTasks, color: "#10b981" },
  ];

  const developerPerformanceReport = developers.map((dev) => {
    const devTasks = tasks.filter((t) => t.developerId === dev.id);
    const done = devTasks.filter((t) => t.status === "Completed").length;
    const overdue = devTasks.filter(
      (t) => t.status !== "Completed" && t.dueDate && t.dueDate < today
    ).length;
    const rate = devTasks.length
      ? Math.round((done / devTasks.length) * 100)
      : 0;
    return {
      id: dev.id,
      name: dev.name,
      position: dev.position,
      department: dev.department,
      assigned: devTasks.length,
      completed: done,
      pending: devTasks.length - done,
      overdue,
      completionRate: rate,
    };
  });

  const projectProgressReport = projects.map((p) => {
    const pTasks = tasks.filter((t) => t.projectId === p.id);
    const pDone = pTasks.filter((t) => t.status === "Completed").length;
    return {
      id: p.id,
      code: p.code,
      name: p.name,
      status: p.status,
      priority: p.priority,
      dueDate: p.dueDate,
      totalTasks: pTasks.length,
      completedTasks: pDone,
      progress: pTasks.length
        ? Math.round((pDone / pTasks.length) * 100)
        : p.progress,
    };
  });

  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const now = new Date();
  const monthlyActivityReport = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    monthlyActivityReport.push({
      month: monthNames[d.getMonth()],
      projectsCreated: projects.filter((p) =>
        (p.startDate || p.createdAt || "").startsWith(key)
      ).length,
      tasksCreated: tasks.filter((t) => (t.createdAt || "").startsWith(key))
        .length,
      tasksCompleted: tasks.filter((t) =>
        (t.completedAt || "").startsWith(key)
      ).length,
    });
  }

  res.json({
    summary: {
      totalProjects,
      totalTasks,
      completedTasks,
      pendingTasks,
      overdueCount: overdueTasks.length,
      completionRate,
      avgProjectProgress,
    },
    projectStatusReport,
    taskCompletionReport,
    developerPerformanceReport,
    projectProgressReport,
    overdueTasksReport: overdueTasks,
    monthlyActivityReport,
  });
});

// NOTIFICATIONS ROUTES
app.get("/api/notifications", requireAuth, async (req, res) => {
  await syncDynamicDeadlineNotifications(req.user, req.developer);

  const rowsRes = await query(
    `SELECT * FROM notifications
     WHERE user_id = $1 OR (user_id IS NULL AND target_role = $2)
     ORDER BY is_read ASC, id DESC
     LIMIT 50`,
    [req.user.id, req.user.role]
  );

  const notifications = rowsRes.rows.map((n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    message: n.message,
    isRead: Boolean(n.is_read),
    relatedType: n.related_type,
    relatedId: n.related_id,
    isSample: Boolean(n.is_sample),
    createdAt: toIsoString(n.created_at),
  }));

  res.json({
    notifications,
    unreadCount: notifications.filter((n) => !n.isRead).length,
  });
});

app.patch("/api/notifications/:id/read", requireAuth, async (req, res) => {
  const notifId = Number(req.params.id);
  const existingRes = await query("SELECT * FROM notifications WHERE id = $1", [
    notifId,
  ]);
  const existing = existingRes.rows[0];
  if (!existing) {
    return res.status(404).json({ error: "Notification not found." });
  }

  if (existing.user_id !== null && existing.user_id !== req.user.id) {
    return res
      .status(403)
      .json({ error: "Not authorized to modify this notification." });
  }

  await query("UPDATE notifications SET is_read = TRUE WHERE id = $1", [
    notifId,
  ]);
  res.json({ message: "Notification marked as read." });
});

app.post("/api/notifications/read-all", requireAuth, async (req, res) => {
  await query(
    `UPDATE notifications SET is_read = TRUE
     WHERE user_id = $1 OR (user_id IS NULL AND target_role = $2)`,
    [req.user.id, req.user.role]
  );
  res.json({ message: "All notifications marked as read." });
});

app.delete("/api/notifications/:id", requireAuth, async (req, res) => {
  const notifId = Number(req.params.id);
  const existingRes = await query("SELECT * FROM notifications WHERE id = $1", [
    notifId,
  ]);
  const existing = existingRes.rows[0];
  if (!existing) {
    return res.status(404).json({ error: "Notification not found." });
  }

  if (existing.user_id !== null && existing.user_id !== req.user.id) {
    return res
      .status(403)
      .json({ error: "Not authorized to delete this notification." });
  }

  await query("DELETE FROM notifications WHERE id = $1", [notifId]);
  res.json({ message: "Notification removed." });
});

// SETTINGS ROUTES
app.get("/api/settings", requireAuth, async (req, res) => {
  const settings = await getSettingsObject();
  res.json({
    ...settings,
    themePreference:
      req.user.themePreference || settings.themePreference || "light",
  });
});

app.put("/api/settings", requireAuth, requireAdmin, async (req, res) => {
  const allowedKeys = [
    "workspaceName",
    "description",
    "defaultTaskPriority",
    "taskNotifications",
    "projectUpdates",
    "deadlineAlerts",
    "overdueAlerts",
    "weeklyReports",
    "themePreference",
  ];

  await withTransaction(async (client) => {
    for (const key of allowedKeys) {
      if (req.body && req.body[key] !== undefined) {
        await client.query(
          `INSERT INTO settings (key, value, updated_at)
           VALUES ($1, $2, NOW())
           ON CONFLICT(key) DO UPDATE SET
             value = EXCLUDED.value,
             updated_at = NOW()`,
          [key, JSON.stringify(req.body[key])]
        );
      }
    }
    if (req.body?.themePreference) {
      await client.query(
        "UPDATE users SET theme_preference = $1 WHERE id = $2",
        [req.body.themePreference, req.user.id]
      );
    }
  });

  const updated = await getSettingsObject();
  res.json({
    ...updated,
    message: "Settings saved successfully.",
  });
});

app.post("/api/settings/sample-data", requireAuth, requireAdmin, async (req, res) => {
  const { action } = req.body || {};

  if (action === "clear") {
    await withTransaction(async (client) => {
      await client.query("DELETE FROM notifications WHERE is_sample = TRUE");
      await client.query("DELETE FROM tasks WHERE is_sample = TRUE");
      await client.query("DELETE FROM projects WHERE is_sample = TRUE");
      const devUsers = await client.query(
        "SELECT user_id FROM developers WHERE is_sample = TRUE AND user_id IS NOT NULL"
      );
      await client.query("DELETE FROM developers WHERE is_sample = TRUE");
      for (const row of devUsers.rows) {
        await client.query(
          "DELETE FROM users WHERE id = $1 AND role = 'Developer'",
          [row.user_id]
        );
      }
    });
    return res.json({
      message: "Sample demonstration data cleared. Real user data preserved.",
    });
  }

  if (action === "restore") {
    await seedSettings();
    await seedDatabase();
    return res.json({
      message: "Sample demonstration data verified/restored.",
    });
  }

  res.status(400).json({ error: "Invalid sample-data action." });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("Unhandled API error:", err);
  res.status(500).json({ error: "Internal server error. Please try again." });
});

async function startServer() {
  await initSchema();
  await seedDatabase();
  app.listen(PORT, () => {
    console.log(
      `WorkSync backend running at http://localhost:${PORT} (PostgreSQL)`
    );
  });
}

startServer().catch((err) => {
  console.error("Failed to initialize WorkSync PostgreSQL backend:", err);
  process.exit(1);
});
