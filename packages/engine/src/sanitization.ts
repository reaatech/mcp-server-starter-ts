import { envConfig } from '@reaatech/mcp-server-core';
import { logMiddlewareEvent } from '@reaatech/mcp-server-observability';
import type { NextFunction, Request, Response } from 'express';

const DANGEROUS_ELEMENTS = [
  { tag: 'script', description: 'script tags' },
  { tag: 'iframe', description: 'iframe tags' },
  { tag: 'object', description: 'object/embed/applet tags' },
  { tag: 'embed', description: 'object/embed/applet tags' },
  { tag: 'applet', description: 'object/embed/applet tags' },
] as const;

function stripElement(input: string, tag: string): { text: string; removed: boolean } {
  const lower = input.toLowerCase();
  const openToken = `<${tag}`;
  const closeToken = `</${tag}`;
  let text = '';
  let cursor = 0;
  let removed = false;

  while (cursor < input.length) {
    const open = lower.indexOf(openToken, cursor);
    if (open < 0) {
      text += input.slice(cursor);
      break;
    }
    const boundary = input[open + openToken.length] ?? '';
    if (boundary && !'>/ \t\r\n'.includes(boundary)) {
      text += input.slice(cursor, open + openToken.length);
      cursor = open + openToken.length;
      continue;
    }

    text += input.slice(cursor, open);
    const openEnd = lower.indexOf('>', open + openToken.length);
    if (openEnd < 0) {
      removed = true;
      cursor = input.length;
      break;
    }
    const close = lower.indexOf(closeToken, openEnd + 1);
    if (close < 0) {
      removed = true;
      cursor = input.length;
      break;
    }
    const closeEnd = lower.indexOf('>', close + closeToken.length);
    if (closeEnd < 0) {
      removed = true;
      cursor = input.length;
      break;
    }
    removed = true;
    cursor = closeEnd + 1;
  }

  return { text, removed };
}

const INJECTION_PATTERNS: { pattern: RegExp; description: string }[] = [
  {
    pattern: /javascript\s*:/gi,
    description: 'javascript: protocol',
  },
  {
    pattern: /on\w+\s*=\s*["'][^"']*["']/gi,
    description: 'inline event handlers',
  },
  {
    pattern: /on\w+\s*=\s*[^\s"'][^\s]*/gi,
    description: 'inline event handlers (unquoted)',
  },
  {
    pattern: /data\s*:\s*(text\/html|application\/xhtml\+xml)/gi,
    description: 'data URI with HTML',
  },
  {
    pattern: /<svg[^>]*>[\s\S]*?<script/gi,
    description: 'SVG with script',
  },
  {
    pattern: /\bignore\s+previous\s+instructions\b/gi,
    description: 'prompt injection phrase',
  },
  {
    pattern: /\bforget\s+all\s+(previous|prior)\s+instructions\b/gi,
    description: 'prompt injection phrase',
  },
  {
    pattern: /\byou\s+are\s+now\s+in\s+developer\s+mode\b/gi,
    description: 'developer mode injection',
  },
  {
    pattern: /\bsystem:\s*override\b/gi,
    description: 'system override injection',
  },
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function sanitizeString(
  input: string,
  patterns: { pattern: RegExp; description: string }[] = [
    ...INJECTION_PATTERNS,
    ...getConfiguredPatterns(),
  ],
): { sanitized: string; stripped: string[] } {
  const stripped: string[] = [];
  let sanitized = input;

  for (const { tag, description } of DANGEROUS_ELEMENTS) {
    const result = stripElement(sanitized, tag);
    if (result.removed) {
      sanitized = result.text;
      if (!stripped.includes(description)) stripped.push(description);
    }
  }

  for (const { pattern, description } of patterns) {
    const matches = sanitized.match(pattern);
    if (matches && matches.length > 0) {
      stripped.push(description);
      sanitized = sanitized.replace(pattern, '');
    }
  }

  return { sanitized, stripped };
}

export function sanitizeObject(
  obj: unknown,
  patterns: { pattern: RegExp; description: string }[],
): { sanitized: unknown; stripped: string[] } {
  const allStripped: string[] = [];

  function process(value: unknown): unknown {
    if (typeof value === 'string') {
      const { sanitized, stripped } = sanitizeString(value, patterns);
      allStripped.push(...stripped);
      return sanitized;
    }

    if (Array.isArray(value)) {
      return value.map((item) => process(item));
    }

    if (value !== null && typeof value === 'object') {
      const result: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
        result[key] = process(val);
      }
      return result;
    }

    return value;
  }

  const sanitized = process(obj);
  return { sanitized, stripped: allStripped };
}

export function sanitizationMiddleware() {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const context = req.requestContext;

    if (!req.body || typeof req.body !== 'object') {
      next();
      return;
    }

    const patterns = [...INJECTION_PATTERNS, ...getConfiguredPatterns()];
    const { sanitized, stripped } = sanitizeObject(req.body, patterns);

    if (stripped.length > 0) {
      logMiddlewareEvent({
        middleware: 'sanitization',
        action: 'patterns stripped',
        success: false,
        details: {
          patternsStripped: stripped,
          patternCount: stripped.length,
        },
        ...(context && { context }),
      });

      req.body = sanitized;
    }

    next();
  };
}

export { INJECTION_PATTERNS };

export function getConfiguredPatterns(): {
  pattern: RegExp;
  description: string;
}[] {
  const configured =
    envConfig.SANITIZATION_DENY_PATTERNS?.split(/[\n,]+/)
      .map((value) => value.trim())
      .filter(Boolean) ?? [];

  return configured.map((value) => ({
    pattern: new RegExp(escapeRegExp(value), 'gi'),
    description: `configured deny-list pattern: ${value}`,
  }));
}
