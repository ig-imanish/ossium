/**
 * Security Utilities
 * Input validation, sanitization, and attack prevention
 */

/**
 * Sanitize user input to prevent injection attacks
 */
export function sanitizeInput(input: string): string {
  if (!input) return '';
  
  // Remove potentially dangerous characters
  return input
    .replace(/[<>]/g, '') // Remove angle brackets (XSS prevention)
    .replace(/[';"`]/g, '') // Remove quotes (SQL injection prevention)
    .trim()
    .substring(0, 500); // Limit length
}

/**
 * Validate GitHub URL format
 */
export function isValidGitHubUrl(url: string): boolean {
  try {
    const urlObj = new URL(url);
    return (
      (urlObj.hostname === 'github.com' || urlObj.hostname === 'www.github.com') &&
      urlObj.protocol === 'https:'
    );
  } catch {
    return false;
  }
}

/**
 * Validate search query
 */
export function isValidSearchQuery(query: string): boolean {
  if (!query) return true; // Empty query is valid
  
  // Check for suspicious patterns
  const suspiciousPatterns = [
    /<script/i,
    /javascript:/i,
    /on\w+=/i, // Event handlers like onclick=
    /\.\.\//,  // Directory traversal
    /\0/,      // Null bytes
  ];
  
  return !suspiciousPatterns.some(pattern => pattern.test(query));
}

/**
 * Detect potential DDoS patterns
 */
export function detectSuspiciousActivity(
  requests: Array<{ timestamp: number; ip: string }>
): boolean {
  const now = Date.now();
  const recentWindow = 10 * 1000; // 10 seconds
  
  // Count requests from same IP in recent window
  const ipCounts = new Map<string, number>();
  
  for (const req of requests) {
    if (now - req.timestamp >= recentWindow) continue;
    ipCounts.set(req.ip, (ipCounts.get(req.ip) || 0) + 1);
  }
  
  // Flag if any IP has more than 50 requests in 10 seconds
  return Array.from(ipCounts.values()).some(count => count > 50);
}

/**
 * Generate a secure random string
 */
export function generateSecureToken(length: number = 32): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  const randomValues = new Uint8Array(length);
  crypto.getRandomValues(randomValues);
  
  for (let i = 0; i < length; i++) {
    result += chars[randomValues[i] % chars.length];
  }
  
  return result;
}

/**
 * Validate pagination parameters
 */
export function validatePagination(page: number, perPage: number): {
  isValid: boolean;
  sanitizedPage: number;
  sanitizedPerPage: number;
} {
  const sanitizedPage = Math.max(1, Math.min(page, 100)); // Max 100 pages
  const sanitizedPerPage = Math.max(1, Math.min(perPage, 100)); // Max 100 items per page
  
  return {
    isValid: page === sanitizedPage && perPage === sanitizedPerPage,
    sanitizedPage,
    sanitizedPerPage,
  };
}

/**
 * True when a state-changing request was sent by a page on another site (CSRF).
 * Browsers name the sender in Sec-Fetch-Site or Origin on these methods.
 * Webhooks and scripts send neither, and no browser adds its cookies to them.
 */
export function isCrossSiteWrite(method: string, headers: Headers): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return false;

  const site = headers.get('sec-fetch-site');
  if (site !== null) return site !== 'same-origin' && site !== 'none';

  const origin = headers.get('origin');
  if (origin === null) return false;
  try {
    return new URL(origin).host !== headers.get('host');
  } catch {
    return true; // "null" or malformed
  }
}

/**
 * Check if origin is allowed (CORS)
 */
export function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return true; // Same-origin requests
  
  const allowedOrigins = [
    process.env.NEXT_PUBLIC_APP_URL,
    'http://localhost:3000',
    'http://localhost:3001',
  ].filter(Boolean);
  
  return allowedOrigins.some(allowed => origin === allowed || origin.startsWith(allowed || ''));
}
