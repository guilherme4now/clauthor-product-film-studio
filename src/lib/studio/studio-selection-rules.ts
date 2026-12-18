export type SceneScope = { albumId: string; subjectType: string };
export type ScopedScene = SceneScope & { id: string };
export const STUDIO_SELECTION_LIMIT = 15;

/** Only one album and subject may be present in a selection. */
export function scopeStudioScenes<T extends ScopedScene>(scenes: readonly T[], scope: SceneScope): T[] {
  const seen = new Set<string>();
  return scenes.filter(scene => {
    if (!scene || !scene.id || scene.albumId !== scope.albumId || scene.subjectType !== scope.subjectType || seen.has(scene.id)) return false;
    seen.add(scene.id);
    return true;
  }).slice(0, STUDIO_SELECTION_LIMIT);
}

export function sanitizeStudioSceneRefs<T extends ScopedScene>(scenes: readonly T[], albumId: string | null): T[] {
  const first = scenes.find(scene => scene?.id && scene.albumId && scene.subjectType && (!albumId || scene.albumId === albumId));
  return first ? scopeStudioScenes(scenes, { albumId: first.albumId, subjectType: first.subjectType }) : [];
}

export function studioSelectionAtCapacity<T extends ScopedScene>(scenes: readonly T[], target: T): boolean {
  const matching = scopeStudioScenes(scenes, target);
  return matching.length >= STUDIO_SELECTION_LIMIT && !matching.some(scene => scene.id === target.id);
}
