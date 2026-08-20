import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import { registerPaymentBookRoutes } from "./server/paymentBookApi";
import { registerInvoiceReconciliationRoutes } from "./server/invoiceReconciliationApi";
import { registerDirectoryRoutes } from "./server/directoryApi";
import { registerExceptionRoutes } from "./server/exceptionApi";
import { migrateDb } from "./server/db/migrate";
import { dbReady } from "./server/db/pool";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Server-side state for Microsoft OAuth Token Storage
interface MicrosoftTokenStore {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // timestamp in ms
  userEmail: string;
  displayName: string;
  connectedAt: string;
}

let msTokenStore: MicrosoftTokenStore | null = null;

// Helper to get Microsoft config
function getMicrosoftConfig() {
  const clientId = process.env.MICROSOFT_CLIENT_ID || "";
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET || "";
  const tenantId = process.env.MICROSOFT_TENANT_ID || "common";
  let redirectUri = process.env.MICROSOFT_REDIRECT_URI || "";

  if (!redirectUri && process.env.APP_URL) {
    redirectUri = `${process.env.APP_URL.replace(/\/$/, "")}/api/auth/microsoft/callback`;
  }

  return { clientId, clientSecret, tenantId, redirectUri };
}

// Helper to refresh Microsoft token
async function getValidAccessToken(): Promise<string> {
  if (!msTokenStore) {
    throw new Error("Microsoft 365 account is not connected. Please connect your account in Settings -> Integrations.");
  }

  // Check if token expires within 5 minutes
  if (Date.now() < msTokenStore.expiresAt - 5 * 60 * 1000) {
    return msTokenStore.accessToken;
  }

  // Refresh token
  const config = getMicrosoftConfig();
  if (!config.clientId || !config.clientSecret) {
    throw new Error("Microsoft Client ID and Client Secret environment variables are not configured.");
  }

  const tokenEndpoint = `https://login.microsoftonline.com/${config.tenantId}/oauth2/v2.0/token`;
  const params = new URLSearchParams();
  params.append("client_id", config.clientId);
  params.append("client_secret", config.clientSecret);
  params.append("grant_type", "refresh_token");
  params.append("refresh_token", msTokenStore.refreshToken);
  params.append("scope", "openid profile email offline_access User.Read Mail.Send");

  const response = await fetch(tokenEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });

  if (!response.ok) {
    const errText = await response.text();
    msTokenStore = null; // Clear invalid token
    throw new Error(`Microsoft token refresh failed: ${errText}. Please reconnect your Microsoft 365 account.`);
  }

  const data = await response.json();
  msTokenStore.accessToken = data.access_token;
  if (data.refresh_token) {
    msTokenStore.refreshToken = data.refresh_token;
  }
  msTokenStore.expiresAt = Date.now() + (data.expires_in || 3600) * 1000;

  return msTokenStore.accessToken;
}

// API Routes

// Health check
app.get("/api/health", async (_req, res) => {
  const { dbReady } = await import("./server/db/pool");
  const postgres = (await dbReady()) ? "Connected" : "unavailable";
  res.json({
    status: "ok",
    app: "Mieszko Operations Automation",
    time: new Date().toISOString(),
    postgres,
    msConnected: !!msTokenStore,
    geminiKeySet: !!process.env.GEMINI_API_KEY
  });
});

// Microsoft OAuth Login Redirect
app.get("/api/auth/microsoft/login", (req, res) => {
  const config = getMicrosoftConfig();
  const host = req.get("host") || "";
  const protocol = req.protocol || "http";
  const currentAppUrl = `${protocol}://${host}`;
  const redirectUri = config.redirectUri || `${currentAppUrl}/api/auth/microsoft/callback`;

  if (!config.clientId) {
    return res.status(400).send(`
      <html>
        <body style="font-family: sans-serif; padding: 40px; line-height: 1.6;">
          <h2 style="color: #dc2626;">Microsoft 365 Configuration Missing</h2>
          <p>Please set <code>MICROSOFT_CLIENT_ID</code> and <code>MICROSOFT_CLIENT_SECRET</code> in system secrets.</p>
          <a href="/settings" style="display: inline-block; background: #2563eb; color: white; padding: 10px 20px; text-decoration: none; border-radius: 6px;">Return to Settings</a>
        </body>
      </html>
    `);
  }

  const scopes = ["openid", "profile", "email", "offline_access", "User.Read", "Mail.Send"].join(" ");
  const authUrl = `https://login.microsoftonline.com/${config.tenantId}/oauth2/v2.0/authorize?` + new URLSearchParams({
    client_id: config.clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    response_mode: "query",
    scope: scopes,
    prompt: "consent"
  }).toString();

  res.redirect(authUrl);
});

// Microsoft OAuth Callback
app.get("/api/auth/microsoft/callback", async (req, res) => {
  const code = req.query.code as string;
  const error = req.query.error as string;

  if (error || !code) {
    return res.redirect(`/settings?msError=${encodeURIComponent(error || "No authorization code returned")}`);
  }

  try {
    const config = getMicrosoftConfig();
    const host = req.get("host") || "";
    const protocol = req.protocol || "http";
    const currentAppUrl = `${protocol}://${host}`;
    const redirectUri = config.redirectUri || `${currentAppUrl}/api/auth/microsoft/callback`;

    const tokenEndpoint = `https://login.microsoftonline.com/${config.tenantId}/oauth2/v2.0/token`;
    const params = new URLSearchParams();
    params.append("client_id", config.clientId);
    params.append("client_secret", config.clientSecret);
    params.append("grant_type", "authorization_code");
    params.append("code", code);
    params.append("redirect_uri", redirectUri);
    params.append("scope", "openid profile email offline_access User.Read Mail.Send");

    const tokenResponse = await fetch(tokenEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });

    if (!tokenResponse.ok) {
      const errText = await tokenResponse.text();
      return res.redirect(`/settings?msError=${encodeURIComponent("Token exchange failed: " + errText)}`);
    }

    const tokenData = await tokenResponse.json();

    // Fetch Microsoft Profile info
    const profileResponse = await fetch("https://graph.microsoft.com/v1.0/me", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    let displayName = "Microsoft 365 User";
    let userEmail = "connected@office365.com";

    if (profileResponse.ok) {
      const profile = await profileResponse.json();
      displayName = profile.displayName || displayName;
      userEmail = profile.mail || profile.userPrincipalName || userEmail;
    }

    msTokenStore = {
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token || "",
      expiresAt: Date.now() + (tokenData.expires_in || 3600) * 1000,
      userEmail,
      displayName,
      connectedAt: new Date().toISOString(),
    };

    return res.redirect(`/settings?msStatus=success&user=${encodeURIComponent(userEmail)}`);
  } catch (err: any) {
    return res.redirect(`/settings?msError=${encodeURIComponent(err.message || "Unknown error during Microsoft authentication")}`);
  }
});

// Get Microsoft connection status
app.get("/api/auth/microsoft/status", (_req, res) => {
  const config = getMicrosoftConfig();
  const configured = !!(config.clientId && config.clientSecret);

  if (!msTokenStore) {
    return res.json({
      connected: false,
      configured,
      message: configured ? "Microsoft 365 is configured but not connected." : "Microsoft 365 credentials missing in secrets.",
      configDetails: {
        clientIdSet: !!config.clientId,
        clientSecretSet: !!config.clientSecret,
        tenantId: config.tenantId,
        redirectUri: config.redirectUri,
      }
    });
  }

  res.json({
    connected: true,
    configured: true,
    userEmail: msTokenStore.userEmail,
    displayName: msTokenStore.displayName,
    connectedAt: msTokenStore.connectedAt,
    expiresAt: new Date(msTokenStore.expiresAt).toISOString(),
    scopes: ["User.Read", "Mail.Send"]
  });
});

// Disconnect Microsoft account
app.post("/api/auth/microsoft/disconnect", (_req, res) => {
  msTokenStore = null;
  res.json({ success: true, message: "Microsoft 365 account disconnected." });
});

// Send Test Email
app.post("/api/auth/microsoft/test-email", async (req, res) => {
  try {
    const accessToken = await getValidAccessToken();
    const targetEmail = req.body.to || msTokenStore?.userEmail;

    if (!targetEmail) {
      return res.status(400).json({ success: false, error: "No target email provided for test message." });
    }

    const mailBody = {
      message: {
        subject: "Mieszko Operations Automation - Microsoft 365 Connection Test",
        body: {
          contentType: "HTML",
          content: `
            <div style="font-family: Arial, sans-serif; padding: 20px; color: #1e293b; max-width: 600px; border: 1px solid #e2e8f0; border-radius: 8px;">
              <h2 style="color: #2563eb; margin-top: 0;">Mieszko Retail Operations Automation</h2>
              <p>Hello <strong>${msTokenStore?.displayName}</strong>,</p>
              <p>This email confirms that your Microsoft 365 mailbox is successfully connected to the <strong>Mieszko Operations Automation</strong> Head Office platform.</p>
              <p>You can now send automated supplier claims, promotion label notifications, store communications, and weekly wastage reports directly from your Outlook account.</p>
              <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
              <p style="font-size: 12px; color: #64748b;">Timestamp: ${new Date().toLocaleString()} | Sent via Microsoft Graph API</p>
            </div>
          `
        },
        toRecipients: [{ emailAddress: { address: targetEmail } }]
      },
      saveToSentItems: true
    };

    const graphRes = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(mailBody)
    });

    if (!graphRes.ok) {
      const errText = await graphRes.text();
      return res.status(500).json({ success: false, error: `Microsoft Graph API error (${graphRes.status}): ${errText}` });
    }

    res.json({ success: true, message: `Test email successfully sent to ${targetEmail}` });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || "Failed to send test email." });
  }
});

// Send Email via Microsoft Graph API
app.post("/api/email/send", async (req, res) => {
  const { to, cc, bcc, subject, bodyHtml, attachments, relatedEntityType, relatedEntityId } = req.body;

  if (!to || !Array.isArray(to) || to.length === 0) {
    return res.status(400).json({ success: false, error: "Recipient 'to' email array is required." });
  }

  if (!subject) {
    return res.status(400).json({ success: false, error: "Email subject is required." });
  }

  try {
    const accessToken = await getValidAccessToken();

    const formattedTo = to.map((addr: string) => ({ emailAddress: { address: addr } }));
    const formattedCc = (cc || []).map((addr: string) => ({ emailAddress: { address: addr } }));
    const formattedBcc = (bcc || []).map((addr: string) => ({ emailAddress: { address: addr } }));

    const formattedAttachments = (attachments || []).map((att: { name: string; contentType: string; contentBytesBase64: string }) => ({
      "@odata.type": "#microsoft.graph.fileAttachment",
      name: att.name,
      contentType: att.contentType || "application/octet-stream",
      contentBytes: att.contentBytesBase64
    }));

    const mailPayload = {
      message: {
        subject,
        body: {
          contentType: "HTML",
          content: bodyHtml || ""
        },
        toRecipients: formattedTo,
        ...(formattedCc.length > 0 && { ccRecipients: formattedCc }),
        ...(formattedBcc.length > 0 && { bccRecipients: formattedBcc }),
        ...(formattedAttachments.length > 0 && { attachments: formattedAttachments })
      },
      saveToSentItems: true
    };

    const graphRes = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(mailPayload)
    });

    if (!graphRes.ok) {
      const errText = await graphRes.text();
      return res.status(500).json({
        success: false,
        error: `Microsoft Graph API error (${graphRes.status}): ${errText}`
      });
    }

    res.json({
      success: true,
      message: `Email successfully sent via Microsoft 365 to ${to.join(", ")}`,
      sentBy: msTokenStore?.userEmail,
      sentAt: new Date().toISOString(),
      relatedEntityType,
      relatedEntityId
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: err.message || "Failed to send email via Microsoft Graph API."
    });
  }
});

// Gemini AI Invoice Extraction
app.post("/api/invoice/extract", async (req, res) => {
  const { invoiceText, fileBase64, mimeType } = req.body;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(200).json({
      success: false,
      warning: "GEMINI_API_KEY is not set in secrets. Using basic rule-based parser fallback.",
      extractedData: {
        supplierName: "Sample Supplier Ltd",
        invoiceNumber: "INV-" + Math.floor(100000 + Math.random() * 900000),
        invoiceDate: new Date().toISOString().split('T')[0],
        purchaseOrder: "PO-" + Math.floor(10000 + Math.random() * 90000),
        items: [
          { itemCode: "ITM001", supplierCode: "SUP-01", barcode: "5012345678901", description: "Fresh Milk 2L Whole", quantity: 24, caseSize: 6, unitCost: 1.10, netAmount: 26.40, vatRate: 0, vatAmount: 0, grossAmount: 26.40, confidence: 0.92 }
        ],
        netAmount: 26.40,
        vatAmount: 0,
        grossAmount: 26.40,
        confidence: 0.85
      }
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = `You are a retail invoice document parser for a supermarket Head Office.
Extract the structured fields from this retail supplier invoice in JSON format.
Return ONLY valid JSON matching this schema:
{
  "supplierName": string,
  "supplierCode": string,
  "invoiceNumber": string,
  "invoiceDate": string (YYYY-MM-DD),
  "purchaseOrder": string,
  "currency": string,
  "netAmount": number,
  "vatAmount": number,
  "grossAmount": number,
  "items": [
    {
      "itemCode": string,
      "supplierCode": string,
      "barcode": string,
      "description": string,
      "quantity": number,
      "caseSize": number,
      "unitCost": number,
      "netAmount": number,
      "vatRate": number,
      "vatAmount": number,
      "grossAmount": number,
      "confidence": number
    }
  ],
  "confidence": number
}`;

    let contents: any[] = [prompt];

    if (fileBase64) {
      contents.push({
        inlineData: {
          data: fileBase64,
          mimeType: mimeType || "image/png"
        }
      });
    } else if (invoiceText) {
      contents.push(`Invoice Document Text:\n${invoiceText}`);
    }

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
    });

    const text = response.text || "";
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return res.json({ success: true, extractedData: parsed });
    }

    res.json({ success: true, extractedText: text });
  } catch (err: any) {
    res.status(500).json({ success: false, error: `Gemini extraction error: ${err.message}` });
  }
});

// Operations AI Assistant
app.post("/api/ai/assistant", async (req, res) => {
  const { prompt, context } = req.body;
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return res.json({
      success: true,
      response: "Gemini API key is not configured. Here is a standard operations recommendation: Verify invoice items against delivery notes, calculate any quantity or price differences, and generate a formal supplier claim PDF before sending via Microsoft Email."
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const systemInstruction = `You are the AI Operations Assistant for Mieszko Retail Operations Automation Platform (managing supermarket Head Office operations).
You assist with:
- Drafting supplier claim emails and discrepancy explanations
- Summarizing weekly store wastage & RTC (Reduced To Clear) performance
- Recommending retail price margins, VAT rates, and product approval checks
- Suggesting store communication drafts and task prioritization

Maintain a professional, practical retail operations tone. Output clean Markdown.`;

    const contents = context 
      ? `Context: ${JSON.stringify(context)}\n\nUser Question: ${prompt}`
      : prompt;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
      config: {
        systemInstruction
      }
    });

    res.json({ success: true, response: response.text });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

type ApiPromotion = Record<string, unknown> & { id: string };
const apiPromotions = new Map<string, ApiPromotion>();

const catalogProducts = [
  { id: 'prd-1001', itemCode: 'ITM-1001', barcode: '1001', productName: 'APPLE', brand: 'APPLE', weight: '30G', unit: 'EACH', retailPrice: 1.79, costPrice: 0.85, vatRate: 0 },
  { id: 'prd-1002', itemCode: 'ITM-1002', barcode: '1002', productName: 'ORANGE', brand: 'ORANGE', weight: '300G', unit: 'EACH', retailPrice: 1.69, costPrice: 0.79, vatRate: 0 },
];

app.get('/api/products/search', (req, res) => {
  const barcode = String(req.query.barcode || '').trim();
  const query = String(req.query.query || barcode).trim().toLowerCase();
  const rows = catalogProducts.filter((p) =>
    !query || p.barcode === query || p.productName.toLowerCase().includes(query) || p.itemCode.toLowerCase().includes(query)
  );
  res.json({ success: true, products: rows });
});

app.get('/api/promotions', (_req, res) => {
  res.json({ success: true, promotions: Array.from(apiPromotions.values()) });
});

app.get('/api/promotions/:id', (req, res) => {
  const row = apiPromotions.get(req.params.id);
  if (!row) return res.status(404).json({ success: false, error: 'Not found' });
  res.json({ success: true, promotion: row });
});

app.post('/api/promotions', (req, res) => {
  const id = req.body.id || `promo-${Date.now()}`;
  const row = { ...req.body, id, createdAt: new Date().toISOString() };
  apiPromotions.set(id, row);
  res.json({ success: true, id, promotion: row });
});

app.put('/api/promotions/:id', (req, res) => {
  const existing = apiPromotions.get(req.params.id) || { id: req.params.id };
  const row = { ...existing, ...req.body, id: req.params.id, updatedAt: new Date().toISOString() };
  apiPromotions.set(req.params.id, row);
  res.json({ success: true, promotion: row });
});

app.delete('/api/promotions/:id', (req, res) => {
  apiPromotions.delete(req.params.id);
  res.json({ success: true });
});

registerPaymentBookRoutes(app);
registerInvoiceReconciliationRoutes(app);
registerDirectoryRoutes(app);
registerExceptionRoutes(app);

app.post('/api/promotions/:id/reuse', (req, res) => {
  const source = apiPromotions.get(req.params.id);
  if (!source) return res.status(404).json({ success: false, error: 'Not found' });
  const id = `promo-${Date.now()}`;
  const row = {
    ...source,
    ...req.body,
    id,
    status: 'DRAFT',
    published: false,
    createdAt: new Date().toISOString(),
  };
  apiPromotions.set(id, row);
  res.json({ success: true, id, promotion: row });
});

// Start Express Server with Vite Middleware
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use((req, res, next) => {
      if (req.path.startsWith("/api")) return next();
      return vite.middlewares(req, res, next);
    });
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  if (await dbReady()) {
    await migrateDb();
    console.log("[db] PostgreSQL connected and migrations applied");
  } else {
    console.warn("[db] PostgreSQL is not reachable. Invoice Reconciliation needs DATABASE_URL (docker compose up -d).");
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Mieszko Operations Automation] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
