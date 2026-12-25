import { getTestStack, TestStack } from './test-stack';

/**
 * Direct access to this test run's OWN local Supabase stack (see test-stack.ts), for putting it
 * back into a known state between tests. It's separate from the dev stack (54321) and from every
 * other run's stack, and it's never linked to production. Uses the local stack's secret key: the
 * same fixed value on every machine, and only works against 127.0.0.1.
 */
const TEST_STACK: TestStack = getTestStack();
export const LOCAL_API_URL: string = `${TEST_STACK.apiUrl}/rest/v1`;
/** The stack's sign-in server (Supabase Auth). */
export const LOCAL_AUTH_URL: string = `${TEST_STACK.apiUrl}/auth/v1`;
/** Carries the stack's secret key from global-setup.ts (which reads it from the stack) to the tests. */
export const LOCAL_SECRET_KEY_VARIABLE: string = 'MAEZEL_E2E_SECRET_KEY';

/** The stack's secret key: full access, and only works against this run's local stack. */
export function getLocalSecretKey(): string {
  const secretKey: string | undefined = process.env[LOCAL_SECRET_KEY_VARIABLE];
  if (!secretKey)
    throw new Error(`${LOCAL_SECRET_KEY_VARIABLE} isn't set: global-setup.ts sets it.`);
  return secretKey;
}

/** The babies' names in supabase/seed.sql, by slot. */
const SEEDED_CHILD_NAMES: Record<number, string> = { 1: 'Baby A', 2: 'Baby B' };
/** Parent A's user id in supabase/seed.sql. */
const SEEDED_PARENT_A_ID: string = '00000000-0000-0000-0000-00000000000a';
/** The babies' colors in supabase/seed.sql, by slot. */
const SEEDED_CHILD_COLORS: Record<number, string> = { 1: 'blue', 2: 'pink' };

/** Calls the local database's REST API, and returns the rows it answers with (if any). */
async function callLocalApi<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${LOCAL_API_URL}/${path}`, {
    method,
    headers: {
      apikey: getLocalSecretKey(),
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(
      `Local database ${method} ${path} failed: ${response.status} ${await response.text()}`,
    );
  }
  const text: string = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/**
 * Deletes every timeline entry (and with it every feed, stopwatch and running breastfeed), and
 * puts the babies' names back to the seed. Each test starts from this clean state.
 */
export async function resetEntriesAndNames(): Promise<void> {
  await callLocalApi('DELETE', 'timeline_entries?id=not.is.null');
  const householdId: string = await getSeededHouseholdId();
  for (const [slot, name] of Object.entries(SEEDED_CHILD_NAMES)) {
    await callLocalApi('PATCH', `children?household_id=eq.${householdId}&slot=eq.${slot}`, {
      name,
    });
  }
}

/**
 * Puts a breastfeed straight into the database, as if a parent had timed it: one baby (by slot)
 * started `startedMinutesAgo` minutes ago and was paused `pausedMinutesAgo` minutes ago (and still
 * is). So their stopwatch reads `startedMinutesAgo - pausedMinutesAgo` minutes exactly, and stays
 * there. Times are on the whole minute, so a start picked on the wheels lines up exactly.
 * Returns when the baby started (ms since the epoch).
 */
export async function saveRunningBreastfeed(
  slot: number,
  startedMinutesAgo: number,
  pausedMinutesAgo: number,
): Promise<number> {
  const child: { id: string; household_id: string } = await getSeededChild(slot);
  const wholeMinuteMs: number = Math.floor(Date.now() / 60_000) * 60_000;
  const startedAt: string = new Date(wholeMinuteMs - startedMinutesAgo * 60_000).toISOString();
  const [entry] = await callLocalApi<{ id: string }[]>('POST', 'timeline_entries', {
    household_id: child.household_id,
    kind: 'breast',
    child_id: child.id,
    happened_at: startedAt,
  });
  await callLocalApi('POST', 'breastfeeds', {
    timeline_entry_id: entry.id,
    child_id: child.id,
    paused_seconds: 0,
    paused_since: new Date(wholeMinuteMs - pausedMinutesAgo * 60_000).toISOString(),
  });
  return Date.parse(startedAt);
}

/** Puts a bottle straight into the database: one baby (by slot) had it `hoursAgo` hours ago. */
export async function saveBottle(
  slot: number,
  oz: number,
  milk: 'breast_milk' | 'formula',
  hoursAgo: number,
): Promise<void> {
  const child: { id: string; household_id: string } = await getSeededChild(slot);
  const [entry] = await callLocalApi<{ id: string }[]>('POST', 'timeline_entries', {
    household_id: child.household_id,
    kind: 'bottle',
    child_id: child.id,
    happened_at: new Date(Date.now() - hoursAgo * 60 * 60_000).toISOString(),
  });
  await callLocalApi('POST', 'bottle_feeds', { timeline_entry_id: entry.id, oz, milk });
}

/**
 * Puts a finished sleep straight into the database for each baby (by slot): they fell asleep `fellAsleepHoursAgo` hours ago and woke up `wokeUpHoursAgo` hours ago.
 */
export async function saveSleeps(
  slots: number[],
  fellAsleepHoursAgo: number,
  wokeUpHoursAgo: number,
): Promise<void> {
  const nowMs: number = Date.now();
  for (const slot of slots) {
    const child: { id: string; household_id: string } = await getSeededChild(slot);
    const [entry] = await callLocalApi<{ id: string }[]>('POST', 'timeline_entries', {
      household_id: child.household_id,
      kind: 'sleep',
      child_id: child.id,
      happened_at: new Date(nowMs - fellAsleepHoursAgo * 60 * 60_000).toISOString(),
    });
    await callLocalApi('POST', 'sleeps', {
      timeline_entry_id: entry.id,
      child_id: child.id,
      ended_at: new Date(nowMs - wokeUpHoursAgo * 60 * 60_000).toISOString(),
    });
  }
}

/**
 * Puts notes straight into the database, an hour apart: the first one an hour ago, the next one an
 * hour before that, and so on.
 */
export async function saveNotesAnHourApart(texts: string[]): Promise<void> {
  const householdId: string = await getSeededHouseholdId();
  const nowMs: number = Date.now();
  await callLocalApi(
    'POST',
    'timeline_entries',
    texts.map((note: string, index: number) => ({
      household_id: householdId,
      kind: 'note',
      note,
      happened_at: new Date(nowMs - (index + 1) * 60 * 60_000).toISOString(),
    })),
  );
}

/**
 * Puts one bottle per baby (by slot) straight into the database, all at the same moment `hoursAgo`
 * hours ago, so the timeline shows them on one line.
 */
export async function saveBottlesTogether(
  slots: number[],
  oz: number,
  milk: 'breast_milk' | 'formula',
  hoursAgo: number,
): Promise<void> {
  const happenedAt: string = new Date(Date.now() - hoursAgo * 60 * 60_000).toISOString();
  for (const slot of slots) {
    const child: { id: string; household_id: string } = await getSeededChild(slot);
    const [entry] = await callLocalApi<{ id: string }[]>('POST', 'timeline_entries', {
      household_id: child.household_id,
      kind: 'bottle',
      child_id: child.id,
      happened_at: happenedAt,
    });
    await callLocalApi('POST', 'bottle_feeds', { timeline_entry_id: entry.id, oz, milk });
  }
}

/**
 * Puts a note straight into the database `hoursAgo` hours ago, the way the Note tab saves it: one
 * entry per baby it's for (by slot), or one with no baby for the whole household.
 */
export async function saveNote(note: string, slots: number[], hoursAgo: number): Promise<void> {
  const householdId: string = await getSeededHouseholdId();
  const happenedAt: string = new Date(Date.now() - hoursAgo * 60 * 60_000).toISOString();
  if (slots.length === 0) {
    await callLocalApi('POST', 'timeline_entries', {
      household_id: householdId,
      kind: 'note',
      note,
      happened_at: happenedAt,
    });
  }
  for (const slot of slots) {
    const child: { id: string; household_id: string } = await getSeededChild(slot);
    await callLocalApi('POST', 'timeline_entries', {
      household_id: householdId,
      kind: 'note',
      child_id: child.id,
      note,
      happened_at: happenedAt,
    });
  }
}

/** Adds Baby C (and Baby D, for four) to the seeded household, after the seed's two. */
export async function saveAddedBabies(count: number): Promise<void> {
  const householdId: string = await getSeededHouseholdId();
  const addedBabies: { slot: number; name: string; color: string }[] = [
    { slot: 3, name: 'Baby C', color: 'gold' },
    { slot: 4, name: 'Baby D', color: 'lavender' },
  ];
  for (const baby of addedBabies.slice(0, count)) {
    await callLocalApi('POST', 'children', { household_id: householdId, ...baby });
  }
}

/** Deletes any babies added after the seed's two (and with them their entries). */
export async function deleteAddedBabies(): Promise<void> {
  const householdId: string = await getSeededHouseholdId();
  await callLocalApi('DELETE', `children?household_id=eq.${householdId}&slot=gt.2`);
}

/** Makes a confirmed login straight in the sign-in server, and returns its user id. */
export async function saveConfirmedUser(email: string, password: string): Promise<string> {
  const response: Response = await fetch(`${LOCAL_AUTH_URL}/admin/users`, {
    method: 'POST',
    headers: {
      apikey: getLocalSecretKey(),
      Authorization: `Bearer ${getLocalSecretKey()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  if (!response.ok) {
    throw new Error(`Saving user ${email} failed: ${response.status} ${await response.text()}`);
  }
  const user: { id: string } = (await response.json()) as { id: string };
  return user.id;
}

/**
 * The household in supabase/seed.sql (Parent A's and Parent B's), found through Parent A: other
 * tests make households of their own, with babies in the same slots.
 */
export async function getSeededHouseholdId(): Promise<string> {
  const [member] = await callLocalApi<{ household_id: string }[]>(
    'GET',
    `household_members?user_id=eq.${SEEDED_PARENT_A_ID}&select=household_id`,
  );
  return member.household_id;
}

/** One of the seeded household's babies, by slot. */
async function getSeededChild(slot: number): Promise<{ id: string; household_id: string }> {
  const householdId: string = await getSeededHouseholdId();
  const [child] = await callLocalApi<{ id: string; household_id: string }[]>(
    'GET',
    `children?household_id=eq.${householdId}&slot=eq.${slot}&select=id,household_id`,
  );
  return child;
}

/** A new household with one baby, and returns its id. */
export async function saveHouseholdWithOneBaby(): Promise<string> {
  const [household] = await callLocalApi<{ id: string }[]>('POST', 'households', {
    name: 'Our family',
  });
  await callLocalApi('POST', 'children', {
    household_id: household.id,
    slot: 1,
    name: 'Baby A',
    color: 'blue',
  });
  return household.id;
}

export async function saveHouseholdMember(
  householdId: string,
  userId: string,
  displayName: string,
): Promise<void> {
  await callLocalApi('POST', 'household_members', {
    household_id: householdId,
    user_id: userId,
    display_name: displayName,
  });
}

/** Puts a note straight into the database, logged an hour ago by `userId`. */
export async function saveNoteLoggedBy(
  householdId: string,
  userId: string,
  note: string,
): Promise<void> {
  await callLocalApi('POST', 'timeline_entries', {
    household_id: householdId,
    kind: 'note',
    note,
    created_by: userId,
    happened_at: new Date(Date.now() - 60 * 60_000).toISOString(),
  });
}

export async function getHasHousehold(householdId: string): Promise<boolean> {
  const households: { id: string }[] = await callLocalApi<{ id: string }[]>(
    'GET',
    `households?id=eq.${householdId}&select=id`,
  );
  return households.length > 0;
}

/** Puts the babies' colors back to the seed, and every parent's settings back to the defaults. */
export async function resetColorsAndSettings(): Promise<void> {
  const householdId: string = await getSeededHouseholdId();
  for (const [slot, color] of Object.entries(SEEDED_CHILD_COLORS)) {
    await callLocalApi('PATCH', `children?household_id=eq.${householdId}&slot=eq.${slot}`, {
      color,
    });
  }
  await callLocalApi('DELETE', 'account_settings?user_id=not.is.null');
}

/** Puts a diaper change straight into the database: one baby (by slot) had it `hoursAgo` hours ago. */
export async function saveDiaperChange(
  slot: number,
  contents: 'pee' | 'poop' | 'both',
  hoursAgo: number,
): Promise<void> {
  const child: { id: string; household_id: string } = await getSeededChild(slot);
  const [entry] = await callLocalApi<{ id: string }[]>('POST', 'timeline_entries', {
    household_id: child.household_id,
    kind: 'diaper',
    child_id: child.id,
    happened_at: new Date(Date.now() - hoursAgo * 60 * 60_000).toISOString(),
  });
  await callLocalApi('POST', 'diaper_changes', { timeline_entry_id: entry.id, contents });
}

/**
 * Puts a finished breastfeed straight into the database: one baby (by slot) started `hoursAgo`
 * hours ago and fed for `minutes` minutes.
 */
export async function saveFinishedBreastfeed(
  slot: number,
  hoursAgo: number,
  minutes: number,
): Promise<void> {
  const child: { id: string; household_id: string } = await getSeededChild(slot);
  const startedAtMs: number = Date.now() - hoursAgo * 60 * 60_000;
  const [entry] = await callLocalApi<{ id: string }[]>('POST', 'timeline_entries', {
    household_id: child.household_id,
    kind: 'breast',
    child_id: child.id,
    happened_at: new Date(startedAtMs).toISOString(),
  });
  await callLocalApi('POST', 'breastfeeds', {
    timeline_entry_id: entry.id,
    child_id: child.id,
    paused_seconds: 0,
    ended_at: new Date(startedAtMs + minutes * 60_000).toISOString(),
  });
}

/** Puts a sleep that's still going straight into the database: the baby fell asleep `hoursAgo` hours ago. */
export async function saveRunningSleep(slot: number, hoursAgo: number): Promise<void> {
  const child: { id: string; household_id: string } = await getSeededChild(slot);
  const [entry] = await callLocalApi<{ id: string }[]>('POST', 'timeline_entries', {
    household_id: child.household_id,
    kind: 'sleep',
    child_id: child.id,
    happened_at: new Date(Date.now() - hoursAgo * 60 * 60_000).toISOString(),
  });
  await callLocalApi('POST', 'sleeps', { timeline_entry_id: entry.id, child_id: child.id });
}
