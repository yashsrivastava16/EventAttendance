import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import sqlite3 from "sqlite3";
import multer from "multer";
import crypto from "crypto";
import dotenv from "dotenv";

// Load environment variables
dotenv.config();

const app = express();
const PORT = 3000;

// Set up JSON parsing limit for large datasets
app.use(express.json());

// Initialize SQLite database
const DB_FILE = "./attendance.db";
const db = new sqlite3.Database(DB_FILE, (err) => {
  if (err) {
    console.error("Failed to open SQLite database:", err.message);
  } else {
    console.log("Connected to SQLite database at", DB_FILE);
    initializeDatabase();
  }
});

// Wrap SQLite methods in Promises for clean async/await syntax
function run(sql: string, params: any[] = []): Promise<any> {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function get<T>(sql: string, params: any[] = []): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row as T);
    });
  });
}

function all<T>(sql: string, params: any[] = []): Promise<T[]> {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows as T[]);
    });
  });
}

// Create schema
async function initializeDatabase() {
  try {
    await run(`
      CREATE TABLE IF NOT EXISTS attendees (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        ticket_id TEXT UNIQUE NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('present', 'pending')),
        checked_in_at TEXT
      )
    `);
    console.log("Database schema initialized successfully.");
  } catch (err) {
    console.error("Error creating database tables:", err);
  }
}

// Multer memory storage for robust direct CSV buffer parsing
const upload = multer({ storage: multer.memoryStorage() });

// Middleware to authorize POST/PATCH operations using ADMIN_SECRET_KEY
const authorizeAdmin = (req: express.Request, res: express.Response, next: express.NextFunction): void => {
  const secretKey = process.env.ADMIN_SECRET_KEY || "MY_ADMIN_SECRET_KEY";
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    res.status(401).json({ error: "Unauthorized: Missing Authorization header." });
    return;
  }

  // Handle both "Bearer <token>" and direct "<token>" headers
  const token = authHeader.startsWith("Bearer ") ? authHeader.substring(7) : authHeader;

  if (token !== secretKey) {
    res.status(403).json({ error: "Forbidden: Invalid ADMIN_SECRET_KEY." });
    return;
  }

  next();
};

// Helper to parse CSV rows while respecting double quotes
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result.map((val) => val.replace(/^"|"$/g, "").trim());
}

// Interfaces
interface AttendeeRow {
  id: string;
  name: string;
  email: string;
  ticket_id: string;
  status: "present" | "pending";
  checked_in_at: string | null;
}

// API Routes

/**
 * POST /api/upload
 * Bulk CSV Upload & Validation
 */
app.post("/api/upload", authorizeAdmin, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "No file uploaded. Please upload a CSV guest list." });
      return;
    }

    const csvContent = req.file.buffer.toString("utf-8");
    const lines = csvContent.split(/\r?\n/).filter((l) => l.trim().length > 0);

    if (lines.length === 0) {
      res.status(400).json({ error: "The uploaded CSV file is empty." });
      return;
    }

    // Parse headers
    const rawHeaders = parseCSVLine(lines[0]);
    const headers = rawHeaders.map((h) => h.toLowerCase().replace(/[\s_-]/g, ""));

    const nameIdx = headers.findIndex((h) => h.includes("name") || h === "fullname" || h === "guest");
    const emailIdx = headers.findIndex((h) => h.includes("email") || h === "mail");
    const ticketIdx = headers.findIndex((h) => h.includes("ticket") || h.includes("id") || h === "code");

    if (nameIdx === -1 || emailIdx === -1 || ticketIdx === -1) {
      res.status(400).json({
        error: "Invalid CSV format. Must contain columns mapping to Name, Email, and Ticket ID.",
        headers_found: rawHeaders,
      });
      return;
    }

    let added = 0;
    let duplicates = 0;
    const errors: string[] = [];

    // Temporary set to track duplicates within this uploaded batch
    const batchTickets = new Set<string>();

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      const cells = parseCSVLine(line);

      if (cells.length < Math.max(nameIdx, emailIdx, ticketIdx) + 1) {
        errors.push(`Row ${i + 1}: Malformed row or incomplete column counts.`);
        continue;
      }

      const name = cells[nameIdx];
      const email = cells[emailIdx];
      const ticketId = cells[ticketIdx];

      if (!name || !email || !ticketId) {
        errors.push(`Row ${i + 1}: Missing required fields (Name, Email, or Ticket ID).`);
        continue;
      }

      // 1. Check for duplicates within this batch
      if (batchTickets.has(ticketId)) {
        duplicates++;
        continue;
      }
      batchTickets.add(ticketId);

      // 2. Check database for existing ticket_id
      try {
        const existing = await get<AttendeeRow>("SELECT id FROM attendees WHERE ticket_id = ?", [ticketId]);
        if (existing) {
          duplicates++;
          continue;
        }

        // Insert new attendee
        const id = crypto.randomUUID();
        await run(
          "INSERT INTO attendees (id, name, email, ticket_id, status, checked_in_at) VALUES (?, ?, ?, ?, 'pending', NULL)",
          [id, name, email, ticketId]
        );
        added++;
      } catch (dbErr: any) {
        errors.push(`Row ${i + 1}: Database error during insertion (${dbErr.message || dbErr})`);
      }
    }

    res.json({ added, duplicates, errors });
  } catch (error: any) {
    console.error("Error processing CSV upload:", error);
    res.status(500).json({ error: "Internal server error while processing uploaded guest list." });
  }
});

/**
 * GET /api/attendees
 * Retrieve and filter guest list
 */
app.get("/api/attendees", async (req, res) => {
  try {
    const search = req.query.search ? String(req.query.search).trim() : "";
    const status = req.query.status ? String(req.query.status).trim() : "";

    let sql = "SELECT * FROM attendees WHERE 1=1";
    const params: any[] = [];

    if (search) {
      sql += " AND (name LIKE ? OR email LIKE ? OR ticket_id LIKE ?)";
      const searchParam = `%${search}%`;
      params.push(searchParam, searchParam, searchParam);
    }

    if (status === "present" || status === "pending") {
      sql += " AND status = ?";
      params.push(status);
    }

    // Sort by name for neat visual presentation
    sql += " ORDER BY name ASC";

    const rows = await all<AttendeeRow>(sql, params);
    res.json(rows);
  } catch (error: any) {
    console.error("Error fetching attendees:", error);
    res.status(500).json({ error: "Internal server error while retrieving attendees list." });
  }
});

/**
 * PATCH /api/check-in/:id
 * Toggle Check-In status (and support Undo check-in)
 */
app.patch("/api/check-in/:id", authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (status !== "present" && status !== "pending") {
      res.status(400).json({ error: "Invalid status value. Must be 'present' or 'pending'." });
      return;
    }

    const attendee = await get<AttendeeRow>("SELECT * FROM attendees WHERE id = ?", [id]);
    if (!attendee) {
      res.status(404).json({ error: `Attendee with ID '${id}' not found.` });
      return;
    }

    const checkedInAt = status === "present" ? new Date().toISOString() : null;

    await run("UPDATE attendees SET status = ?, checked_in_at = ? WHERE id = ?", [
      status,
      checkedInAt,
      id,
    ]);

    res.json({
      id,
      status,
      checked_in_at: checkedInAt,
    });
  } catch (error: any) {
    console.error("Error checking in attendee:", error);
    res.status(500).json({ error: "Internal server error while updating check-in status." });
  }
});

/**
 * GET /api/stats
 * Real-Time Attendance Statistics
 */
app.get("/api/stats", async (req, res) => {
  try {
    const totalRow = await get<{ count: number }>("SELECT COUNT(*) as count FROM attendees");
    const checkedInRow = await get<{ count: number }>("SELECT COUNT(*) as count FROM attendees WHERE status = 'present'");

    const total = totalRow?.count || 0;
    const checked_in = checkedInRow?.count || 0;
    const percentage = total > 0 ? Number(((checked_in / total) * 100).toFixed(1)) : 0;

    res.json({ total, checked_in, percentage });
  } catch (error: any) {
    console.error("Error retrieving dashboard statistics:", error);
    res.status(500).json({ error: "Internal server error while retrieving stats." });
  }
});

/**
 * GET /api/export
 * Download full guest list with check-in timestamps as a CSV file
 */
app.get("/api/export", async (req, res) => {
  try {
    const attendees = await all<AttendeeRow>("SELECT * FROM attendees ORDER BY name ASC");

    // CSV header line
    let csvString = "ID,Name,Email,Ticket ID,Status,Checked In At\r\n";

    for (const item of attendees) {
      const id = `"${item.id.replace(/"/g, '""')}"`;
      const name = `"${item.name.replace(/"/g, '""')}"`;
      const email = `"${item.email.replace(/"/g, '""')}"`;
      const ticketId = `"${item.ticket_id.replace(/"/g, '""')}"`;
      const status = `"${item.status}"`;
      const checkedInAt = item.checked_in_at ? `"${item.checked_in_at}"` : '""';

      csvString += `${id},${name},${email},${ticketId},${status},${checkedInAt}\r\n`;
    }

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", 'attachment; filename="attendance_report.csv"');
    res.send(csvString);
  } catch (error: any) {
    console.error("Error exporting guest data:", error);
    res.status(500).json({ error: "Internal server error while generating CSV export." });
  }
});

// Configure Vite integration or static client hosting
async function configureFrontend() {
  if (process.env.NODE_ENV !== "production") {
    // Development Mode using Vite Dev Server middleware
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    console.log("Vite middleware mounted for local development.");
  } else {
    // Production Mode serving compiled static resources
    const distPath = path.join(process.cwd(), "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
      console.log("Serving production bundle from:", distPath);
    } else {
      console.warn("Production bundle directory 'dist' was not found. Please compile the React bundle.");
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Event Attendance System listening on http://localhost:${PORT}`);
  });
}

configureFrontend();
