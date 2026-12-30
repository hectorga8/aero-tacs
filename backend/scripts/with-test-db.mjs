import { spawnSync } from 'node:child_process';

const testDbUrl = process.env.DATABASE_URL_TEST;
if (!testDbUrl || testDbUrl.trim().length === 0) {
  console.error(
    'Error: falta la variable DATABASE_URL_TEST. Define una base acabada en "_test" antes de ejecutar tests de integración.'
  );
  process.exit(1);
}

let dbName = '';
try {
  const parsedUrl = new URL(testDbUrl);
  dbName = parsedUrl.pathname.replace(/^\//, '');
} catch {
  console.error('Error: DATABASE_URL_TEST no tiene un formato de URL válido.');
  process.exit(1);
}

if (!dbName.endsWith('_test')) {
  console.error(
    `Error de seguridad: la base de datos "${dbName}" de DATABASE_URL_TEST debe terminar en "_test" para proteger la base de desarrollo.`
  );
  process.exit(1);
}

const [command, ...args] = process.argv.slice(2);
if (!command) {
  console.error('Uso: node ./scripts/with-test-db.mjs <comando> [...argumentos]');
  process.exit(1);
}

const childEnv = {
  ...process.env,
  DATABASE_URL: testDbUrl,
};

const isNodeScript = command.endsWith('.js') || command.endsWith('.mjs');
const result = isNodeScript
  ? spawnSync(process.execPath, [command, ...args], {
      stdio: 'inherit',
      env: childEnv,
    })
  : spawnSync(command, args, {
      stdio: 'inherit',
      env: childEnv,
      shell: process.platform === 'win32',
    });

if (result.error) {
  console.error('Error ejecutando el comando:', result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
