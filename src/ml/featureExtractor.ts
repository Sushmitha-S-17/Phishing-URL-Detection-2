import {
  ExtractedUrlAnalysis,
  FeatureDefinition,
  FeatureKey,
  FeatureMap,
  SpecialCharBreakdown,
  UrlSegmentToken,
} from './types';

export const FEATURE_DEFINITIONS: FeatureDefinition[] = [
  {
    key: 'urlLength',
    label: 'URL Length',
    shortLabel: 'URL Length',
    category: 'Length & Structure',
    unit: 'chars',
    isBinary: false,
    description: 'Total character count of the full URL string. Attackers pad URLs beyond 54-75 chars to obscure the true domain.',
    higherMeansPhishing: true,
  },
  {
    key: 'hostnameLength',
    label: 'Hostname Length',
    shortLabel: 'Host Length',
    category: 'Length & Structure',
    unit: 'chars',
    isBinary: false,
    description: 'Length of the domain and subdomain string. Spoofed multi-subdomain hosts are significantly longer than clean domains.',
    higherMeansPhishing: true,
  },
  {
    key: 'pathQueryLength',
    label: 'Path & Query Length',
    shortLabel: 'Path + Query',
    category: 'Length & Structure',
    unit: 'chars',
    isBinary: false,
    description: 'Combined character length of path segments and query parameters.',
    higherMeansPhishing: true,
  },
  {
    key: 'specialCharCount',
    label: 'Special Character Count',
    shortLabel: 'Special Chars',
    category: 'Special Characters',
    unit: 'count',
    isBinary: false,
    description: 'Frequency of structural delimiters and obfuscation symbols (@, -, _, ?, =, %, &, !, ~, *, extra //).',
    higherMeansPhishing: true,
  },
  {
    key: 'hasIpAddress',
    label: 'IP Address in URL',
    shortLabel: 'IP in URL',
    category: 'Host & Domain',
    unit: 'flag',
    isBinary: true,
    description: 'Detects raw IPv4, hexadecimal IP, decimal integer IP, or IPv6 literal in the authority host instead of a registered domain.',
    higherMeansPhishing: true,
  },
  {
    key: 'domainAgeDays',
    label: 'Domain Age',
    shortLabel: 'Domain Age',
    category: 'Host & Domain',
    unit: 'days',
    isBinary: false,
    description: 'Days elapsed since domain registration. Phishing domains are typically newly registered (< 180 days), whereas legitimate sites are aged.',
    higherMeansPhishing: false,
  },
  {
    key: 'subdomainCount',
    label: 'Subdomain Depth',
    shortLabel: 'Subdomains',
    category: 'Host & Domain',
    unit: 'levels',
    isBinary: false,
    description: 'Number of subdomain labels preceding the registrable root domain (e.g. login.secure.verify.example.xyz has depth 3).',
    higherMeansPhishing: true,
  },
  {
    key: 'isHttps',
    label: 'HTTPS Protocol',
    shortLabel: 'HTTPS',
    category: 'Host & Domain',
    unit: 'flag',
    isBinary: true,
    description: 'Indicates encrypted HTTPS scheme. While modern phishing also adopts free TLS, plain HTTP login links remain heavily phishing-skewed.',
    higherMeansPhishing: false,
  },
  {
    key: 'hasAtSymbol',
    label: 'At-Symbol (@) Presence',
    shortLabel: '@ Symbol',
    category: 'Special Characters',
    unit: 'flag',
    isBinary: true,
    description: 'Presence of "@" in the URL authority, which causes browsers to discard text before "@" as userinfo and navigate to the trailing host.',
    higherMeansPhishing: true,
  },
  {
    key: 'hasHyphenInDomain',
    label: 'Hyphen in Root Domain',
    shortLabel: 'Domain Hyphen',
    category: 'Special Characters',
    unit: 'flag',
    isBinary: true,
    description: 'Prefix/suffix hyphens in the registrable domain (e.g. paypal-secure-login.com) used to mimic trusted brands.',
    higherMeansPhishing: true,
  },
  {
    key: 'hasDoubleSlashRedirect',
    label: 'Double-Slash Redirect',
    shortLabel: '// Redirect',
    category: 'Special Characters',
    unit: 'flag',
    isBinary: true,
    description: 'Occurrence of "//" beyond the protocol header (index > 7), commonly signaling open-redirect chains.',
    higherMeansPhishing: true,
  },
  {
    key: 'isShortened',
    label: 'URL Shortener Service',
    shortLabel: 'Shortener',
    category: 'Host & Domain',
    unit: 'flag',
    isBinary: true,
    description: 'Matches known link-shortening hosts (bit.ly, tinyurl.com, t.co, rb.gy, etc.) that conceal final destinations.',
    higherMeansPhishing: true,
  },
  {
    key: 'hasSuspiciousTld',
    label: 'High-Abuse TLD',
    shortLabel: 'Risky TLD',
    category: 'Host & Domain',
    unit: 'flag',
    isBinary: true,
    description: 'Top-level domains disproportionately observed in phishing campaigns (.xyz, .tk, .ml, .ga, .cf, .gq, .top, .click, .zip, .work, .support, .cfd).',
    higherMeansPhishing: true,
  },
  {
    key: 'urlEntropy',
    label: 'Shannon String Entropy',
    shortLabel: 'Entropy',
    category: 'Lexical & Threat',
    unit: 'bits',
    isBinary: false,
    description: 'Character-level Shannon entropy H(s) = -sum(p log2 p). High entropy correlates with randomized phishing paths and obfuscated session tokens.',
    higherMeansPhishing: true,
  },
  {
    key: 'suspiciousKeywordCount',
    label: 'Phishing Lure Keywords',
    shortLabel: 'Lure Keywords',
    category: 'Lexical & Threat',
    unit: 'matches',
    isBinary: false,
    description: 'Trie-matched security/credential lure tokens (verify, login, secure, update, suspended, wallet, confirm, unlock, billing).',
    higherMeansPhishing: true,
  },
  {
    key: 'brandImpersonation',
    label: 'Brand Mismatch Signal',
    shortLabel: 'Brand Spoof',
    category: 'Lexical & Threat',
    unit: 'flag',
    isBinary: true,
    description: 'A major brand name appears in the subdomain, domain hyphenation, or path while the actual registrable root domain belongs to an unrelated host.',
    higherMeansPhishing: true,
  },
  {
    key: 'digitRatioHost',
    label: 'Hostname Digit Ratio',
    shortLabel: 'Host Digits',
    category: 'Lexical & Threat',
    unit: 'ratio',
    isBinary: false,
    description: 'Proportion of numeric digits inside the hostname (e.g. server-9842-auth.xyz or IP literals).',
    higherMeansPhishing: true,
  },
  {
    key: 'hasPunycode',
    label: 'Punycode / Homograph',
    shortLabel: 'Punycode',
    category: 'Lexical & Threat',
    unit: 'flag',
    isBinary: true,
    description: 'Detects "xn--" ASCII-compatible encoding labels frequently leveraged in IDN homograph spoofing attacks.',
    higherMeansPhishing: true,
  },
];

export const FEATURE_KEYS: FeatureKey[] = FEATURE_DEFINITIONS.map((f) => f.key);

// DSA I (Strings): Trie data structure for O(n) multi-pattern token matching
interface TrieNode {
  children: Map<string, TrieNode>;
  terminalWord: string | null;
}

class KeywordTrie {
  private root: TrieNode = { children: new Map(), terminalWord: null };

  constructor(words: string[]) {
    for (const raw of words) {
      const word = raw.toLowerCase();
      let node = this.root;
      for (let i = 0; i < word.length; i++) {
        const ch = word[i];
        let next = node.children.get(ch);
        if (!next) {
          next = { children: new Map(), terminalWord: null };
          node.children.set(ch, next);
        }
        node = next;
      }
      node.terminalWord = word;
    }
  }

  findMatches(text: string): string[] {
    const lower = text.toLowerCase();
    const found = new Set<string>();
    for (let i = 0; i < lower.length; i++) {
      let node: TrieNode | undefined = this.root;
      for (let j = i; j < lower.length; j++) {
        node = node.children.get(lower[j]);
        if (!node) break;
        if (node.terminalWord) {
          found.add(node.terminalWord);
        }
      }
    }
    return Array.from(found);
  }
}

const PHISHING_KEYWORDS = [
  'login',
  'signin',
  'verify',
  'verification',
  'secure',
  'security',
  'account',
  'update',
  'confirm',
  'banking',
  'wallet',
  'password',
  'credential',
  'suspended',
  'locked',
  'unlock',
  'billing',
  'invoice',
  'webscr',
  'cmd',
  'authenticate',
  'recover',
  'support',
  'alert',
  'urgent',
  'validate',
  'reset',
  'sso',
  'oauth',
  'kyc',
];

const PROTECTED_BRANDS: Record<string, string[]> = {
  paypal: ['paypal.com'],
  apple: ['apple.com', 'icloud.com'],
  microsoft: ['microsoft.com', 'live.com', 'outlook.com', 'office.com', 'azure.com'],
  google: ['google.com', 'gmail.com', 'googleapis.com', 'youtube.com', 'android.com'],
  amazon: ['amazon.com', 'aws.amazon.com', 'amazon.co.uk', 'amazon.in'],
  netflix: ['netflix.com'],
  chase: ['chase.com'],
  bankofamerica: ['bankofamerica.com'],
  wellsfargo: ['wellsfargo.com'],
  citibank: ['citi.com', 'citibank.com'],
  dropbox: ['dropbox.com'],
  instagram: ['instagram.com'],
  facebook: ['facebook.com', 'meta.com'],
  whatsapp: ['whatsapp.com'],
  linkedin: ['linkedin.com'],
  github: ['github.com', 'github.io'],
  dhl: ['dhl.com'],
  fedex: ['fedex.com'],
  usps: ['usps.com'],
  binance: ['binance.com'],
  coinbase: ['coinbase.com'],
  stripe: ['stripe.com'],
  adobe: ['adobe.com'],
  steam: ['steampowered.com', 'steamcommunity.com'],
};

const keywordTrie = new KeywordTrie(PHISHING_KEYWORDS);
const brandTrie = new KeywordTrie(Object.keys(PROTECTED_BRANDS));

const SHORTENER_DOMAINS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'goo.gl',
  'ow.ly',
  'is.gd',
  'buff.ly',
  'rb.gy',
  'cutt.ly',
  'shorturl.at',
  'tiny.cc',
  'rebrand.ly',
  'v.gd',
  'bl.ink',
  's.id',
]);

const SUSPICIOUS_TLDS = new Set([
  'xyz',
  'tk',
  'ml',
  'ga',
  'cf',
  'gq',
  'top',
  'click',
  'zip',
  'mov',
  'work',
  'support',
  'cfd',
  'sbs',
  'icu',
  'buzz',
  'rest',
  'fit',
  'cam',
  'monster',
  'quest',
  'club',
  'online',
  'site',
  'live',
  'info',
  'cc',
  'pw',
  'ru',
  'su',
]);

const MULTI_PART_TLDS = new Set([
  'co.uk',
  'org.uk',
  'ac.uk',
  'gov.uk',
  'com.au',
  'net.au',
  'org.au',
  'edu.au',
  'co.in',
  'net.in',
  'org.in',
  'ac.in',
  'gov.in',
  'co.jp',
  'ne.jp',
  'or.jp',
  'com.br',
  'com.cn',
  'co.nz',
  'co.za',
  'com.sg',
]);

const WELL_KNOWN_AGED_DOMAINS: Record<string, number> = {
  'google.com': 10680,
  'github.com': 6990,
  'wikipedia.org': 9460,
  'microsoft.com': 13010,
  'apple.com': 14540,
  'amazon.com': 11730,
  'paypal.com': 9980,
  'stackoverflow.com': 6940,
  'mozilla.org': 10540,
  'cloudflare.com': 6510,
  'nytimes.com': 11980,
  'bbc.co.uk': 11100,
  'mit.edu': 15200,
  'stanford.edu': 15050,
  'harvard.edu': 15020,
  'nasa.gov': 14200,
  'nih.gov': 13800,
  'stripe.com': 11400,
  'netflix.com': 10620,
  'linkedin.com': 8800,
  'dropbox.com': 7850,
  'kaggle.com': 6120,
  'uci.edu': 14650,
  'python.org': 11580,
  'npmjs.com': 5580,
  'openai.com': 4150,
  'chase.com': 10420,
  'wellsfargo.com': 12180,
  'bankofamerica.com': 10310,
  'fedex.com': 12350,
  'dhl.com': 11240,
  'usps.com': 11260,
  'adobe.com': 14620,
  'coursera.org': 5520,
  'arxiv.org': 10180,
  'ieee.org': 14320,
  'acm.org': 14350,
  'reuters.com': 12220,
  'theguardian.com': 10940,
  'reddit.com': 7880,
  'youtube.com': 7970,
  'aws.amazon.com': 11730,
  'docs.python.org': 11580,
};

function isIpLiteral(hostname: string): boolean {
  const clean = hostname.replace(/^\[|\]$/g, '');
  // Standard dotted IPv4
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(clean)) {
    const parts = clean.split('.').map(Number);
    if (parts.every((p) => p >= 0 && p <= 255)) return true;
  }
  // Hexadecimal IPv4 (e.g., 0x7f.0x0.0x0.0x1 or 0x7f000001)
  if (/^(0x[0-9a-f]{1,2}\.){3}0x[0-9a-f]{1,2}$/i.test(clean)) return true;
  if (/^0x[0-9a-f]{8}$/i.test(clean)) return true;
  // Pure decimal 32-bit integer IP (e.g. 3232235777)
  if (/^\d{8,10}$/.test(clean)) return true;
  // IPv6 literal
  if (clean.includes(':') && /^[0-9a-f:]+$/i.test(clean)) return true;
  return false;
}

function splitDomainParts(hostname: string): {
  subdomain: string;
  rootDomain: string;
  domainLabel: string;
  tld: string;
  subdomainCount: number;
} {
  const cleanHost = hostname.toLowerCase().replace(/\.$/, '');
  if (!cleanHost || isIpLiteral(cleanHost)) {
    return {
      subdomain: '',
      rootDomain: cleanHost,
      domainLabel: cleanHost,
      tld: '',
      subdomainCount: 0,
    };
  }

  const labels = cleanHost.split('.').filter(Boolean);
  if (labels.length === 1) {
    return {
      subdomain: '',
      rootDomain: labels[0],
      domainLabel: labels[0],
      tld: '',
      subdomainCount: 0,
    };
  }

  const lastTwo = labels.slice(-2).join('.');
  let tld = labels[labels.length - 1];
  let rootPartsCount = 2;

  if (MULTI_PART_TLDS.has(lastTwo) && labels.length >= 3) {
    tld = lastTwo;
    rootPartsCount = 3;
  }

  const rootLabels = labels.slice(-rootPartsCount);
  const subLabels = labels.slice(0, labels.length - rootPartsCount);
  const filteredSubs = subLabels.filter((s) => s !== 'www');

  return {
    subdomain: subLabels.join('.'),
    rootDomain: rootLabels.join('.'),
    domainLabel: rootLabels[0] ?? '',
    tld,
    subdomainCount: filteredSubs.length,
  };
}

export function computeShannonEntropy(input: string): {
  entropy: number;
  charFrequencyTop: Array<{ char: string; count: number; probability: number }>;
} {
  if (!input.length) {
    return { entropy: 0, charFrequencyTop: [] };
  }
  const counts = new Map<string, number>();
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }

  let entropy = 0;
  const total = input.length;
  const entries: Array<{ char: string; count: number; probability: number }> = [];

  counts.forEach((count, char) => {
    const p = count / total;
    entropy -= p * Math.log2(p);
    entries.push({ char, count, probability: p });
  });

  entries.sort((a, b) => b.count - a.count);
  return {
    entropy: Number(entropy.toFixed(4)),
    charFrequencyTop: entries.slice(0, 10),
  };
}

export function estimateDomainAgeDays(
  rootDomain: string,
  hasIp: boolean,
  hasSuspiciousTld: boolean,
  hasHyphenInDomain: boolean,
  brandImpersonation: boolean
): number {
  if (hasIp) return 0;
  const lower = rootDomain.toLowerCase();
  if (WELL_KNOWN_AGED_DOMAINS[lower] !== undefined) {
    return WELL_KNOWN_AGED_DOMAINS[lower];
  }
  if (lower.endsWith('.gov') || lower.endsWith('.edu') || lower.endsWith('.mil')) {
    return 6200;
  }
  if (brandImpersonation || (hasSuspiciousTld && hasHyphenInDomain)) {
    return 18;
  }
  if (hasSuspiciousTld) {
    return 45;
  }
  if (hasHyphenInDomain) {
    return 140;
  }
  // Neutral moderate estimate when RDAP is unavailable
  return 950;
}

export function extractUrlFeatures(
  rawInput: string,
  options?: {
    domainAgeDays?: number | null;
    domainAgeSource?: 'rdap' | 'dataset' | 'estimated' | 'manual';
    domainRegistrationDate?: string | null;
    domainRegistrar?: string | null;
  }
): ExtractedUrlAnalysis {
  const trimmed = rawInput.trim();
  const hasExplicitScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed);
  const normalizedUrl = hasExplicitScheme ? trimmed : `http://${trimmed}`;

  // Custom string parsing that preserves exact offsets even for malformed phishing URLs
  let scheme = 'http';
  let authority = '';
  let userinfo = '';
  let hostname = '';
  let port = '';
  let path = '';
  let query = '';
  let fragment = '';

  const schemeMatch = normalizedUrl.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//);
  let cursor = 0;
  if (schemeMatch) {
    scheme = schemeMatch[1].toLowerCase();
    cursor = schemeMatch[0].length;
  }

  // Locate authority boundary (/, ?, #)
  let authEnd = normalizedUrl.length;
  for (let i = cursor; i < normalizedUrl.length; i++) {
    const ch = normalizedUrl[i];
    if (ch === '/' || ch === '?' || ch === '#') {
      authEnd = i;
      break;
    }
  }
  authority = normalizedUrl.slice(cursor, authEnd);

  // Split userinfo@host:port
  const atIndex = authority.lastIndexOf('@');
  let hostPort = authority;
  if (atIndex !== -1) {
    userinfo = authority.slice(0, atIndex);
    hostPort = authority.slice(atIndex + 1);
  }

  if (hostPort.startsWith('[')) {
    const closeBracket = hostPort.indexOf(']');
    if (closeBracket !== -1) {
      hostname = hostPort.slice(0, closeBracket + 1).toLowerCase();
      const rest = hostPort.slice(closeBracket + 1);
      if (rest.startsWith(':')) port = rest.slice(1);
    } else {
      hostname = hostPort.toLowerCase();
    }
  } else {
    const colonIdx = hostPort.lastIndexOf(':');
    if (colonIdx !== -1 && /^\d+$/.test(hostPort.slice(colonIdx + 1))) {
      hostname = hostPort.slice(0, colonIdx).toLowerCase();
      port = hostPort.slice(colonIdx + 1);
    } else {
      hostname = hostPort.toLowerCase();
    }
  }

  // Split path, query, fragment
  const remainder = normalizedUrl.slice(authEnd);
  const hashIdx = remainder.indexOf('#');
  const withoutHash = hashIdx !== -1 ? remainder.slice(0, hashIdx) : remainder;
  fragment = hashIdx !== -1 ? remainder.slice(hashIdx + 1) : '';

  const qIdx = withoutHash.indexOf('?');
  path = qIdx !== -1 ? withoutHash.slice(0, qIdx) : withoutHash;
  query = qIdx !== -1 ? withoutHash.slice(qIdx + 1) : '';

  // Domain decomposition
  const hasIp = isIpLiteral(hostname);
  const { subdomain, rootDomain, domainLabel, tld, subdomainCount } = splitDomainParts(hostname);

  // Special character inventory (DSA string pass)
  const specialTargets: Array<{ char: string; label: string }> = [
    { char: '-', label: 'Hyphen (-)' },
    { char: '_', label: 'Underscore (_)' },
    { char: '@', label: 'At Symbol (@)' },
    { char: '?', label: 'Query (?)' },
    { char: '=', label: 'Assign (=)' },
    { char: '&', label: 'Ampersand (&)' },
    { char: '%', label: 'Encoded (%)' },
    { char: '!', label: 'Exclamation (!)' },
    { char: '~', label: 'Tilde (~)' },
    { char: '*', label: 'Asterisk (*)' },
  ];

  const charCounts = new Map<string, number>();
  for (let i = 0; i < normalizedUrl.length; i++) {
    const c = normalizedUrl[i];
    charCounts.set(c, (charCounts.get(c) ?? 0) + 1);
  }

  const specialCharBreakdown: SpecialCharBreakdown[] = specialTargets.map((item) => ({
    char: item.char,
    label: item.label,
    count: charCounts.get(item.char) ?? 0,
  }));

  const afterSchemeIndex = normalizedUrl.indexOf('://');
  const searchDoubleSlashFrom = afterSchemeIndex !== -1 ? afterSchemeIndex + 3 : 0;
  const hasDoubleSlashRedirect = normalizedUrl.indexOf('//', searchDoubleSlashFrom) !== -1;

  if (hasDoubleSlashRedirect) {
    specialCharBreakdown.push({ char: '//', label: 'Redirect (//)', count: 1 });
  }

  const specialCharCount = specialCharBreakdown.reduce((acc, item) => acc + item.count, 0);
  const hasAtSymbol = normalizedUrl.includes('@');
  const hasHyphenInDomain = domainLabel.includes('-') && !domainLabel.startsWith('xn--');
  const hasPunycode = hostname.includes('xn--');
  const isShortened = SHORTENER_DOMAINS.has(rootDomain) || SHORTENER_DOMAINS.has(hostname);
  const lastTldLabel = tld.includes('.') ? tld.split('.').pop() ?? '' : tld;
  const hasSuspiciousTld = SUSPICIOUS_TLDS.has(lastTldLabel);

  // Digit ratio in hostname
  let hostDigits = 0;
  for (let i = 0; i < hostname.length; i++) {
    const code = hostname.charCodeAt(i);
    if (code >= 48 && code <= 57) hostDigits++;
  }
  const digitRatioHost = hostname.length > 0 ? Number((hostDigits / hostname.length).toFixed(4)) : 0;

  // Trie-based keyword & brand impersonation analysis
  const nonRootText = `${userinfo} ${subdomain} ${path} ${query}`;
  const fullInspectText = `${userinfo} ${hostname} ${path} ${query}`;
  const matchedKeywords = keywordTrie.findMatches(fullInspectText);

  const brandCandidates = brandTrie.findMatches(`${userinfo} ${hostname} ${path}`);
  const impersonatedBrands = brandCandidates.filter((brand) => {
    const legitimateDomains = PROTECTED_BRANDS[brand] ?? [];
    const isOfficialRoot = legitimateDomains.some(
      (official) => rootDomain === official || hostname === official || hostname.endsWith(`.${official}`)
    );
    // Flag if brand appears in URL (subdomain, hyphenated domain, userinfo, or path) on a non-official root
    if (isOfficialRoot) return false;
    // Ignore brand appearing solely deep inside an article/documentation slug on known clean non-phishing domains unless in host/userinfo
    const appearsInHostOrUserinfo = `${userinfo}.${hostname}`.toLowerCase().includes(brand);
    const appearsWithLureInPath =
      `${path}?${query}`.toLowerCase().includes(brand) &&
      (matchedKeywords.length > 0 || hasSuspiciousTld || hasIp || subdomainCount >= 2);
    return appearsInHostOrUserinfo || appearsWithLureInPath;
  });

  const brandImpersonation = impersonatedBrands.length > 0 ? 1 : 0;

  // Shannon Entropy over host + path + query (excluding protocol prefix noise)
  const entropyInput = normalizedUrl.slice(searchDoubleSlashFrom);
  const { entropy: urlEntropy, charFrequencyTop } = computeShannonEntropy(entropyInput);

  // Domain age resolution
  const estimatedAge = estimateDomainAgeDays(
    rootDomain,
    hasIp,
    hasSuspiciousTld,
    hasHyphenInDomain,
    brandImpersonation === 1
  );
  const resolvedDomainAge =
    options?.domainAgeDays !== undefined && options.domainAgeDays !== null
      ? Math.max(0, Math.round(options.domainAgeDays))
      : estimatedAge;
  const domainAgeSource =
    options?.domainAgeDays !== undefined && options.domainAgeDays !== null
      ? options.domainAgeSource ?? 'dataset'
      : 'estimated';

  const features: FeatureMap = {
    urlLength: normalizedUrl.length,
    hostnameLength: hostname.length,
    pathQueryLength: path.length + (query ? query.length + 1 : 0),
    specialCharCount,
    hasIpAddress: hasIp ? 1 : 0,
    domainAgeDays: resolvedDomainAge,
    subdomainCount,
    isHttps: scheme === 'https' ? 1 : 0,
    hasAtSymbol: hasAtSymbol ? 1 : 0,
    hasHyphenInDomain: hasHyphenInDomain ? 1 : 0,
    hasDoubleSlashRedirect: hasDoubleSlashRedirect ? 1 : 0,
    isShortened: isShortened ? 1 : 0,
    hasSuspiciousTld: hasSuspiciousTld ? 1 : 0,
    urlEntropy,
    suspiciousKeywordCount: matchedKeywords.length,
    brandImpersonation,
    digitRatioHost,
    hasPunycode: hasPunycode ? 1 : 0,
  };

  // Build exact character-indexed string anatomy segments
  const segments: UrlSegmentToken[] = [];
  let pos = 0;

  if (schemeMatch) {
    segments.push({
      text: scheme,
      type: 'scheme',
      start: 0,
      end: scheme.length,
      risk: scheme === 'https' ? 'neutral' : 'caution',
      note: scheme === 'https' ? 'Encrypted TLS scheme' : 'Unencrypted HTTP scheme',
    });
    segments.push({
      text: '://',
      type: 'separator',
      start: scheme.length,
      end: scheme.length + 3,
      risk: 'neutral',
    });
    pos = scheme.length + 3;
  }

  if (userinfo) {
    segments.push({
      text: userinfo,
      type: 'userinfo',
      start: pos,
      end: pos + userinfo.length,
      risk: 'high',
      note: 'Userinfo before "@" hides the real destination host',
    });
    pos += userinfo.length;
    segments.push({
      text: '@',
      type: 'separator',
      start: pos,
      end: pos + 1,
      risk: 'high',
      note: 'Authority credential delimiter (@) — high phishing indicator',
    });
    pos += 1;
  }

  if (hasIp) {
    segments.push({
      text: hostname,
      type: 'domain',
      start: pos,
      end: pos + hostname.length,
      risk: 'high',
      note: 'Raw IP literal used instead of a registered domain',
    });
    pos += hostname.length;
  } else {
    if (subdomain) {
      const subRisk =
        subdomainCount >= 2 || impersonatedBrands.some((b) => subdomain.includes(b))
          ? 'high'
          : subdomainCount === 1 && subdomain !== 'www'
            ? 'caution'
            : 'neutral';
      segments.push({
        text: subdomain,
        type: 'subdomain',
        start: pos,
        end: pos + subdomain.length,
        risk: subRisk,
        note:
          subRisk === 'high'
            ? `Deep or brand-spoofing subdomain (${subdomainCount} level${subdomainCount > 1 ? 's' : ''})`
            : 'Subdomain prefix',
      });
      pos += subdomain.length;
      segments.push({
        text: '.',
        type: 'separator',
        start: pos,
        end: pos + 1,
        risk: 'neutral',
      });
      pos += 1;
    }

    if (domainLabel) {
      const domRisk =
        hasPunycode || brandImpersonation
          ? 'high'
          : hasHyphenInDomain || isShortened
            ? 'caution'
            : 'neutral';
      segments.push({
        text: domainLabel,
        type: 'domain',
        start: pos,
        end: pos + domainLabel.length,
        risk: domRisk,
        note: hasPunycode
          ? 'Punycode (xn--) homograph label'
          : isShortened
            ? 'URL shortening domain'
            : hasHyphenInDomain
              ? 'Hyphenated registrable domain'
              : 'Registrable root domain',
      });
      pos += domainLabel.length;
    }

    if (tld) {
      segments.push({
        text: '.',
        type: 'separator',
        start: pos,
        end: pos + 1,
        risk: 'neutral',
      });
      pos += 1;
      segments.push({
        text: tld,
        type: 'tld',
        start: pos,
        end: pos + tld.length,
        risk: hasSuspiciousTld ? 'high' : 'neutral',
        note: hasSuspiciousTld ? 'High-abuse TLD commonly seen in phishing' : 'Top-level domain',
      });
      pos += tld.length;
    }
  }

  if (port) {
    segments.push({
      text: `:${port}`,
      type: 'port',
      start: pos,
      end: pos + port.length + 1,
      risk: port !== '443' && port !== '80' ? 'caution' : 'neutral',
      note: `Explicit port ${port}`,
    });
    pos += port.length + 1;
  }

  if (path) {
    const pathKeywords = keywordTrie.findMatches(path);
    const pathRisk =
      hasDoubleSlashRedirect || pathKeywords.length >= 2
        ? 'high'
        : pathKeywords.length === 1 || path.length > 45
          ? 'caution'
          : 'neutral';
    segments.push({
      text: path,
      type: 'path',
      start: pos,
      end: pos + path.length,
      risk: pathRisk,
      note:
        pathKeywords.length > 0
          ? `Contains lure tokens: ${pathKeywords.join(', ')}`
          : hasDoubleSlashRedirect
            ? 'Contains "//" redirect sequence in path'
            : 'Resource path',
    });
    pos += path.length;
  }

  if (query) {
    const queryKeywords = keywordTrie.findMatches(query);
    segments.push({
      text: `?${query}`,
      type: 'query',
      start: pos,
      end: pos + query.length + 1,
      risk: query.length > 50 || queryKeywords.length >= 2 ? 'caution' : 'neutral',
      note: `Query string (${query.length} chars)`,
    });
    pos += query.length + 1;
  }

  if (fragment) {
    segments.push({
      text: `#${fragment}`,
      type: 'fragment',
      start: pos,
      end: pos + fragment.length + 1,
      risk: 'neutral',
      note: 'URL fragment',
    });
  }

  // Keep reference to nonRootText to guarantee consistent lexical signals
  void nonRootText;

  return {
    rawUrl: trimmed,
    normalizedUrl,
    scheme,
    hostname,
    rootDomain,
    tld,
    subdomain,
    path,
    query,
    features,
    featureVector: FEATURE_KEYS.map((k) => features[k]),
    segments,
    matchedKeywords,
    impersonatedBrands,
    specialCharBreakdown,
    charFrequencyTop,
    domainAgeSource,
    domainRegistrationDate: options?.domainRegistrationDate ?? null,
    domainRegistrar: options?.domainRegistrar ?? null,
  };
}
