// Stub the env vars that config/env.ts requires (it parses process.env eagerly on import).
// Runs before any test file imports code that transitively imports config/env.ts.
process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
process.env.JWT_ACCESS_SECRET ??= "test-access-secret";
process.env.JWT_REFRESH_SECRET ??= "test-refresh-secret";
process.env.UNSUBSCRIBE_SECRET ??= "test-unsubscribe-secret";
process.env.STAFF_2FA_PENDING_SECRET ??= "test-2fa-pending-secret";
process.env.TWO_FACTOR_ENCRYPTION_KEY ??= "test-two-factor-encryption-key-32-chars-min";

// dotenv/config (cargado por config/env.ts) trae el .env real del dev, que ahora
// puede tener credenciales de AWS reales — sin esto, los tests que asumen
// "Bedrock no configurado" llamarían a AWS de verdad (lento, con costo real, y
// da resultados no deterministas según lo que el dev tenga configurado local).
// Asignación directa (no delete, no ??=): dotenv solo rellena claves que TODAVÍA
// no existen en process.env, así que hay que dejarlas ya presentes (aunque
// vacías) antes de que config/env.ts la cargue, y a propósito ignorando
// cualquier valor real que ya hubiera (a diferencia de los ??= de arriba).
process.env.AWS_ACCESS_KEY_ID = "";
process.env.AWS_SECRET_ACCESS_KEY = "";
process.env.AWS_REGION = "";
process.env.BEDROCK_MODEL_ID = "";
process.env.BEDROCK_SONNET_MODEL_ID = "";
process.env.BEDROCK_SOL_MODEL_ID = "";
process.env.S3_BUCKET_NAME = "";
