import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface RdapCacheEntry {
  expiresAt: number;
  payload: DomainAgeResponse;
}

interface DomainAgeResponse {
  domain: string;
  available: boolean;
  domainAgeDays: number | null;
  registrationDate: string | null;
  registrar: string | null;
  source: 'rdap' | 'unavailable';
  reason?: string;
}

const rdapCache = new Map<string, RdapCacheEntry>();
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;

const MULTI_PART_TLDS = new Set([
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk',
  'com.au', 'net.au', 'org.au', 'edu.au',
  'co.in', 'net.in', 'org.in', 'ac.in', 'gov.in',
  'co.jp', 'ne.jp', 'or.jp', 'ac.jp',
  'com.br', 'net.br', 'org.br',
  'com.cn', 'net.cn', 'org.cn',
  'co.nz', 'co.za', 'com.mx', 'com.sg', 'com.hk',
]);

const RESERVED_TLDS = new Set([
  'local', 'localhost', 'internal', 'lan', 'home', 'arpa', 'invalid', 'test', 'example',
]);

function extractValidRegistrableDomain(rawInput: string): string | null {
  const trimmed = rawInput.trim().toLowerCase();
  if (!trimmed || trimmed.length > 253) return null;

  // Reject any whitespace, protocol characters, slashes, colons, credentials, or IP literals
  if (!/^[a-z0-9.-]+$/.test(trimmed)) return null;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(trimmed)) return null;
  if (trimmed.startsWith('.') || trimmed.endsWith('.') || trimmed.includes('..')) return null;

  const labels = trimmed.split('.');
  if (labels.length < 2) return null;

  for (const label of labels) {
    if (!label || label.length > 63) return null;
    if (label.startsWith('-') || label.endsWith('-')) return null;
    if (!/^[a-z0-9-]+$/.test(label)) return null;
  }

  const tld = labels[labels.length - 1];
  if (tld.length < 2 || /^\d+$/.test(tld) || RESERVED_TLDS.has(tld)) return null;

  const lastTwo = labels.slice(-2).join('.');
  if (MULTI_PART_TLDS.has(lastTwo) && labels.length >= 3) {
    return labels.slice(-3).join('.');
  }
  return lastTwo;
}

function parseRdapPayload(domain: string, data: unknown): DomainAgeResponse {
  if (!data || typeof data !== 'object') {
    return {
      domain,
      available: false,
      domainAgeDays: null,
      registrationDate: null,
      registrar: null,
      source: 'unavailable',
      reason: 'RDAP response did not include registration metadata.',
    };
  }

  const record = data as {
    events?: Array<{ eventAction?: string; eventDate?: string }>;
    entities?: Array<{
      roles?: string[];
      vcardArray?: [string, Array<[string, Record<string, unknown>, string, unknown]>];
    }>;
  };

  let registrationDate: string | null = null;
  if (Array.isArray(record.events)) {
    const regEvent = record.events.find(
      (ev) =>
        typeof ev?.eventAction === 'string' &&
        (ev.eventAction.toLowerCase() === 'registration' ||
          ev.eventAction.toLowerCase() === 'registered')
    );
    if (regEvent && typeof regEvent.eventDate === 'string') {
      const parsed = Date.parse(regEvent.eventDate);
      if (!Number.isNaN(parsed)) {
        registrationDate = new Date(parsed).toISOString();
      }
    }
  }

  let registrar: string | null = null;
  if (Array.isArray(record.entities)) {
    const registrarEntity = record.entities.find(
      (ent) => Array.isArray(ent?.roles) && ent.roles.includes('registrar')
    );
    const vcard = registrarEntity?.vcardArray?.[1];
    if (Array.isArray(vcard)) {
      const fnEntry = vcard.find((item) => Array.isArray(item) && item[0] === 'fn');
      if (fnEntry && typeof fnEntry[3] === 'string') {
        registrar = fnEntry[3].slice(0, 120);
      }
    }
  }

  if (!registrationDate) {
    return {
      domain,
      available: false,
      domainAgeDays: null,
      registrationDate: null,
      registrar,
      source: 'unavailable',
      reason: 'Registry did not disclose a registration timestamp via RDAP.',
    };
  }

  const ageMs = Date.now() - Date.parse(registrationDate);
  const domainAgeDays = Math.max(0, Math.floor(ageMs / (1000 * 60 * 60 * 24)));

  return {
    domain,
    available: true,
    domainAgeDays,
    registrationDate,
    registrar,
    source: 'rdap',
  };
}

function setCachedResult(domain: string, payload: DomainAgeResponse) {
  if (rdapCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = rdapCache.keys().next().value;
    if (oldestKey) rdapCache.delete(oldestKey);
  }
  rdapCache.set(domain, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    payload,
  });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/domain-age', async (req, res) => {
    const rawDomain = typeof req.query.domain === 'string' ? req.query.domain : '';
    const domain = extractValidRegistrableDomain(rawDomain);

    if (!domain) {
      res.status(400).json({
        domain: rawDomain.slice(0, 120),
        available: false,
        domainAgeDays: null,
        registrationDate: null,
        registrar: null,
        source: 'unavailable',
        reason: 'Provide a valid public hostname (IP addresses and internal hosts do not have RDAP registration dates).',
      });
      return;
    }

    const cached = rdapCache.get(domain);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);

    try {
      // Strictly query the allowlisted IANA/RDAP public lookup endpoint only
      const rdapUrl = new URL(`https://rdap.org/domain/${encodeURIComponent(domain)}`);
      const response = await fetch(rdapUrl.toString(), {
        headers: {
          Accept: 'application/rdap+json, application/json',
          'User-Agent': 'PhishLens-Research-Client/1.0',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        const fallback: DomainAgeResponse = {
          domain,
          available: false,
          domainAgeDays: null,
          registrationDate: null,
          registrar: null,
          source: 'unavailable',
          reason:
            response.status === 404
              ? 'Domain not found in public RDAP registry (may be unregistered or freshly created).'
              : `RDAP registry returned status ${response.status}.`,
        };
        setCachedResult(domain, fallback);
        res.json(fallback);
        return;
      }

      const text = await response.text();
      if (text.length > 512_000) {
        throw new Error('RDAP payload exceeded size limit');
      }
      const parsedJson: unknown = JSON.parse(text);
      const result = parseRdapPayload(domain, parsedJson);
      setCachedResult(domain, result);
      res.json(result);
    } catch {
      const fallback: DomainAgeResponse = {
        domain,
        available: false,
        domainAgeDays: null,
        registrationDate: null,
        registrar: null,
        source: 'unavailable',
        reason: 'Live RDAP lookup timed out or registry unavailable.',
      };
      res.json(fallback);
    } finally {
      clearTimeout(timeout);
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PhishLens server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
