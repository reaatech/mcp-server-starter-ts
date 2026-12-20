import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { authMiddleware } from '@reaatech/mcp-server-auth';
import { APP_VERSION, envConfig, isProduction } from '@reaatech/mcp-server-core';
import { initObservability, logger } from '@reaatech/mcp-server-observability';
import { discoverTools } from '@reaatech/mcp-server-tools';
import { mountSSE, mountStreamableHTTP } from '@reaatech/mcp-server-transport';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { idempotencyMiddleware } from './idempotency.js';
import { rateLimitMiddleware } from './rate-limit.js';
import { sanitizationMiddleware } from './sanitization.js';
import { createMcpServer } from './server.js';

function normalizeHostname(value: string): string {
  const hostname = value.toLowerCase();
  return hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname;
}

function requestHostname(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    return normalizeHostname(new URL(`http://${value}`).hostname);
  } catch {
    return undefined;
  }
}

export async function createApp(): Promise<express.Express> {
  await initObservability();

  const tools = await discoverTools();

  const serverFactory = (): McpServer => createMcpServer([...tools]);

  const app = express();

  app.use(helmet());
  const configuredOrigins = envConfig.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const allowedHosts = new Set(
    ['127.0.0.1', 'localhost', '::1', envConfig.HOST, ...envConfig.ALLOWED_HOSTS.split(',')]
      .map((host) => host.trim())
      .filter(Boolean)
      .map(normalizeHostname),
  );
  for (const origin of configuredOrigins) {
    try {
      allowedHosts.add(normalizeHostname(new URL(origin).hostname));
    } catch {}
  }
  app.use((req, res, next) => {
    const hostname = requestHostname(req.headers.host);
    if (!hostname || !allowedHosts.has(hostname)) {
      res.status(403).json({ error: 'Forbidden Host header' });
      return;
    }
    if (req.headers.origin) {
      try {
        if (!allowedHosts.has(normalizeHostname(new URL(req.headers.origin).hostname))) {
          throw new Error('Untrusted origin');
        }
      } catch {
        res.status(403).json({ error: 'Forbidden Origin header' });
        return;
      }
    }
    next();
  });
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        try {
          const allowed =
            configuredOrigins.includes(origin) ||
            allowedHosts.has(normalizeHostname(new URL(origin).hostname));
          callback(null, allowed);
        } catch {
          callback(null, false);
        }
      },
      methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'x-api-key',
        'x-request-id',
        'Idempotency-Key',
        'Mcp-Session-Id',
      ],
    }),
  );

  app.use(express.json({ limit: '10mb' }));

  app.use((req, _res, next) => {
    req.headers['x-request-id'] ??= crypto.randomUUID();
    next();
  });

  app.get('/health', (_req, res) => {
    const health = {
      status: 'healthy',
      version: APP_VERSION,
      environment: envConfig.NODE_ENV,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      checks: {
        readiness: 'ready',
        liveness: 'alive',
        memory: process.memoryUsage(),
        uptimeSeconds: process.uptime(),
      },
    };
    res.json(health);
  });

  app.get('/ready', (_req, res) => {
    res.json({ status: 'ready' });
  });

  app.get('/live', (_req, res) => {
    res.json({ status: 'alive' });
  });

  app.use(rateLimitMiddleware());
  app.use(authMiddleware());
  app.use(idempotencyMiddleware());
  app.use(sanitizationMiddleware());

  mountStreamableHTTP(app, serverFactory);
  mountSSE(app, serverFactory);

  app.use((_req, res) => {
    res.status(404).json({
      error: 'Not Found',
      message: 'Endpoint not found',
    });
  });

  app.use(
    (err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      logger.error({ error: err.message, stack: err.stack }, 'Unhandled error');
      res.status(500).json({
        error: 'Internal Server Error',
        message: isProduction() ? 'An unexpected error occurred' : err.message,
      });
    },
  );

  return app;
}

export async function startServer(): Promise<void> {
  const app = await createApp();

  const server = app.listen(envConfig.PORT, envConfig.HOST, () => {
    logger.info(
      {
        host: envConfig.HOST,
        port: envConfig.PORT,
        environment: envConfig.NODE_ENV,
        version: APP_VERSION,
      },
      `MCP server started on port ${envConfig.PORT}`,
    );
  });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'Shutting down...');
    server.close(() => {
      logger.info('HTTP server closed');
      process.exit(0);
    });

    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 30000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startServer().catch((error: Error) => {
    logger.error({ error: error.message }, 'Failed to start server');
    process.exit(1);
  });
}
