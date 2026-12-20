# @reaatech/mcp-server-observability

## 2.0.1

### Patch Changes

- [#118](https://github.com/reaatech/mcp-server-starter-ts/pull/118) [`355f19e`](https://github.com/reaatech/mcp-server-starter-ts/commit/355f19e259652b72615ace6f9a85b85317af701b) Thanks [@reaatech](https://github.com/reaatech)! - Resolve CodeQL follow-up findings with linear dangerous-element sanitization, IP-based pre-auth rate and idempotency keys, default CSP, and explicit origin allowlists.
- Updated dependencies [[`355f19e`](https://github.com/reaatech/mcp-server-starter-ts/commit/355f19e259652b72615ace6f9a85b85317af701b)]:
  - @reaatech/mcp-server-core@2.0.1

## 2.0.0

### Major Changes

- [#116](https://github.com/reaatech/mcp-server-starter-ts/pull/116) [`9b74b7b`](https://github.com/reaatech/mcp-server-starter-ts/commit/9b74b7b62cba5520883c899ae5a667858668e567) Thanks [@reaatech](https://github.com/reaatech)! - Modernize the starter toolchain and OIDC release workflow. Bind to loopback by default, require API_KEY for production and non-loopback binds, validate Host and Origin headers, throttle before authentication, and bound rate-limit state.

### Patch Changes

- Updated dependencies [[`9b74b7b`](https://github.com/reaatech/mcp-server-starter-ts/commit/9b74b7b62cba5520883c899ae5a667858668e567)]:
  - @reaatech/mcp-server-core@2.0.0

## 1.2.0

### Minor Changes

- 61af2f6: - **@reaatech/mcp-server-auth** (minor): Adds framework-agnostic Streamable HTTP transport with Express and Fastify adapters, broadening framework support for downstream consumers. Also updates @types/node devDependency.
  - **@reaatech/mcp-server-core** (minor): Introduces framework-agnostic Streamable HTTP transport with Express and Fastify adapters, a meaningful new capability for consumers. Includes a devDependency bump for @types/node.
  - **@reaatech/mcp-server-observability** (minor): Adds framework-agnostic Streamable HTTP transport with Express and Fastify adapters, expanding the transport surface available to consumers. Also bumps @types/node devDependency.
  - **@reaatech/mcp-server-tools** (minor): Introduces framework-agnostic Streamable HTTP transport with Express and Fastify adapters, an externally-visible new feature. Includes a @types/node devDependency bump.

### Patch Changes

- Updated dependencies [e0ffe61]
- Updated dependencies [61af2f6]
  - @reaatech/mcp-server-core@1.1.0

## 1.1.0

### Minor Changes

- [`05350bd`](https://github.com/reaatech/mcp-server-starter-ts/commit/05350bd317572aa3313299d5a05178f32bb4aede) Thanks [@reaatech](https://github.com/reaatech)! - - **@reaatech/mcp-server-core** (patch): Upgraded zod from v3 to v4 (security-driven, addresses GHSA-q7rr-3cgh-j5r3) and adapted the internal positiveInt return type to the new zod 4 API; exported surface unchanged.
  - **@reaatech/mcp-server-observability** (minor): Upgraded OpenTelemetry packages to the 2.x / 0.218 lines — including major bumps for @opentelemetry/resources and @opentelemetry/sdk-metrics — and migrated metrics.ts/tracing.ts from the deprecated `new Resource({...})` constructor to `resourceFromAttributes({...})`.

### Patch Changes

- Updated dependencies [[`05350bd`](https://github.com/reaatech/mcp-server-starter-ts/commit/05350bd317572aa3313299d5a05178f32bb4aede)]:
  - @reaatech/mcp-server-core@1.0.1
