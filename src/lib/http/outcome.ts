// ============================================================
// After a change that got no answer (see `ApiError.isOutcomeUnknown`):
// the state is read again from the server, which alone says whether
// the change was made. A read that fails proves nothing either way.
// ============================================================

export interface OutcomeOptions {
  /** Reads in all. Default 2: the server may still be finishing at the first one. */
  attempts?: number;
  /** Wait between two reads. Default 2 s. */
  delayMs?: number;
}

/** True as soon as a fresh read shows the change; false when none did. */
export async function changeLanded<T>(read: () => Promise<T>, landed: (value: T) => boolean, options: OutcomeOptions = {}): Promise<boolean> {
  const { attempts = 2, delayMs = 2_000 } = options;
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    try {
      if (landed(await read())) return true;
    } catch {
      // Unknown, still.
    }
  }
  return false;
}
