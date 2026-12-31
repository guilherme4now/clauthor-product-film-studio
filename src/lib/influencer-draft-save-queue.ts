import type { InfluencerDraft } from './influencer-draft';

/** One queue per draft. Serial writes also reuse the id returned by the first
 * insert, so typing while an insert is pending cannot create duplicate drafts. */
export function createInfluencerDraftSaveQueue(save: (draft: InfluencerDraft) => Promise<InfluencerDraft>, initialId: string | null = null) {
  let id = initialId;
  let tail: Promise<unknown> = Promise.resolve();
  let lastSaved = '';
  const signature = (draft: InfluencerDraft) => JSON.stringify({ ...draft, id: null });
  return {
    get id() { return id; },
    get lastSaved() { return lastSaved; },
    baseline(draft: InfluencerDraft) { lastSaved = signature(draft); },
    signature,
    drain: () => tail,
    enqueue(draft: InfluencerDraft) {
      const task = tail.then(async () => {
        const input = { ...draft, id: id ?? draft.id };
        if (id && lastSaved === signature(input)) return input;
        const saved = await save(input);
        id = saved.id;
        lastSaved = signature(saved);
        return saved;
      });
      tail = task.catch(() => undefined);
      return task;
    },
  };
}
