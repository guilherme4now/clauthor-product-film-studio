/** Image 1 is always the customer's identity; Image 2 only supplies the set. */
export function adaptScenePromptForSubjectFirst(rawPrompt: string, category?: string): string {
  const alreadySubjectFirst = /Image\s*1\s*\(the real customer\)/i.test(rawPrompt);
  const remapped = alreadySubjectFirst ? rawPrompt : rawPrompt
    .replace(/\bImage\s*1\b/gi, '__SCENE_TEMPLATE__')
    .replace(/\bImage\s*2\b/gi, 'Image 1 (the real customer)')
    .replace(/__SCENE_TEMPLATE__/g, 'Image 2 (the scene template)');
  if (category === "pet") {
    return remapped + " Replace the template animal completely with the customer animal from Image 1. Preserve the actual species, coat or hairlessness, markings, eyes, ears, muzzle, paws, and build. Never copy the template animal, even if its costume fits better. Borrow only the set, light and accessories from Image 2.";
  }
  return remapped
    .replace(/\bflowing hair\b/gi, 'the exact real hair from Image 1 (the real customer)')
    .replace(/\bplayful kiss-face pose\b/gi, 'the natural expression from Image 1 (the real customer)')
    .replace(/\bwith a cute playful pout\b/gi, 'with their natural expression from Image 1 (the real customer)')
    .replace(/\b(?:warm radiant smile|radiant smile|bright smile|laughing smile|warm laugh)\b/gi, 'their natural expression/smile from Image 1 (the real customer)')
    + ' Completely erase the template person in Image 2. Preserve the exact face, expression, hair, and body from Image 1; preserve their head angle when a new pose would change their identity. Borrow only the set, lighting and clothing from Image 2, never its face.';
}