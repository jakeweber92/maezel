import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

/**
 * Each test run gets its OWN local Supabase stack and its own app server, so runs (in different
 * worktrees, or two at once in the same one) never share a database or wait for each other.
 *
 * A run's stack is a copy of the template (e2e/supabase-stack/supabase/config.toml) with its own
 * project id and its own block of 10 ports, in a folder under e2e/.stacks/ (gitignored). The
 * template's ports are 55320-55329; a run's block is `firstPort` to `firstPort + 9`, with the same
 * last digits: the API on `firstPort + 1`, the database on `firstPort + 2`, and so on. The app
 * server takes a last digit the stack doesn't use, `firstPort + 5`.
 *
 * The block is picked once per run (by playwright.config.ts, in the main process) and passed to
 * Playwright's worker processes in an environment variable, so every part of the run agrees on it.
 * e2e/global-setup.ts starts the stack, and stops and deletes it when the run ends.
 */

/** The environment variable that carries the run's first port to Playwright's worker processes. */
const FIRST_PORT_VARIABLE: string = 'MAEZEL_E2E_FIRST_PORT';
/** Ports are picked from 56000 to 64999, in blocks of 10. */
const LOWEST_FIRST_PORT: number = 56000;
const BLOCK_COUNT: number = 900;
const PORTS_PER_BLOCK: number = 10;
/** Where the app server listens, relative to the block's first port. */
const APP_PORT_OFFSET: number = 5;
/** Where the stack's API listens, relative to the block's first port (as in the template: 55321). */
const API_PORT_OFFSET: number = 1;
/** The repository's root folder. */
const REPOSITORY_FOLDER: string = join(__dirname, '..', '..');

/** One test run's stack: its folder, ports and addresses. */
export interface TestStack {
  /** The Supabase project id, which names its Docker containers (e.g. "maezel-e2e-56310"). */
  projectId: string;
  /** Its Supabase folder, for `npx supabase <command> --workdir <this>`, relative to the repository. */
  workdir: string;
  firstPort: number;
  appPort: number;
  appUrl: string;
  /** The stack's API (REST, sign-in and Realtime all go through it). */
  apiUrl: string;
}

/**
 * The stack for this run. The first call in the main process picks a free block of ports; every
 * later call, and every worker process, gets the same one from the environment variable.
 */
export function getTestStack(): TestStack {
  process.env[FIRST_PORT_VARIABLE] ??= String(pickFreeFirstPort());
  const firstPort: number = Number(process.env[FIRST_PORT_VARIABLE]);
  const projectId: string = `maezel-e2e-${firstPort}`;
  const appPort: number = firstPort + APP_PORT_OFFSET;
  return {
    projectId,
    workdir: join('e2e', '.stacks', projectId),
    firstPort,
    appPort,
    appUrl: `http://localhost:${appPort}`,
    apiUrl: `http://127.0.0.1:${firstPort + API_PORT_OFFSET}`,
  };
}

/** Tries random blocks until one has all 10 ports free. */
function pickFreeFirstPort(): number {
  for (let attempt: number = 0; attempt < 50; attempt++) {
    const block: number = Math.floor(Math.random() * BLOCK_COUNT);
    const firstPort: number = LOWEST_FIRST_PORT + block * PORTS_PER_BLOCK;
    if (areAllPortsFree(firstPort)) return firstPort;
  }
  throw new Error('No free block of 10 ports found between 56000 and 64999 for the test stack.');
}

/**
 * Whether nothing is listening on any of the block's ports. Playwright reads its config without
 * waiting, and Node can only check a port asynchronously, so a short-lived Node process does the
 * check and prints the answer.
 */
function areAllPortsFree(firstPort: number): boolean {
  const checkScript: string = `
    const net = require('node:net');
    const ports = Array.from({ length: ${PORTS_PER_BLOCK} }, (_, offset) => ${firstPort} + offset);
    const isFree = (port) => new Promise((resolve) => {
      const server = net.createServer();
      server.once('error', () => resolve(false));
      server.listen(port, '0.0.0.0', () => server.close(() => resolve(true)));
    });
    Promise.all(ports.map(isFree)).then((answers) => console.log(answers.every(Boolean)));
  `;
  const answer: string = execFileSync(process.execPath, ['-e', checkScript], {
    cwd: REPOSITORY_FOLDER,
    encoding: 'utf8',
  });
  return answer.trim() === 'true';
}
