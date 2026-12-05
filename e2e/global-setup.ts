import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  getLocalSecretKey,
  LOCAL_API_URL,
  LOCAL_AUTH_URL,
  LOCAL_SECRET_KEY_VARIABLE,
} from './support/local-database';
import { PARENT_A } from './support/parents';
import { getTestStack, TestStack } from './support/test-stack';

/** The repository's root folder, which the stack's workdir is relative to. */
const REPOSITORY_FOLDER: string = join(__dirname, '..');
/** The template every run's stack is copied from (its ports are 55320-55329). */
const TEMPLATE_CONFIG_FILE: string = join(
  REPOSITORY_FOLDER,
  'e2e',
  'supabase-stack',
  'supabase',
  'config.toml',
);
/**
 * Containers the tests don't need, left out so a stack starts faster and uses less memory. The
 * tests use the database, sign-in (gotrue), the REST API (postgrest), live sync (realtime) and the
 * gateway in front of them (kong).
 */
const UNUSED_CONTAINERS: string =
  'storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor';
/** Set to 1 to keep the stack after the run (e.g. to look at its database); it's printed. */
const KEEP_STACK_VARIABLE: string = 'MAEZEL_E2E_KEEP_STACK';
/** How long to wait for sign-in to work after the stack starts. */
const SIGN_IN_READY_TIMEOUT_MS: number = 60_000;

/**
 * Before the tests run: creates this run's own Supabase stack (see support/test-stack.ts) and
 * starts it, which builds the database from supabase/migrations and supabase/seed.sql. Then checks
 * the tables are there and waits until a parent can sign in. No other stack is touched (the dev
 * stack on 54321, or another run's). Returns the teardown, which stops and deletes the stack when
 * the run ends (in UI mode, when the UI closes).
 */
export default async function prepareTestStack(): Promise<() => void> {
  const stack: TestStack = getTestStack();
  try {
    createStackFolder(stack);
    startStack(stack);
    // Playwright's worker processes get this environment, so every test can use the key.
    process.env[LOCAL_SECRET_KEY_VARIABLE] = readSecretKey(stack);
    await checkTablesExist(stack);
    await waitUntilSignInWorks(stack);
  } catch (error) {
    stopStack(stack);
    throw error;
  }
  return (): void => stopStack(stack);
}

/**
 * Writes the stack's folder: the template's config.toml with this stack's project id and ports,
 * and links to the real migrations and seed (so it always builds today's schema).
 */
function createStackFolder(stack: TestStack): void {
  const supabaseFolder: string = join(REPOSITORY_FOLDER, stack.workdir, 'supabase');
  // A folder left by an earlier run on the same ports (its stack is stopped: the ports were free).
  rmSync(join(REPOSITORY_FOLDER, stack.workdir), { recursive: true, force: true });
  mkdirSync(supabaseFolder, { recursive: true });
  const config: string = readFileSync(TEMPLATE_CONFIG_FILE, 'utf8')
    .replace(/^project_id = .*$/m, `project_id = "${stack.projectId}"`)
    // The template's ports 55320-55329 become this stack's block, keeping the last digit.
    .replace(/\b5532(\d)\b/g, (_port: string, lastDigit: string) =>
      String(stack.firstPort + Number(lastDigit)),
    );
  writeFileSync(join(supabaseFolder, 'config.toml'), config);
  const supabaseSourceFolder: string = join(REPOSITORY_FOLDER, 'supabase');
  symlinkSync(join(supabaseSourceFolder, 'migrations'), join(supabaseFolder, 'migrations'));
  symlinkSync(join(supabaseSourceFolder, 'seed.sql'), join(supabaseFolder, 'seed.sql'));
}

/**
 * Runs a Supabase CLI command against this run's stack (never the dev stack, never production),
 * and returns what it printed (nothing when its output is shown).
 */
function runSupabaseCommand(stack: TestStack, command: string, isShowingOutput: boolean): string {
  // Where a rootless Docker daemon listens, unless DOCKER_HOST says otherwise.
  const dockerHost: string =
    process.env['DOCKER_HOST'] ?? `unix:///run/user/${process.getuid?.()}/docker.sock`;
  const output: Buffer | null = execSync(`npx supabase ${command} --workdir ${stack.workdir}`, {
    cwd: REPOSITORY_FOLDER,
    stdio: isShowingOutput ? 'inherit' : 'pipe',
    env: { ...process.env, DOCKER_HOST: dockerHost },
  });
  return output?.toString() ?? '';
}

/** The stack's secret key, from `supabase status` (the same on every local stack, never in production). */
function readSecretKey(stack: TestStack): string {
  const statusOutput: string = runSupabaseCommand(stack, 'status -o env', false);
  const secretKey: string | undefined = /^SECRET_KEY="(.+)"$/m.exec(statusOutput)?.[1];
  if (!secretKey) throw new Error(`\`supabase status\` didn't list the stack's SECRET_KEY.`);
  return secretKey;
}

/** Gets the error output of a failed CLI command, for the error message. */
function getCommandOutput(error: unknown): string {
  return (error as { stderr?: Buffer }).stderr?.toString() ?? String(error);
}

/** Starts the stack's Docker containers (about 30 seconds), which also applies the migrations and seed. */
function startStack(stack: TestStack): void {
  console.log(`Starting this run's Supabase stack ${stack.projectId} (API ${stack.apiUrl})...`);
  try {
    runSupabaseCommand(stack, `start --exclude ${UNUSED_CONTAINERS}`, false);
  } catch (error) {
    throw new Error(
      `Couldn't start this run's Supabase stack. Is Docker running? Try it by hand with ` +
        `\`npx supabase start --workdir ${stack.workdir}\`.\n\n${getCommandOutput(error)}`,
    );
  }
}

/**
 * Stops the stack and deletes its containers, data and folder, unless MAEZEL_E2E_KEEP_STACK=1.
 * Never throws: a failed stop only leaves containers behind (see TECHNICAL.md for cleaning up).
 */
function stopStack(stack: TestStack): void {
  if (process.env[KEEP_STACK_VARIABLE] === '1') {
    console.log(
      `Kept the stack ${stack.projectId} (API ${stack.apiUrl}). Stop it with ` +
        `\`npx supabase stop --no-backup --workdir ${stack.workdir}\`.`,
    );
    return;
  }
  try {
    runSupabaseCommand(stack, 'stop --no-backup', false);
    rmSync(join(REPOSITORY_FOLDER, stack.workdir), { recursive: true, force: true });
  } catch (error) {
    console.warn(
      `Couldn't stop the stack ${stack.projectId}: ${getCommandOutput(error)}\n` +
        `Stop it by hand with \`npx supabase stop --no-backup --workdir ${stack.workdir}\`.`,
    );
  }
}

/** Fails the run up front if the stack started without its tables. */
async function checkTablesExist(stack: TestStack): Promise<void> {
  const response: Response = await fetch(`${LOCAL_API_URL}/timeline_entries?select=id&limit=1`, {
    headers: { apikey: getLocalSecretKey() },
  });
  if (!response.ok) {
    throw new Error(
      `The stack ${stack.projectId} started, but the tables aren't there (${response.status}: ` +
        `${await response.text()}).`,
    );
  }
}

/**
 * Waits until a seeded parent can sign in. The sign-in server can still be setting up its own
 * tables when the stack reports it has started, and until then every sign-in fails with a 500, so
 * whichever test signed in first would fail at random.
 */
async function waitUntilSignInWorks(stack: TestStack): Promise<void> {
  const deadlineMs: number = Date.now() + SIGN_IN_READY_TIMEOUT_MS;
  let lastProblem: string = '';
  while (Date.now() < deadlineMs) {
    try {
      const response: Response = await fetch(`${LOCAL_AUTH_URL}/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: getLocalSecretKey(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: PARENT_A.email, password: PARENT_A.password }),
      });
      if (response.ok) return;
      lastProblem = `${response.status}: ${await response.text()}`;
    } catch (error) {
      lastProblem = String(error); // the sign-in server isn't accepting connections yet
    }
    await new Promise<void>((resolve: () => void) => setTimeout(resolve, 500));
  }
  throw new Error(
    `The stack ${stack.projectId} started, but signing in still fails after ` +
      `${SIGN_IN_READY_TIMEOUT_MS / 1000}s (${lastProblem}).`,
  );
}
