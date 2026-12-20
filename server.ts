import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const NOT_CONNECTED_MESSAGE = 'Integration not connected. Configure credentials to enable this feature.';

interface FirebaseClientConfig {
  projectId?: string;
  apiKey?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseClientConfig(): FirebaseClientConfig {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      return JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as FirebaseClientConfig;
    }
  } catch {
    // Fail closed if config cannot be loaded
  }
  return {};
}

const FIREBASE_CFG = loadFirebaseClientConfig();
const INITIAL_ADMIN_EMAIL = (process.env.VENDOREASE_ADMIN_EMAIL || 'vaibhav134325@gmail.com').toLowerCase();

interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
}

async function verifyBearerIdToken(req: Request): Promise<AuthenticatedUser | null> {
  const authHeader = req.header('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length < 20 || idToken.length > 8192) return null;
  const apiKey = (process.env.FIREBASE_WEB_API_KEY || FIREBASE_CFG.apiKey || '').trim();
  if (!apiKey) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean; disabled?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId || user.disabled) return null;
    return {
      uid: user.localId,
      email: (user.email || '').toLowerCase(),
      emailVerified: Boolean(user.emailVerified),
      idToken,
    };
  } catch {
    return null;
  }
}

async function verifyRestaurantOwnerServerSide(
  user: AuthenticatedUser,
  restaurantId: string
): Promise<boolean> {
  if (!restaurantId) return false;
  if (user.email && user.email === INITIAL_ADMIN_EMAIL && user.emailVerified) {
    return true;
  }
  const projectId = (FIREBASE_CFG.projectId || '').trim();
  const dbId = (FIREBASE_CFG.firestoreDatabaseId || '(default)').trim();
  if (!projectId) return false;

  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents`;
  const headers = { Authorization: `Bearer ${user.idToken}` };

  try {
    // 1. Check direct ownerUid on restaurant doc
    const restResp = await fetch(`${base}/restaurants/${encodeURIComponent(restaurantId)}`, { headers });
    if (restResp.ok) {
      const restDoc = (await restResp.json()) as { fields?: { ownerUid?: { stringValue?: string } } };
      if (restDoc.fields?.ownerUid?.stringValue === user.uid) return true;
    }

    // 2. Check active co-owner staff record under the caller's own token
    const staffResp = await fetch(
      `${base}/restaurants/${encodeURIComponent(restaurantId)}/staff/${encodeURIComponent(user.uid)}`,
      { headers }
    );
    if (staffResp.ok) {
      const staffDoc = (await staffResp.json()) as {
        fields?: {
          role?: { stringValue?: string };
          isActive?: { booleanValue?: boolean };
        };
      };
      const role = staffDoc.fields?.role?.stringValue;
      const isActive = staffDoc.fields?.isActive?.booleanValue;
      if (role === 'owner' && isActive === true) return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function requireVerifiedUser(req: Request, res: Response): Promise<AuthenticatedUser | null> {
  const user = await verifyBearerIdToken(req);
  if (!user) {
    res.status(401).json({ ok: false, error: 'Authentication required. Please sign in to access this endpoint.' });
    return null;
  }
  if (!user.emailVerified) {
    res.status(403).json({ ok: false, error: 'Verified email required to access this endpoint.' });
    return null;
  }
  return user;
}

async function requireRestaurantOwner(req: Request, res: Response): Promise<{ user: AuthenticatedUser; restaurantId: string } | null> {
  const user = await requireVerifiedUser(req, res);
  if (!user) return null;
  const restaurantId = sanitizeId(req.body?.restaurantId, 128);
  if (!restaurantId) {
    res.status(400).json({ ok: false, error: 'Missing restaurantId.' });
    return null;
  }
  const allowed = await verifyRestaurantOwnerServerSide(user, restaurantId);
  if (!allowed) {
    res.status(403).json({ ok: false, error: 'Forbidden. Only the authorized restaurant owner can perform this action.' });
    return null;
  }
  return { user, restaurantId };
}

const VALID_CATEGORIES = new Set([
  'food_humor',
  'hunger',
  'pizza',
  'cold_drinks',
  'dessert',
  'group_dining',
  'table',
  'chef',
  'checkout',
  'weekend',
  'late_night',
]);

type PlatformKey =
  | 'zomato'
  | 'swiggy'
  | 'toing'
  | 'magicpin'
  | 'ownly'
  | 'swish'
  | 'dotpe'
  | 'uengage'
  | 'tipplr'
  | 'flipkart'
  | 'urbanpiper'
  | 'custom_aggregator';

interface ServerPlatformEnvConfig {
  baseUrlEnv: string;
  apiKeyEnv: string;
  webhookSecretEnv: string;
  signatureHeader: string;
  displayName: string;
  allowedHostSuffixes: string[];
  requiresPartnerApproval: boolean;
  apiAvailable?: boolean;
  manualAppRequired?: boolean;
}

const SERVER_PLATFORM_CONFIG: Record<PlatformKey, ServerPlatformEnvConfig> = {
  zomato: {
    baseUrlEnv: 'ZOMATO_PARTNER_API_BASE_URL',
    apiKeyEnv: 'ZOMATO_PARTNER_API_KEY',
    webhookSecretEnv: 'ZOMATO_WEBHOOK_SECRET',
    signatureHeader: 'x-zomato-signature',
    displayName: 'Zomato',
    allowedHostSuffixes: ['zomato.com', 'zmtcdn.com'],
    requiresPartnerApproval: true,
    apiAvailable: true,
  },
  swiggy: {
    baseUrlEnv: 'SWIGGY_POS_API_BASE_URL',
    apiKeyEnv: 'SWIGGY_POS_API_KEY',
    webhookSecretEnv: 'SWIGGY_WEBHOOK_SECRET',
    signatureHeader: 'x-swiggy-signature',
    displayName: 'Swiggy',
    allowedHostSuffixes: ['swiggy.com', 'swiggy.in'],
    requiresPartnerApproval: true,
    apiAvailable: true,
  },
  toing: {
    baseUrlEnv: 'TOING_MERCHANT_API_BASE_URL',
    apiKeyEnv: 'TOING_MERCHANT_API_KEY',
    webhookSecretEnv: 'TOING_WEBHOOK_SECRET',
    signatureHeader: 'x-toing-signature',
    displayName: 'Toing (by Swiggy)',
    allowedHostSuffixes: ['swiggy.com', 'swiggy.in', 'toing.in'],
    requiresPartnerApproval: true,
    apiAvailable: false,
    manualAppRequired: true,
  },
  magicpin: {
    baseUrlEnv: 'MAGICPIN_API_BASE_URL',
    apiKeyEnv: 'MAGICPIN_API_KEY',
    webhookSecretEnv: 'MAGICPIN_WEBHOOK_SECRET',
    signatureHeader: 'x-magicpin-signature',
    displayName: 'Magicpin',
    allowedHostSuffixes: ['magicpin.in'],
    requiresPartnerApproval: true,
    apiAvailable: true,
  },
  ownly: {
    baseUrlEnv: 'OWNLY_API_BASE_URL',
    apiKeyEnv: 'OWNLY_API_KEY',
    webhookSecretEnv: 'OWNLY_WEBHOOK_SECRET',
    signatureHeader: 'x-ownly-signature',
    displayName: 'Ownly by Rapido',
    allowedHostSuffixes: ['ownly.food', 'rapido.bike'],
    requiresPartnerApproval: true,
    apiAvailable: false,
    manualAppRequired: true,
  },
  swish: {
    baseUrlEnv: 'SWISH_API_BASE_URL',
    apiKeyEnv: 'SWISH_API_KEY',
    webhookSecretEnv: 'SWISH_WEBHOOK_SECRET',
    signatureHeader: 'x-swish-signature',
    displayName: 'Swish',
    allowedHostSuffixes: ['swish.in', 'getswish.in'],
    requiresPartnerApproval: true,
    apiAvailable: false,
    manualAppRequired: true,
  },
  dotpe: {
    baseUrlEnv: 'DOTPE_API_BASE_URL',
    apiKeyEnv: 'DOTPE_API_KEY',
    webhookSecretEnv: 'DOTPE_WEBHOOK_SECRET',
    signatureHeader: 'x-vendorease-signature',
    displayName: 'DotPe',
    allowedHostSuffixes: ['dotpe.in'],
    requiresPartnerApproval: true,
    apiAvailable: true,
  },
  uengage: {
    baseUrlEnv: 'UENGAGE_API_BASE_URL',
    apiKeyEnv: 'UENGAGE_API_KEY',
    webhookSecretEnv: 'UENGAGE_WEBHOOK_SECRET',
    signatureHeader: 'x-uengage-signature',
    displayName: 'Uengage',
    allowedHostSuffixes: ['uengage.io', 'uengage.in'],
    requiresPartnerApproval: true,
    apiAvailable: true,
  },
  tipplr: {
    baseUrlEnv: 'TIPPLR_API_BASE_URL',
    apiKeyEnv: 'TIPPLR_API_KEY',
    webhookSecretEnv: 'TIPPLR_WEBHOOK_SECRET',
    signatureHeader: 'x-tipplr-signature',
    displayName: 'Tipplr',
    allowedHostSuffixes: ['tipplr.in'],
    requiresPartnerApproval: true,
    apiAvailable: false,
    manualAppRequired: true,
  },
  flipkart: {
    baseUrlEnv: 'FLIPKART_RESTAURANT_API_BASE_URL',
    apiKeyEnv: 'FLIPKART_RESTAURANT_API_KEY',
    webhookSecretEnv: 'FLIPKART_WEBHOOK_SECRET',
    signatureHeader: 'x-vendorease-signature',
    displayName: 'Flipkart',
    allowedHostSuffixes: ['flipkart.com'],
    requiresPartnerApproval: true,
    apiAvailable: false,
    manualAppRequired: true,
  },
  urbanpiper: {
    baseUrlEnv: 'AGGREGATOR_GATEWAY_BASE_URL',
    apiKeyEnv: 'AGGREGATOR_GATEWAY_API_KEY',
    webhookSecretEnv: 'AGGREGATOR_WEBHOOK_SECRET',
    signatureHeader: 'x-vendorease-signature',
    displayName: 'UrbanPiper Hub',
    allowedHostSuffixes: ['urbanpiper.com'],
    requiresPartnerApproval: true,
    apiAvailable: true,
  },
  custom_aggregator: {
    baseUrlEnv: 'CUSTOM_PLATFORM_API_BASE_URL',
    apiKeyEnv: 'CUSTOM_PLATFORM_API_KEY',
    webhookSecretEnv: 'CUSTOM_PLATFORM_WEBHOOK_SECRET',
    signatureHeader: 'x-vendorease-signature',
    displayName: 'Custom Aggregator',
    allowedHostSuffixes: [],
    requiresPartnerApproval: true,
    apiAvailable: true,
  },
};

function isValidPlatformKey(raw: string): raw is PlatformKey {
  return Object.prototype.hasOwnProperty.call(SERVER_PLATFORM_CONFIG, raw);
}

function isSafeExternalHttpsUrl(rawUrl: string, allowedSuffixes: string[]): { ok: boolean; reason?: string; parsed?: URL } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Invalid partner endpoint URL format.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Partner API endpoints must use HTTPS.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host === '169.254.169.254' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return { ok: false, reason: 'Blocked loopback or internal endpoint address.' };
  }
  const ipKind = net.isIP(host);
  if (ipKind === 4) {
    const [a, b] = host.split('.').map(Number);
    if (a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254)) {
      return { ok: false, reason: 'Blocked private IPv4 endpoint address.' };
    }
  }
  if (allowedSuffixes.length > 0) {
    const matched = allowedSuffixes.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
    if (!matched) {
      return { ok: false, reason: `Endpoint host "${host}" is not on the approved allowlist for this platform.` };
    }
  }
  return { ok: true, parsed };
}

function verifyHmacSignature(rawBody: Buffer, secret: string, signatureHeaderVal: string | undefined): boolean {
  if (!secret || !signatureHeaderVal) return false;
  const provided = signatureHeaderVal.replace(/^sha256=/i, '').trim();
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  try {
    const a = Buffer.from(provided, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length !== b.length || a.length === 0) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function normalizeHindiLine(input: string): string {
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~।॥…—–'"“”‘’!?]/g, ' ')
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeId(raw: unknown, maxLen = 128): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^a-zA-Z0-9_\-:]/g, '').slice(0, maxLen);
}

// In-memory replay/idempotency cache scoped per running server instance (backed by Firestore externalOrderEvents)
const processedWebhookKeys = new Map<string, number>();

function rememberIdempotencyKey(key: string): boolean {
  const now = Date.now();
  // Prune stale keys older than 24 hours when cache grows
  if (processedWebhookKeys.size > 5000) {
    for (const [k, ts] of processedWebhookKeys.entries()) {
      if (now - ts > 86_400_000) processedWebhookKeys.delete(k);
    }
  }
  if (processedWebhookKeys.has(key)) return false;
  processedWebhookKeys.set(key, now);
  return true;
}

async function createServer() {
  const app = express();

  // Capture rawBody ONLY for webhook HMAC-SHA256 verification
  app.use(
    express.json({
      limit: '256kb',
      verify: (req: Request & { rawBody?: Buffer }, _res, buf) => {
        if (req.originalUrl?.startsWith('/api/platforms/webhooks/')) {
          req.rawBody = Buffer.from(buf);
        }
      },
    })
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // ==================== MULTI-PLATFORM INTEGRATION ENDPOINTS ====================

  app.get('/api/platforms/capabilities', (_req, res) => {
    const platforms = (Object.keys(SERVER_PLATFORM_CONFIG) as PlatformKey[]).map((key) => {
      const cfg = SERVER_PLATFORM_CONFIG[key];
      const baseUrl = (process.env[cfg.baseUrlEnv] || '').trim();
      const apiKeySet = Boolean((process.env[cfg.apiKeyEnv] || '').trim());
      const webhookSecretSet = Boolean((process.env[cfg.webhookSecretEnv] || '').trim());
      const urlCheck = baseUrl ? isSafeExternalHttpsUrl(baseUrl, cfg.allowedHostSuffixes) : { ok: false };
      const productionReady = Boolean(cfg.apiAvailable !== false && baseUrl && urlCheck.ok && apiKeySet && webhookSecretSet);
      return {
        providerKey: key,
        displayName: cfg.displayName,
        optional: true,
        apiBaseUrlConfigured: Boolean(baseUrl && urlCheck.ok),
        apiKeyConfigured: apiKeySet,
        webhookSecretConfigured: webhookSecretSet,
        signatureHeader: cfg.signatureHeader,
        envBaseUrlVar: cfg.baseUrlEnv,
        envApiKeyVar: cfg.apiKeyEnv,
        envWebhookSecretVar: cfg.webhookSecretEnv,
        requiresPartnerApproval: cfg.requiresPartnerApproval,
        apiAvailable: cfg.apiAvailable !== false,
        manualAppRequired: Boolean(cfg.manualAppRequired),
        productionReady,
        status: key === 'flipkart' && !apiKeySet ? 'not_available' : productionReady ? 'approval_pending' : 'not_connected',
        message: productionReady
          ? `${cfg.displayName} credentials detected (awaiting live verification).`
          : NOT_CONNECTED_MESSAGE,
      };
    });
    res.json({ allIntegrationsOptional: true, platforms });
  });

  app.post('/api/platforms/test-connection', async (req: Request, res: Response) => {
    const authCtx = await requireRestaurantOwner(req, res);
    if (!authCtx) return;
    const rawKey = String(req.body?.providerKey || '');
    const outletId = sanitizeId(req.body?.outletId, 80);
    const restaurantId = authCtx.restaurantId;
    if (!isValidPlatformKey(rawKey)) {
      res.status(400).json({ error: 'Unsupported platform key.' });
      return;
    }
    const cfg = SERVER_PLATFORM_CONFIG[rawKey];
    const baseUrl = (process.env[cfg.baseUrlEnv] || '').trim();
    const apiKey = (process.env[cfg.apiKeyEnv] || '').trim();
    const webhookSecret = (process.env[cfg.webhookSecretEnv] || '').trim();
    const hasOutlet = outletId.length >= 2;

    if (rawKey === 'flipkart' && (!baseUrl || !apiKey)) {
      const checks = [
        { key: 'auth_verified', label: 'Authentication', passed: false, detail: 'No open general restaurant ordering API is published by Flipkart.' },
        { key: 'outlet_read', label: 'Outlet Identification', passed: false, detail: 'Requires approved hyperlocal or ONDC food category enrollment.' },
        { key: 'menu_read', label: 'Menu Access', passed: false, detail: 'Not available for standard restaurant outlets.' },
        { key: 'order_read', label: 'Order Access', passed: false, detail: 'Not available for standard restaurant outlets.' },
        { key: 'webhook_receive', label: 'Webhook Connectivity', passed: false, detail: 'Disabled until an approved Flipkart restaurant endpoint exists.' },
        { key: 'order_status_write', label: 'Status Update Permission', passed: false, detail: 'Not available for standard restaurant outlets.' },
        { key: 'menu_write', label: 'Menu Synchronization', passed: false, detail: 'Not available for standard restaurant outlets.' },
      ];
      res.json({
        connected: false,
        status: 'not_available',
        manualFallbackLabel: 'Not Available for Standard Restaurants',
        grantedPermissions: [],
        checks,
        message: 'Flipkart does not currently expose an open restaurant meal-ordering POS API. Listed honestly as Not Available.',
        testedAt: Date.now(),
      });
      return;
    }

    const checks = [
      {
        key: 'auth_verified',
        label: 'Authentication',
        passed: Boolean(apiKey),
        detail: apiKey
          ? `Server environment key ${cfg.apiKeyEnv} is present (awaiting live partner verification).`
          : `Missing server secret ${cfg.apiKeyEnv}. Official partner credentials are required.`,
      },
      {
        key: 'outlet_read',
        label: 'Outlet Identification',
        passed: hasOutlet && Boolean(apiKey),
        detail: !hasOutlet
          ? 'Enter the verified external outlet ID in Configure first.'
          : !apiKey
          ? `Outlet ID "${outletId}" recorded, but cannot verify against ${cfg.displayName} without API access.`
          : `Outlet ID "${outletId}" ready for verification.`,
      },
      {
        key: 'menu_read',
        label: 'Menu Access',
        passed: false,
        detail: `Requires approved ${cfg.displayName} POS API endpoint (${cfg.baseUrlEnv}).`,
      },
      {
        key: 'order_read',
        label: 'Order Access',
        passed: false,
        detail:
          rawKey === 'swiggy'
            ? 'Swiggy Builders Club (MCP) is consumer-facing only. Merchant order access requires approved Swiggy POS partnership or certified middleware.'
            : rawKey === 'toing'
            ? 'Toing (by Swiggy) is a separate affordable food marketplace from Swiggy. Connecting Swiggy does NOT connect Toing — separate merchant approval & outlet ID required.'
            : `Requires approved ${cfg.displayName} merchant order-read permission.`,
      },
      {
        key: 'webhook_receive',
        label: 'Webhook Connectivity',
        passed: Boolean(webhookSecret && restaurantId),
        detail: webhookSecret
          ? `HMAC-SHA256 verifier armed via ${cfg.webhookSecretEnv} (${cfg.signatureHeader}).`
          : `Missing ${cfg.webhookSecretEnv}. Signed webhooks are rejected until configured.`,
      },
      {
        key: 'order_status_write',
        label: 'Status Update Permission',
        passed: false,
        detail: `Outbound order status updates require live ${cfg.displayName} partner approval.`,
      },
      {
        key: 'menu_write',
        label: 'Menu Synchronization',
        passed: false,
        detail: `Outbound stop-list/availability sync requires live ${cfg.displayName} partner approval.`,
      },
    ];

    if (baseUrl && apiKey) {
      const urlCheck = isSafeExternalHttpsUrl(baseUrl, cfg.allowedHostSuffixes);
      if (!urlCheck.ok) {
        checks[0].passed = false;
        checks[0].detail = urlCheck.reason || 'Partner API URL failed security validation.';
        res.json({
          connected: false,
          status: 'sync_error',
          grantedPermissions: [],
          checks,
          message: urlCheck.reason || 'Invalid partner API endpoint.',
          testedAt: Date.now(),
        });
        return;
      }

      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const probeResp = await fetch(urlCheck.parsed!.toString(), {
          method: 'HEAD',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'X-VendorEase-Outlet-Id': outletId,
          },
          signal: controller.signal,
        });
        clearTimeout(timeout);

        if (probeResp.ok) {
          checks[0].detail = `Authenticated reachability probe to ${urlCheck.parsed!.hostname} returned HTTP ${probeResp.status}. Official partner scope confirmation still required for order/menu sync.`;
          checks[2].detail = 'Endpoint reachable; configure approved menu API route to confirm scope.';
        } else {
          checks[0].passed = false;
          checks[0].detail = `${urlCheck.parsed!.hostname} rejected probe with HTTP ${probeResp.status}.`;
        }
      } catch (err) {
        checks[0].passed = false;
        checks[0].detail = `Could not reach partner endpoint: ${err instanceof Error ? err.message : 'Network error'}.`;
      }
    }

    // NEVER claim Connected unless auth, outlet, webhook, menu_read, order_read, status_write are actually verified
    const grantedPermissions = checks.filter((c) => c.passed).map((c) => c.key);
    const hasServerCreds = Boolean(baseUrl && apiKey);
    const allLivePassed =
      checks.every((c) => c.passed) && Boolean(baseUrl && apiKey && webhookSecret && hasOutlet);
    const fallbackStatus = allLivePassed
      ? 'connected'
      : !hasServerCreds
      ? 'not_connected'
      : 'approval_pending';

    res.json({
      connected: allLivePassed,
      optional: true,
      status: fallbackStatus,
      ...(cfg.manualAppRequired ? { manualFallbackLabel: 'Manual / Partner App Required' } : {}),
      grantedPermissions,
      checks,
      message: allLivePassed
        ? `${cfg.displayName} API verified and connected.`
        : !hasServerCreds
        ? NOT_CONNECTED_MESSAGE
        : `${cfg.displayName} credentials detected, awaiting official partner scope verification.`,
      testedAt: Date.now(),
    });
  });

  // Incoming signed webhook endpoint (verifies HMAC-SHA256 + timestamp replay + idempotency)
  app.post('/api/platforms/webhooks/:platform/:restaurantId', (req: Request & { rawBody?: Buffer }, res: Response) => {
    const rawPlatform = String(req.params.platform || '');
    const restaurantId = sanitizeId(req.params.restaurantId, 128);
    if (!isValidPlatformKey(rawPlatform) || !restaurantId) {
      res.status(400).json({ ok: false, error: 'Invalid platform or restaurant ID.' });
      return;
    }

    const cfg = SERVER_PLATFORM_CONFIG[rawPlatform];
    const secret = (process.env[cfg.webhookSecretEnv] || '').trim();
    if (!secret) {
      res.status(503).json({
        ok: false,
        status: 'pending_approval',
        error: `Webhook secret ${cfg.webhookSecretEnv} is not configured on the server. Incoming payloads are blocked for security.`,
      });
      return;
    }

    const sig = req.header(cfg.signatureHeader);
    const rawBuf = req.rawBody ?? Buffer.from(JSON.stringify(req.body || {}));
    if (!verifyHmacSignature(rawBuf, secret, sig)) {
      res.status(401).json({
        ok: false,
        signatureVerified: false,
        error: 'Invalid or missing webhook HMAC-SHA256 signature.',
      });
      return;
    }

    // Optional timestamp replay guard (5-minute window when header provided)
    const tsHeader = req.header('x-webhook-timestamp');
    if (tsHeader) {
      const tsMs = Number(tsHeader);
      if (Number.isFinite(tsMs) && Math.abs(Date.now() - tsMs) > 300_000) {
        res.status(401).json({ ok: false, error: 'Webhook timestamp outside 5-minute replay window.' });
        return;
      }
    }

    const externalOrderId = sanitizeId(req.body?.externalOrderId || req.body?.order_id, 80);
    const eventType = sanitizeId(req.body?.eventType || req.body?.event || 'order_created', 40) || 'order_created';
    if (!externalOrderId) {
      res.status(400).json({ ok: false, error: 'Missing externalOrderId in webhook payload.' });
      return;
    }

    const idempotencyKey = `${rawPlatform}:${restaurantId}:${externalOrderId}:${eventType}`;
    const isFresh = rememberIdempotencyKey(idempotencyKey);
    if (!isFresh) {
      res.status(200).json({
        ok: true,
        duplicate: true,
        idempotencyKey,
        message: 'Duplicate webhook safely ignored.',
      });
      return;
    }

    res.status(202).json({
      ok: true,
      signatureVerified: true,
      duplicate: false,
      platform: rawPlatform,
      restaurantId,
      externalOrderId,
      eventType,
      idempotencyKey,
      receivedAt: Date.now(),
      note: 'Signature verified. Order persisted only when linked to an active authorized restaurant session.',
    });
  });

  app.post('/api/platforms/sync-menu', async (req: Request, res: Response) => {
    const authCtx = await requireRestaurantOwner(req, res);
    if (!authCtx) return;
    const rawKey = String(req.body?.providerKey || '');
    if (!isValidPlatformKey(rawKey)) {
      res.status(400).json({ ok: false, error: 'Unsupported platform key.' });
      return;
    }
    const cfg = SERVER_PLATFORM_CONFIG[rawKey];
    const baseUrl = (process.env[cfg.baseUrlEnv] || '').trim();
    const apiKey = (process.env[cfg.apiKeyEnv] || '').trim();
    if (!baseUrl || !apiKey) {
      res.status(200).json({
        ok: false,
        connected: false,
        optional: true,
        status: rawKey === 'flipkart' ? 'not_available' : 'not_connected',
        message: NOT_CONNECTED_MESSAGE,
      });
      return;
    }
    res.status(202).json({
      ok: false,
      connected: false,
      status: 'approval_pending',
      message: `${cfg.displayName} partner credentials detected, but live catalog schema adapter awaits official partner approval.`,
    });
  });

  app.post('/api/platforms/update-order-status', async (req: Request, res: Response) => {
    const authCtx = await requireRestaurantOwner(req, res);
    if (!authCtx) return;
    const rawKey = String(req.body?.providerKey || '');
    if (!isValidPlatformKey(rawKey)) {
      res.status(400).json({ ok: false, error: 'Unsupported platform key.' });
      return;
    }
    const cfg = SERVER_PLATFORM_CONFIG[rawKey];
    const baseUrl = (process.env[cfg.baseUrlEnv] || '').trim();
    const apiKey = (process.env[cfg.apiKeyEnv] || '').trim();
    if (!baseUrl || !apiKey) {
      res.status(200).json({
        ok: false,
        connected: false,
        optional: true,
        status: rawKey === 'flipkart' ? 'not_available' : 'not_connected',
        message: NOT_CONNECTED_MESSAGE,
      });
      return;
    }
    res.status(202).json({
      ok: false,
      connected: false,
      status: 'pending_api',
      message: `Live status push adapter for ${cfg.displayName} awaits certified partner endpoint mapping.`,
    });
  });

  // ==================== HINDI BILL PUNCHLINES ====================

  app.post('/api/punchlines/generate', async (req, res) => {
    const user = await requireVerifiedUser(req, res);
    if (!user) return;
    const apiKey = process.env.GEMINI_API_KEY;
    const rawCount = Number(req.body?.count ?? 15);
    const count = Math.min(40, Math.max(5, Number.isFinite(rawCount) ? rawCount : 15));
    const excludeList = Array.isArray(req.body?.excludeNormalized)
      ? (req.body.excludeNormalized as unknown[])
          .filter((v): v is string => typeof v === 'string')
          .slice(0, 200)
      : [];
    const excludeSet = new Set(excludeList);

    const requestedCategories = Array.isArray(req.body?.categories)
      ? (req.body.categories as unknown[]).filter(
          (c): c is string => typeof c === 'string' && VALID_CATEGORIES.has(c)
        )
      : [];
    const categoryPool =
      requestedCategories.length > 0
        ? requestedCategories
        : Array.from(VALID_CATEGORIES);

    if (!apiKey || !apiKey.trim()) {
      res.json({ lines: [], source: 'fallback', aiAvailable: false });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const systemInstruction = [
        'You are a creative Hindi food & cafe copywriter for VendorEase.',
        'Generate genuinely original, crisp, conversational, warm, witty Hindi one-line restaurant bill punchlines in clean Devanagari script.',
        'Tone: playful foodie wit, hunger jokes, pizza cravings, cold drinks, dessert love, group dining, chef appreciation, billing humor, weekend/late-night vibes.',
        'Rules:',
        '- Each punchline must be 5 to 16 words long.',
        '- NEVER mention Zomato, Swiggy, or copy famous brand slogans.',
        '- Keep it culturally warm, respectful, and family-friendly.',
        '- Do not repeat any sentence or closely paraphrase anything in the avoid list.',
      ].join('\n');

      const prompt = [
        `Generate ${count} brand-new unique Hindi restaurant bill punchlines distributed across these categories: ${categoryPool.join(', ')}.`,
        excludeList.length > 0
          ? `Avoid repeating or paraphrasing these recent normalized phrases:\n${excludeList
              .slice(-45)
              .join('\n')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: prompt,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              lines: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    text: { type: 'string' },
                    category: { type: 'string' },
                  },
                  required: ['text', 'category'],
                },
              },
            },
            required: ['lines'],
          },
        },
        store: false,
      });

      const rawText = interaction.output_text ?? '';
      let parsedLines: Array<{ text?: unknown; category?: unknown }> = [];
      if (rawText) {
        const parsed = JSON.parse(rawText) as {
          lines?: Array<{ text?: unknown; category?: unknown }>;
        };
        if (Array.isArray(parsed.lines)) {
          parsedLines = parsed.lines;
        }
      }

      const uniqueResults: Array<{ text: string; category: string }> = [];
      for (const item of parsedLines) {
        if (typeof item?.text !== 'string') continue;
        const text = item.text.trim().slice(0, 220);
        if (text.length < 6) continue;
        const norm = normalizeHindiLine(text);
        if (!norm || excludeSet.has(norm)) continue;
        excludeSet.add(norm);
        const category =
          typeof item.category === 'string' && VALID_CATEGORIES.has(item.category)
            ? item.category
            : categoryPool[uniqueResults.length % categoryPool.length];
        uniqueResults.push({ text, category });
      }

      res.json({
        lines: uniqueResults,
        source: 'gemini',
        aiAvailable: true,
      });
    } catch (err) {
      console.error('Gemini punchline generation failed:', err);
      res.json({
        lines: [],
        source: 'fallback',
        aiAvailable: false,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VendorEase server listening on http://0.0.0.0:${PORT} (third-party delivery integrations are optional)`);
  });
}

void createServer();
