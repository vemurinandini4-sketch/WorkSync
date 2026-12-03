const fs = require("fs");
const path = require("path");
const { query, withTransaction } = require("./db");
const { hashPassword } = require("./auth");

async function syncProjectProgress(projectId, runner = { query }) {
  if (!projectId) return;
  const statsRes = await runner.query(
    `SELECT
      COUNT(*)::int AS total,
      SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END)::int AS completed
    FROM tasks
    WHERE project_id = $1`,
    [projectId]
  );
  const stats = statsRes.rows[0];

  if (stats && stats.total > 0) {
    const progress = Math.round((stats.completed / stats.total) * 100);
    await runner.query("UPDATE projects SET progress = $1 WHERE id = $2", [
      progress,
      projectId,
    ]);
  }
}

async function seedSettings() {
  const defaults = {
    workspaceName: "WorkSync Workspace",
    description:
      "Unified engineering and product delivery workspace for managing sprints, tasks, and team progress.",
    defaultTaskPriority: "Medium",
    taskNotifications: true,
    projectUpdates: true,
    deadlineAlerts: true,
    overdueAlerts: true,
    weeklyReports: false,
    themePreference: "light",
  };

  for (const [key, value] of Object.entries(defaults)) {
    await query(
      `INSERT INTO settings (key, value)
       VALUES ($1, $2)
       ON CONFLICT(key) DO NOTHING`,
      [key, JSON.stringify(value)]
    );
  }
}

async function migrateExistingSqliteDevelopers() {
  const sqlitePath = path.join(__dirname, "worksync.db");
  if (!fs.existsSync(sqlitePath)) return;

  try {
    const Database = require("better-sqlite3");
    const sqlite = new Database(sqlitePath, { readonly: true });
    const hasDevs = sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='developers'"
      )
      .get();
    if (!hasDevs) {
      sqlite.close();
      return;
    }
    const realDevs = sqlite
      .prepare("SELECT * FROM developers WHERE is_sample = 0")
      .all();
    sqlite.close();

    for (const dev of realDevs) {
      const exists = await query(
        "SELECT id FROM developers WHERE lower(email) = lower($1)",
        [dev.email]
      );
      if (exists.rows.length === 0) {
        await query(
          `INSERT INTO developers (name, email, position, department, contact, avatar_url, status, is_sample)
           VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE)`,
          [
            dev.name,
            dev.email,
            dev.position || "Developer",
            dev.department || "Engineering",
            dev.contact || "",
            dev.avatar_url || "",
            dev.status || "Active",
          ]
        );
      }
    }
  } catch {
    // Ignore optional local SQLite migration errors
  }
}

async function seedDatabase() {
  await seedSettings();

  // Ensure default Admin exists
  const existingAdmin = await query(
    "SELECT id FROM users WHERE lower(email) = lower($1)",
    ["admin@worksync.com"]
  );

  let adminId = existingAdmin.rows[0]?.id;
  if (!adminId) {
    const res = await query(
      `INSERT INTO users (name, email, password_hash, role, theme_preference)
       VALUES ($1, $2, $3, 'Admin', 'light')
       RETURNING id`,
      ["Workspace Admin", "admin@worksync.com", hashPassword("admin123")]
    );
    adminId = res.rows[0].id;
  }

  // Check if sample dataset is incomplete (e.g., interrupted network during seed)
  const projCountRes = await query("SELECT COUNT(*)::int AS count FROM projects");
  const taskCountRes = await query("SELECT COUNT(*)::int AS count FROM tasks");
  if (projCountRes.rows[0].count > 0 && taskCountRes.rows[0].count > 0) {
    return;
  }

  await withTransaction(async (client) => {
    // Clean any partial interrupted sample rows before atomic re-seed
    if (projCountRes.rows[0].count > 0 && taskCountRes.rows[0].count === 0) {
      await client.query("DELETE FROM notifications WHERE is_sample = TRUE");
      await client.query("DELETE FROM projects WHERE is_sample = TRUE");
      await client.query("DELETE FROM developers WHERE is_sample = TRUE");
    }

  const sampleDevelopers = [
    {
      name: "Sarah Johnson",
      email: "sarah@worksync.com",
      position: "Frontend Lead",
      department: "Product Engineering",
      contact: "+1 (555) 201-4821",
      status: "Active",
    },
    {
      name: "Mike Chen",
      email: "mike@worksync.com",
      position: "Full Stack Developer",
      department: "Platform Engineering",
      contact: "+1 (555) 201-4822",
      status: "Active",
    },
    {
      name: "David Kim",
      email: "david@worksync.com",
      position: "Backend Architect",
      department: "Cloud & APIs",
      contact: "+1 (555) 201-4823",
      status: "Active",
    },
    {
      name: "Alex Morgan",
      email: "alex@worksync.com",
      position: "UI/UX Designer",
      department: "Design Systems",
      contact: "+1 (555) 201-4824",
      status: "Active",
    },
    {
      name: "Priya Patel",
      email: "priya@worksync.com",
      position: "ML & Data Engineer",
      department: "AI Solutions",
      contact: "+1 (555) 201-4825",
      status: "Active",
    },
    {
      name: "Jordan Lee",
      email: "jordan@worksync.com",
      position: "QA & DevOps Engineer",
      department: "Quality Assurance",
      contact: "+1 (555) 201-4826",
      status: "Active",
    },
  ];

  const devIdByName = {};
  const userIdByName = {};

  for (const dev of sampleDevelopers) {
    let userRes = await client.query(
      "SELECT id FROM users WHERE lower(email) = lower($1)",
      [dev.email]
    );
    let userId = userRes.rows[0]?.id;
    if (!userId) {
      const ins = await client.query(
        `INSERT INTO users (name, email, password_hash, role, theme_preference)
         VALUES ($1, $2, $3, 'Developer', 'light')
         RETURNING id`,
        [dev.name, dev.email, hashPassword("dev123")]
      );
      userId = ins.rows[0].id;
    }
    userIdByName[dev.name] = userId;

    let devRes = await client.query(
      "SELECT id FROM developers WHERE lower(email) = lower($1)",
      [dev.email]
    );
    let devId = devRes.rows[0]?.id;
    if (!devId) {
      const insDev = await client.query(
        `INSERT INTO developers (user_id, name, email, position, department, contact, status, is_sample)
         VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
         RETURNING id`,
        [
          userId,
          dev.name,
          dev.email,
          dev.position,
          dev.department,
          dev.contact,
          dev.status,
        ]
      );
      devId = insDev.rows[0].id;
    }
    devIdByName[dev.name] = devId;
  }

  const sampleProjects = [
    {
      code: "PRJ-101",
      name: "Website Redesign",
      description:
        "Modernize corporate marketing site, landing pages, accessibility, and Core Web Vitals.",
      start_date: "2026-07-10",
      due_date: "2026-12-18",
      status: "In Progress",
      priority: "High",
      created_at: "2026-07-10T09:30:00Z",
      team: ["Sarah Johnson", "Alex Morgan", "Jordan Lee"],
    },
    {
      code: "PRJ-102",
      name: "Mobile App Development",
      description:
        "Cross-platform iOS and Android client with offline sync and push notifications.",
      start_date: "2026-08-05",
      due_date: "2026-12-28",
      status: "In Progress",
      priority: "Urgent",
      created_at: "2026-08-05T10:15:00Z",
      team: ["Mike Chen", "Sarah Johnson", "David Kim"],
    },
    {
      code: "PRJ-103",
      name: "E-Commerce Platform",
      description:
        "Multi-vendor storefront with catalog search, cart checkout, and order tracking.",
      start_date: "2026-08-20",
      due_date: "2027-01-12",
      status: "In Progress",
      priority: "High",
      created_at: "2026-08-20T11:00:00Z",
      team: ["Sarah Johnson", "David Kim", "Mike Chen"],
    },
    {
      code: "PRJ-104",
      name: "Employee Management System",
      description:
        "Internal HR directory, leave requests, onboarding workflows, and payroll exports.",
      start_date: "2026-07-22",
      due_date: "2026-11-20",
      status: "Completed",
      priority: "Medium",
      created_at: "2026-07-22T14:20:00Z",
      team: ["David Kim", "Jordan Lee"],
    },
    {
      code: "PRJ-105",
      name: "CRM Dashboard",
      description:
        "Sales pipeline visualization, lead scoring analytics, and customer interaction logs.",
      start_date: "2026-09-12",
      due_date: "2026-12-22",
      status: "In Progress",
      priority: "High",
      created_at: "2026-09-12T09:00:00Z",
      team: ["Mike Chen", "Alex Morgan", "Priya Patel"],
    },
    {
      code: "PRJ-106",
      name: "Online Learning Portal",
      description:
        "Interactive video courses, quizzes, student progress tracking, and certificates.",
      start_date: "2026-11-01",
      due_date: "2027-02-10",
      status: "Planning",
      priority: "Medium",
      created_at: "2026-11-01T10:00:00Z",
      team: ["Alex Morgan", "Sarah Johnson"],
    },
    {
      code: "PRJ-107",
      name: "Inventory Management System",
      description:
        "Real-time warehouse stock alerts, barcode scanning, and supplier purchase orders.",
      start_date: "2026-10-04",
      due_date: "2026-12-30",
      status: "In Progress",
      priority: "Medium",
      created_at: "2026-10-04T13:45:00Z",
      team: ["David Kim", "Jordan Lee", "Mike Chen"],
    },
    {
      code: "PRJ-108",
      name: "AI Chatbot Integration",
      description:
        "Context-aware customer support assistant with ticket escalation and knowledge base RAG.",
      start_date: "2026-11-18",
      due_date: "2027-01-25",
      status: "Planning",
      priority: "Urgent",
      created_at: "2026-11-18T15:10:00Z",
      team: ["Priya Patel", "David Kim", "Sarah Johnson"],
    },
    {
      code: "PRJ-109",
      name: "Marketing Campaign Management",
      description:
        "Campaign scheduler, UTM attribution analytics, and social media asset library.",
      start_date: "2026-09-01",
      due_date: "2026-11-25",
      status: "Completed",
      priority: "Low",
      created_at: "2026-09-01T08:40:00Z",
      team: ["Alex Morgan", "Jordan Lee"],
    },
  ];

  const projectIdByName = {};

  for (const proj of sampleProjects) {
    const res = await client.query(
      `INSERT INTO projects (code, name, description, start_date, due_date, status, priority, progress, is_sample, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 0, TRUE, $8)
       RETURNING id`,
      [
        proj.code,
        proj.name,
        proj.description,
        proj.start_date,
        proj.due_date,
        proj.status,
        proj.priority,
        proj.created_at,
      ]
    );
    const projectId = res.rows[0].id;
    projectIdByName[proj.name] = projectId;

    for (const devName of proj.team) {
      if (devIdByName[devName]) {
        await client.query(
          `INSERT INTO project_assignments (project_id, developer_id)
           VALUES ($1, $2)
           ON CONFLICT (project_id, developer_id) DO NOTHING`,
          [projectId, devIdByName[devName]]
        );
      }
    }
  }

  const sampleTasks = [
    {
      title: "Design new brand hero & navigation layout",
      description:
        "Create responsive Figma specs and CSS tokens for top navigation and hero.",
      project: "Website Redesign",
      assignee: "Alex Morgan",
      priority: "High",
      status: "Completed",
      due_date: "2026-10-15",
      created_at: "2026-09-20T10:00:00Z",
      completed_at: "2026-10-14T16:30:00Z",
    },
    {
      title: "Implement responsive landing page components",
      description:
        "Build accessible React sections with semantic HTML and mobile breakpoints.",
      project: "Website Redesign",
      assignee: "Sarah Johnson",
      priority: "High",
      status: "Completed",
      due_date: "2026-11-12",
      created_at: "2026-10-18T09:15:00Z",
      completed_at: "2026-11-10T14:20:00Z",
    },
    {
      title: "Optimize image assets and Lighthouse score",
      description:
        "Compress hero media and defer non-critical scripts for sub-1.5s LCP.",
      project: "Website Redesign",
      assignee: "Jordan Lee",
      priority: "Medium",
      status: "Completed",
      due_date: "2026-11-28",
      created_at: "2026-11-12T11:00:00Z",
      completed_at: "2026-11-27T17:00:00Z",
    },
    {
      title: "Final cross-browser QA & accessibility check",
      description:
        "Verify keyboard tab flow, contrast ratios, and Safari/Chrome rendering.",
      project: "Website Redesign",
      assignee: "Sarah Johnson",
      priority: "Medium",
      status: "Review",
      due_date: "2026-12-08",
      created_at: "2026-11-29T10:00:00Z",
      completed_at: null,
    },
    {
      title: "Setup push notification service & device tokens",
      description: "Configure FCM and APNs payload handling for task alerts.",
      project: "Mobile App Development",
      assignee: "David Kim",
      priority: "High",
      status: "Completed",
      due_date: "2026-11-18",
      created_at: "2026-10-25T09:00:00Z",
      completed_at: "2026-11-17T15:40:00Z",
    },
    {
      title: "Fix login biometric token refresh bug",
      description:
        "Resolve intermittent 401 on cold app resume when token nears expiry.",
      project: "Mobile App Development",
      assignee: "Mike Chen",
      priority: "Urgent",
      status: "In Progress",
      due_date: "2026-12-01",
      created_at: "2026-11-20T12:00:00Z",
      completed_at: null,
    },
    {
      title: "Build offline SQLite task cache sync",
      description: "Queue status updates offline and reconcile on reconnect.",
      project: "Mobile App Development",
      assignee: "Mike Chen",
      priority: "High",
      status: "In Progress",
      due_date: "2026-12-09",
      created_at: "2026-11-25T09:30:00Z",
      completed_at: null,
    },
    {
      title: "Design mobile sprint board swipe gestures",
      description:
        "Add smooth card drag and column quick-switch UI for small screens.",
      project: "Mobile App Development",
      assignee: "Sarah Johnson",
      priority: "Medium",
      status: "To Do",
      due_date: "2026-12-20",
      created_at: "2026-11-30T14:00:00Z",
      completed_at: null,
    },
    {
      title: "Build product catalog search & faceted filters",
      description:
        "Implement debounced search, category filters, and price sorting.",
      project: "E-Commerce Platform",
      assignee: "Sarah Johnson",
      priority: "High",
      status: "Completed",
      due_date: "2026-11-15",
      created_at: "2026-10-10T10:00:00Z",
      completed_at: "2026-11-14T18:10:00Z",
    },
    {
      title: "Implement Stripe payment webhook verification",
      description:
        "Verify HMAC signatures and update order fulfillment state idempotently.",
      project: "E-Commerce Platform",
      assignee: "David Kim",
      priority: "Urgent",
      status: "Completed",
      due_date: "2026-11-29",
      created_at: "2026-11-05T11:20:00Z",
      completed_at: "2026-11-28T19:00:00Z",
    },
    {
      title: "Design checkout address & promo code drawer",
      description:
        "Add inline validation and real-time subtotal recalculation.",
      project: "E-Commerce Platform",
      assignee: "Sarah Johnson",
      priority: "High",
      status: "In Progress",
      due_date: "2026-12-06",
      created_at: "2026-11-26T10:15:00Z",
      completed_at: null,
    },
    {
      title: "Create vendor payout summary export",
      description: "Generate monthly CSV settlement statements per merchant.",
      project: "E-Commerce Platform",
      assignee: "Mike Chen",
      priority: "Medium",
      status: "To Do",
      due_date: "2026-12-27",
      created_at: "2026-12-01T09:00:00Z",
      completed_at: null,
    },
    {
      title: "Create employee directory & department filters",
      description: "Build searchable staff roster with role and team badges.",
      project: "Employee Management System",
      assignee: "David Kim",
      priority: "Medium",
      status: "Completed",
      due_date: "2026-09-25",
      created_at: "2026-08-28T09:00:00Z",
      completed_at: "2026-09-24T17:20:00Z",
    },
    {
      title: "Implement leave approval workflow",
      description: "Manager approval emails and team calendar conflict warnings.",
      project: "Employee Management System",
      assignee: "David Kim",
      priority: "High",
      status: "Completed",
      due_date: "2026-10-20",
      created_at: "2026-10-01T10:30:00Z",
      completed_at: "2026-10-19T16:00:00Z",
    },
    {
      title: "Deploy HR audit log & automated backups",
      description: "Run nightly SQLite snapshots and automated integration tests.",
      project: "Employee Management System",
      assignee: "Jordan Lee",
      priority: "Low",
      status: "Completed",
      due_date: "2026-11-18",
      created_at: "2026-11-01T11:00:00Z",
      completed_at: "2026-11-16T14:45:00Z",
    },
    {
      title: "Build sales funnel conversion chart",
      description: "Interactive Recharts funnel & monthly revenue trend line.",
      project: "CRM Dashboard",
      assignee: "Alex Morgan",
      priority: "High",
      status: "Completed",
      due_date: "2026-11-22",
      created_at: "2026-10-28T09:00:00Z",
      completed_at: "2026-11-21T15:15:00Z",
    },
    {
      title: "Lead scoring prediction API endpoint",
      description: "Expose weighted activity score endpoint with caching.",
      project: "CRM Dashboard",
      assignee: "Priya Patel",
      priority: "High",
      status: "Review",
      due_date: "2026-12-05",
      created_at: "2026-11-22T10:00:00Z",
      completed_at: null,
    },
    {
      title: "Customer timeline activity feed",
      description:
        "Display calls, emails, and deal stage transitions chronologically.",
      project: "CRM Dashboard",
      assignee: "Mike Chen",
      priority: "Medium",
      status: "In Progress",
      due_date: "2026-12-14",
      created_at: "2026-11-27T13:20:00Z",
      completed_at: null,
    },
    {
      title: "Import CSV contacts with duplicate merge",
      description: "Preview matched emails before bulk upsert into CRM tables.",
      project: "CRM Dashboard",
      assignee: "Mike Chen",
      priority: "Medium",
      status: "To Do",
      due_date: "2026-12-21",
      created_at: "2026-12-01T11:00:00Z",
      completed_at: null,
    },
    {
      title: "Wireframe course curriculum & quiz player",
      description:
        "Design distraction-free lesson sidebar and progress stepper.",
      project: "Online Learning Portal",
      assignee: "Alex Morgan",
      priority: "Medium",
      status: "In Progress",
      due_date: "2026-12-16",
      created_at: "2026-11-15T10:00:00Z",
      completed_at: null,
    },
    {
      title: "Implement adaptive video streaming player",
      description: "Support playback speed, captions, and chapter bookmarks.",
      project: "Online Learning Portal",
      assignee: "Sarah Johnson",
      priority: "Medium",
      status: "To Do",
      due_date: "2027-01-10",
      created_at: "2026-11-28T09:30:00Z",
      completed_at: null,
    },
    {
      title: "PDF certificate generator service",
      description: "Issue verifiable completion certificates with unique IDs.",
      project: "Online Learning Portal",
      assignee: "Sarah Johnson",
      priority: "Low",
      status: "To Do",
      due_date: "2027-01-28",
      created_at: "2026-12-02T10:00:00Z",
      completed_at: null,
    },
    {
      title: "Low-stock threshold alert scheduler",
      description:
        "Trigger daily notifications when SKU quantity falls below reorder point.",
      project: "Inventory Management System",
      assignee: "David Kim",
      priority: "High",
      status: "Completed",
      due_date: "2026-11-26",
      created_at: "2026-11-02T09:00:00Z",
      completed_at: "2026-11-25T18:00:00Z",
    },
    {
      title: "Barcode scanner input & batch stock-in",
      description:
        "Support USB/camera barcode entry for warehouse receiving.",
      project: "Inventory Management System",
      assignee: "Mike Chen",
      priority: "Medium",
      status: "In Progress",
      due_date: "2026-12-02",
      created_at: "2026-11-19T14:00:00Z",
      completed_at: null,
    },
    {
      title: "Supplier purchase order PDF export",
      description: "Generate itemized POs with tax and delivery dates.",
      project: "Inventory Management System",
      assignee: "Jordan Lee",
      priority: "Low",
      status: "To Do",
      due_date: "2026-12-26",
      created_at: "2026-12-01T16:00:00Z",
      completed_at: null,
    },
    {
      title: "Index help center docs into vector store",
      description:
        "Chunk markdown guides and generate embeddings for RAG retrieval.",
      project: "AI Chatbot Integration",
      assignee: "Priya Patel",
      priority: "Urgent",
      status: "In Progress",
      due_date: "2026-12-07",
      created_at: "2026-11-20T11:00:00Z",
      completed_at: null,
    },
    {
      title: "Build streaming chat widget & citation chips",
      description: "Display source article links and human handoff button.",
      project: "AI Chatbot Integration",
      assignee: "Sarah Johnson",
      priority: "High",
      status: "To Do",
      due_date: "2026-12-22",
      created_at: "2026-11-29T15:00:00Z",
      completed_at: null,
    },
    {
      title: "Add prompt-injection guardrails & rate limiting",
      description: "Enforce per-user request quotas and output sanitization.",
      project: "AI Chatbot Integration",
      assignee: "David Kim",
      priority: "Urgent",
      status: "To Do",
      due_date: "2027-01-05",
      created_at: "2026-12-02T12:00:00Z",
      completed_at: null,
    },
    {
      title: "Build campaign calendar & asset tagging",
      description: "Organize seasonal creatives by channel and launch date.",
      project: "Marketing Campaign Management",
      assignee: "Alex Morgan",
      priority: "Low",
      status: "Completed",
      due_date: "2026-10-12",
      created_at: "2026-09-15T10:00:00Z",
      completed_at: "2026-10-10T17:30:00Z",
    },
    {
      title: "UTM tracking link builder & CTR report",
      description:
        "Aggregate campaign clicks and conversion metrics by source.",
      project: "Marketing Campaign Management",
      assignee: "Jordan Lee",
      priority: "Medium",
      status: "Completed",
      due_date: "2026-11-20",
      created_at: "2026-10-20T09:30:00Z",
      completed_at: "2026-11-19T16:45:00Z",
    },
  ];

  for (const task of sampleTasks) {
    await client.query(
      `INSERT INTO tasks (title, description, project_id, developer_id, priority, status, due_date, is_sample, created_at, completed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, $8, $9)`,
      [
        task.title,
        task.description,
        projectIdByName[task.project] || null,
        devIdByName[task.assignee] || null,
        task.priority,
        task.status,
        task.due_date,
        task.created_at,
        task.completed_at,
      ]
    );
  }

  for (const projectId of Object.values(projectIdByName)) {
    await syncProjectProgress(projectId, client);
  }

  const sampleNotifications = [
    {
      user_id: adminId,
      target_role: "Admin",
      type: "task_overdue",
      title: "Overdue Task Alert",
      message:
        "Fix login biometric token refresh bug (Mobile App Development) was due on 2026-12-01.",
      is_read: false,
      related_type: "project",
      related_id: projectIdByName["Mobile App Development"],
      created_at: "2026-12-02T09:00:00Z",
    },
    {
      user_id: adminId,
      target_role: "Admin",
      type: "task_overdue",
      title: "Overdue Task Alert",
      message:
        "Barcode scanner input & batch stock-in (Inventory Management System) was due on 2026-12-02.",
      is_read: false,
      related_type: "project",
      related_id: projectIdByName["Inventory Management System"],
      created_at: "2026-12-03T08:30:00Z",
    },
    {
      user_id: adminId,
      target_role: "Admin",
      type: "task_completed",
      title: "Task Completed",
      message:
        "David Kim completed 'Implement Stripe payment webhook verification' in E-Commerce Platform.",
      is_read: false,
      related_type: "project",
      related_id: projectIdByName["E-Commerce Platform"],
      created_at: "2026-11-28T19:05:00Z",
    },
    {
      user_id: adminId,
      target_role: "Admin",
      type: "project_update",
      title: "Project Milestone Reached",
      message:
        "Marketing Campaign Management reached 100% completion and is marked Completed.",
      is_read: true,
      related_type: "project",
      related_id: projectIdByName["Marketing Campaign Management"],
      created_at: "2026-11-19T17:00:00Z",
    },
    {
      user_id: userIdByName["Sarah Johnson"],
      target_role: "Developer",
      type: "deadline_upcoming",
      title: "Upcoming Deadline",
      message:
        "Design checkout address & promo code drawer is due on 2026-12-06.",
      is_read: false,
      related_type: "project",
      related_id: projectIdByName["E-Commerce Platform"],
      created_at: "2026-12-03T09:00:00Z",
    },
    {
      user_id: userIdByName["Sarah Johnson"],
      target_role: "Developer",
      type: "task_assigned",
      title: "New Task Assigned",
      message:
        "You were assigned 'Build streaming chat widget & citation chips' in AI Chatbot Integration.",
      is_read: false,
      related_type: "project",
      related_id: projectIdByName["AI Chatbot Integration"],
      created_at: "2026-11-29T15:05:00Z",
    },
    {
      user_id: userIdByName["Mike Chen"],
      target_role: "Developer",
      type: "task_overdue",
      title: "Overdue Task",
      message:
        "Fix login biometric token refresh bug is past its due date (2026-12-01).",
      is_read: false,
      related_type: "project",
      related_id: projectIdByName["Mobile App Development"],
      created_at: "2026-12-02T09:05:00Z",
    },
  ];

  for (const n of sampleNotifications) {
    await client.query(
      `INSERT INTO notifications (user_id, target_role, type, title, message, is_read, related_type, related_id, is_sample, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE, $9)`,
      [
        n.user_id,
        n.target_role,
        n.type,
        n.title,
        n.message,
        n.is_read,
        n.related_type,
        n.related_id,
        n.created_at,
      ]
    );
  }
  });

  await migrateExistingSqliteDevelopers();
}

module.exports = { seedDatabase, syncProjectProgress, seedSettings };
