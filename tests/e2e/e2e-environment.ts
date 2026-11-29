/**
 * Application env overrides shared by the Playwright web server and the E2E fixture
 * commands so both always target the same environment and database. Only explicit
 * E2E_* settings are applied; otherwise the inherited APP_ENV / DB_* (CI env or .env)
 * are used unchanged.
 */
export function e2eApplicationEnv(): Record<string, string> {
    const overrides: Record<string, string> = {};
    const appEnv = process.env.E2E_APP_ENV?.trim();
    const connection = process.env.E2E_CONNECTION?.trim();
    const database = process.env.E2E_DEV_DATABASE?.trim();

    if (appEnv) {
        overrides.APP_ENV = appEnv;
    }

    if (connection) {
        overrides.DB_CONNECTION = connection;
    }

    if (database) {
        overrides.DB_DATABASE = database;
    }

    return overrides;
}
