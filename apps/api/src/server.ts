import { createHmac } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import {
  SignedUploadRequestSchema,
  SyncPushRequestSchema,
} from "@press-billing/schema";
import { CloudSyncStore, DEMO_COMPANY_ID } from "./store.js";

const PORT = Number(process.env.API_PORT ?? 4000);
const HOST = process.env.API_HOST ?? "127.0.0.1";
const LICENSE_SECRET = process.env.LICENSE_SIGNING_SECRET ?? "dev-only-secret-change-in-prod";
const SUPABASE_ENABLED = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

const store = new CloudSyncStore();

function setCors(res: ServerResponse): void {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Company-Id");
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  setCors(res);
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

async function readRawBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const raw = await readRawBody(req);
  return raw ? JSON.parse(raw) : {};
}

function buildMobileCheckInHtml(companyId: string, mode: string): string {
  const safeCompany = companyId.replace(/[^a-zA-Z0-9-]/g, "");
  const isField = mode === "field";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>PrintBill Pro — Staff Check-In</title>
  <style>
    body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#f1f5f9;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:18px}
    .card{width:100%;max-width:400px;background:#1e293b;border:1px solid #334155;border-radius:16px;padding:22px;box-shadow:0 20px 45px -15px rgba(0,0,0,.55)}
    h1{margin:0 0 4px;font-size:20px} p{margin:0 0 18px;font-size:13px;color:#94a3b8}
    label{display:block;font-size:12px;font-weight:700;color:#cbd5e1;margin:10px 0 4px}
    input,textarea{width:100%;box-sizing:border-box;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:10px;padding:11px 12px;font-size:15px}
    .row{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px}
    button{border:0;border-radius:11px;padding:13px;font-size:15px;font-weight:700;cursor:pointer;color:#fff}
    .in{background:linear-gradient(135deg,#059669,#10b981)} .out{background:linear-gradient(135deg,#4f46e5,#6366f1)}
    .msg{margin-top:14px;padding:11px;border-radius:10px;font-size:13px;font-weight:600;display:none}
    .ok{display:block;background:rgba(16,185,129,.18);border:1px solid #10b981;color:#6ee7b7}
    .err{display:block;background:rgba(239,68,68,.18);border:1px solid #ef4444;color:#fca5a5}
    .gps{font-size:11.5px;color:#94a3b8;margin-top:8px}
  </style>
</head>
<body>
  <div class="card">
    <h1>${isField ? "Field / Site Check-In" : "Shop Entrance Check-In"}</h1>
    <p>PrintBill Pro • Live Attendance Punch</p>
    <label>Staff Code / Biometric ID *</label>
    <input id="code" placeholder="e.g. E01" autocomplete="off" />
    <label>Name (optional)</label>
    <input id="name" placeholder="e.g. Suresh Kumar" />
    <label>Note / Site Location (optional)</label>
    <input id="note" placeholder="${isField ? "Client site / mounting address" : "Morning shift"}" />
    <div id="gps" class="gps">GPS: ${isField ? "capturing location..." : "optional"}</div>
    <div class="row">
      <button class="in" onclick="punch('in')">CHECK IN</button>
      <button class="out" onclick="punch('out')">CHECK OUT</button>
    </div>
    <div id="msg" class="msg"></div>
  </div>
  <script>
    let coords = { lat: null, lng: null };
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        p => { coords.lat = p.coords.latitude; coords.lng = p.coords.longitude; document.getElementById('gps').textContent = 'GPS Ready: ' + coords.lat.toFixed(5) + ', ' + coords.lng.toFixed(5); },
        () => { document.getElementById('gps').textContent = 'GPS unavailable (punch still allowed)'; },
        { timeout: 6000 }
      );
    }
    async function punch(type) {
      const code = document.getElementById('code').value.trim();
      const msg = document.getElementById('msg');
      if (!code) { msg.className = 'msg err'; msg.textContent = 'Please enter your Staff Code (e.g. E01).'; return; }
      msg.className = 'msg'; msg.style.display = 'none';
      try {
        const r = await fetch('/attendance/qr-checkin?company_id=${safeCompany}', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            employee_code: code,
            employee_name: document.getElementById('name').value.trim() || null,
            note: document.getElementById('note').value.trim() || null,
            punch_type: type, mode: '${isField ? "field" : "shop"}',
            lat: coords.lat, lng: coords.lng
          })
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Failed');
        msg.className = 'msg ok';
        msg.textContent = 'Recorded ' + type.toUpperCase() + ' for ' + d.punch.employee_code + ' at ' + new Date(d.punch.timestamp).toLocaleTimeString();
      } catch (e) { msg.className = 'msg err'; msg.textContent = e.message; }
    }
  </script>
</body>
</html>`;
}

function getCompanyId(req: IncomingMessage, url: URL): string {
  const header = req.headers["x-company-id"];
  if (typeof header === "string" && header.trim()) return header.trim();
  const query = url.searchParams.get("company_id");
  if (query && query.trim()) return query.trim();
  return DEMO_COMPANY_ID;
}

const server = createServer(async (req, res) => {
  setCors(res);
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  const companyId = getCompanyId(req, url);

  try {
    if (req.method === "GET" && url.pathname === "/health") {
      sendJson(res, 200, {
        ok: true,
        mode: SUPABASE_ENABLED ? "supabase_configured" : "local_cloud_emulator",
        server_seq: store.getServerSeq(),
        time: new Date().toISOString(),
      });
      return;
    }

    if (req.method === "POST" && url.pathname === "/sync/push") {
      const body = await readJsonBody(req);
      const parsed = SyncPushRequestSchema.safeParse(body);
      if (!parsed.success) {
        sendJson(res, 400, { error: "Invalid sync push payload", details: parsed.error.flatten() });
        return;
      }
      const result = store.push(companyId, parsed.data);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "GET" && url.pathname === "/sync/pull") {
      const cursor = Math.max(0, Number(url.searchParams.get("cursor") ?? 0) || 0);
      const result = store.pull(companyId, cursor);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && url.pathname === "/storage/signed-upload") {
      const body = await readJsonBody(req);
      const parsed = SignedUploadRequestSchema.safeParse(body);
      if (!parsed.success) {
        sendJson(res, 400, { error: "Invalid signed upload request", details: parsed.error.flatten() });
        return;
      }
      const result = store.createSignedUploadStub(
        companyId,
        parsed.data.branch_id,
        parsed.data.doc_type,
        parsed.data.fy_code,
        parsed.data.file_name,
      );
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && url.pathname === "/license/issue") {
      const body = (await readJsonBody(req)) as { device_id?: string };
      if (!body.device_id) {
        sendJson(res, 400, { error: "device_id is required" });
        return;
      }
      const result = store.issueOfflineLicense(companyId, body.device_id, LICENSE_SECRET);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "GET" && url.pathname === "/dashboard/summary") {
      const summary = store.getDashboardSummary(companyId);
      sendJson(res, 200, summary);
      return;
    }

    if (req.method === "GET" && url.pathname === "/dashboard/gstr1.csv") {
      const csv = store.buildGstr1Csv(companyId);
      setCors(res);
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="gstr1-export.csv"');
      res.end(csv);
      return;
    }

    if (req.method === "GET" && url.pathname === "/dashboard/tally-export.xml") {
      const xml = store.buildTallyExportXml(companyId);
      setCors(res);
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="tally-vouchers.xml"');
      res.end(xml);
      return;
    }

    if (req.method === "POST" && url.pathname === "/webhooks/razorpay") {
      const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET ?? "";
      const signature = req.headers["x-razorpay-signature"];
      const body = await readJsonBody(req);
      if (webhookSecret) {
        const expected = createHmac("sha256", webhookSecret)
          .update(JSON.stringify(body))
          .digest("hex");
        if (signature !== expected) {
          sendJson(res, 401, { error: "Invalid Razorpay signature" });
          return;
        }
      }
      sendJson(res, 200, { ok: true, mode: webhookSecret ? "verified" : "dev_stub" });
      return;
    }

    if (req.method === "GET" && url.pathname === "/admin/tenants") {
      sendJson(res, 200, { tenants: store.listTenantsAdmin() });
      return;
    }

    // --- Live Biometric Auto-Sync (eSSL / ZKTeco ADMS Cloud Push Protocol) ---
    if (req.method === "GET" && url.pathname === "/iclock/cdata") {
      const sn = url.searchParams.get("SN") ?? "ADMS-UNKNOWN";
      const ip = req.socket.remoteAddress ?? "LAN";
      store.touchBiometricDevice(companyId, sn, ip, 0);
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end(
        [
          `GET OPTION FROM: ${sn}`,
          "Stamp=0",
          "OpStamp=0",
          "ErrorDelay=60",
          "Delay=30",
          "TransTimes=00:00;14:05",
          "TransInterval=1",
          "TransFlag=1111000000",
          "Realtime=1",
          "Encrypt=0",
        ].join("\n"),
      );
      return;
    }

    if (req.method === "POST" && url.pathname === "/iclock/cdata") {
      const sn = url.searchParams.get("SN") ?? "ADMS-UNKNOWN";
      const table = (url.searchParams.get("table") ?? "ATTLOG").toUpperCase();
      const ip = req.socket.remoteAddress ?? "LAN";
      const raw = await readRawBody(req);
      let inserted = 0;
      if (table === "ATTLOG") {
        const result = store.recordAdmsAttLog(companyId, sn, raw, ip);
        inserted = result.inserted;
      } else {
        store.touchBiometricDevice(companyId, sn, ip, 0);
      }
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end(`OK: ${inserted}`);
      return;
    }

    if ((req.method === "GET" && url.pathname === "/iclock/getrequest") || (req.method === "POST" && url.pathname === "/iclock/devicecmd")) {
      const sn = url.searchParams.get("SN") ?? "ADMS-UNKNOWN";
      store.touchBiometricDevice(companyId, sn, req.socket.remoteAddress ?? "LAN", 0);
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end("OK");
      return;
    }

    // --- Mobile QR / Field Check-In ---
    if (req.method === "GET" && url.pathname === "/checkin") {
      const mode = url.searchParams.get("mode") ?? "shop";
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(buildMobileCheckInHtml(companyId, mode));
      return;
    }

    if (req.method === "POST" && url.pathname === "/attendance/qr-checkin") {
      const body = (await readJsonBody(req)) as {
        employee_code?: string;
        employee_name?: string | null;
        punch_type?: "in" | "out" | "auto";
        lat?: number | null;
        lng?: number | null;
        note?: string | null;
        mode?: string;
      };
      if (!body.employee_code?.trim()) {
        sendJson(res, 400, { error: "employee_code is required" });
        return;
      }
      const punch = store.recordQrCheckIn(companyId, {
        employee_code: body.employee_code,
        employee_name: body.employee_name,
        punch_type: body.punch_type ?? "auto",
        lat: body.lat ?? null,
        lng: body.lng ?? null,
        note: body.note ?? null,
        mode: body.mode,
      });
      sendJson(res, 200, { ok: true, punch });
      return;
    }

    if (req.method === "GET" && url.pathname === "/attendance/punches") {
      const month = url.searchParams.get("month") ?? undefined;
      sendJson(res, 200, store.listAttendanceData(companyId, month));
      return;
    }

    if (req.method === "POST" && url.pathname === "/attendance/adms-simulate") {
      const body = (await readJsonBody(req)) as { sn?: string; employee_code?: string; timestamp?: string; status?: string };
      const empCode = (body.employee_code ?? "E01").trim().toUpperCase();
      const ts = body.timestamp ?? new Date().toISOString().slice(0, 19).replace("T", " ");
      const status = body.status ?? "0";
      const result = store.recordAdmsAttLog(companyId, body.sn ?? "ESSL-DEMO-001", `${empCode}\t${ts}\t${status}\t1`, "127.0.0.1");
      sendJson(res, 200, { ok: true, ...result });
      return;
    }

    sendJson(res, 404, { error: "Not found", path: url.pathname });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal server error";
    sendJson(res, 500, { error: message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(
    `Press Billing Sync API listening on http://${HOST}:${PORT} (mode: ${
      SUPABASE_ENABLED ? "supabase" : "local_cloud_emulator"
    })`,
  );
});
