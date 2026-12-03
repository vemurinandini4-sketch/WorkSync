const crypto = require("crypto");
const { query } = require("./db");

const AUTH_SECRET =
  process.env.AUTH_SECRET || "worksync-secure-session-secret-2026";

function toIsoString(val) {
  if (!val) return "";
  return val instanceof Date ? val.toISOString() : String(val);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derivedKey}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  const keyBuffer = Buffer.from(keyHex, "hex");
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf8");
}

function createToken(user, rememberMe = false) {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const ttlSeconds = rememberMe ? 60 * 60 * 24 * 7 : 60 * 60 * 24;
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      role: user.role,
      exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    })
  );
  const data = `${header}.${payload}`;
  const signature = crypto
    .createHmac("sha256", AUTH_SECRET)
    .update(data)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `${data}.${signature}`;
}

function verifyToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [header, payload, sig] = parts;
  const data = `${header}.${payload}`;
  const expectedSig = crypto
    .createHmac("sha256", AUTH_SECRET)
    .update(data)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(base64UrlDecode(payload));
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function sanitizeUser(userRow) {
  if (!userRow) return null;
  return {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    role: userRow.role,
    avatarUrl: userRow.avatar_url || "",
    themePreference: userRow.theme_preference || "light",
    createdAt: toIsoString(userRow.created_at),
  };
}

async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    const decoded = verifyToken(token);

    if (!decoded) {
      return res
        .status(401)
        .json({ error: "Authentication required. Please sign in." });
    }

    const userRes = await query(
      "SELECT id, name, email, role, avatar_url, theme_preference, created_at FROM users WHERE id = $1",
      [decoded.sub]
    );
    const user = userRes.rows[0];

    if (!user) {
      return res
        .status(401)
        .json({ error: "Account not found or no longer active." });
    }

    let developer = null;
    if (user.role === "Developer") {
      const devRes = await query(
        "SELECT * FROM developers WHERE user_id = $1 OR lower(email) = lower($2) LIMIT 1",
        [user.id, user.email]
      );
      developer = devRes.rows[0] || null;
    }

    if (developer && developer.status === "Inactive") {
      return res.status(403).json({
        error:
          "Your developer account is currently inactive. Contact an administrator.",
      });
    }

    req.user = sanitizeUser(user);
    req.developer = developer;
    next();
  } catch (err) {
    next(err);
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "Admin") {
    return res.status(403).json({ error: "Administrator access required." });
  }
  next();
}

module.exports = {
  toIsoString,
  hashPassword,
  verifyPassword,
  createToken,
  verifyToken,
  sanitizeUser,
  requireAuth,
  requireAdmin,
};
