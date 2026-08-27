// Stub the env vars that config/env.ts requires (it parses process.env eagerly on import).
// Runs before any test file imports code that transitively imports config/env.ts.
process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
process.env.JWT_ACCESS_SECRET ??= "test-access-secret";
process.env.JWT_REFRESH_SECRET ??= "test-refresh-secret";
process.env.UNSUBSCRIBE_SECRET ??= "test-unsubscribe-secret";
