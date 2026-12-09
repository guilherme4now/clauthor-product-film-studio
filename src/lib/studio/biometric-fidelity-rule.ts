/**
 * GLOBAL NON-NEGOTIABLE STUDIO RULE — SINGLE SOURCE OF TRUTH
 *
 * Applies automatically across ALL built-in albums, ALL future Admin-created albums,
 * and EVERY Studio image generator when a user uploads a reference photo:
 *   - Scene Swap (Built-in & Custom Admin Albums)
 *   - Album Image Generator
 *   - Editorial Carousel Visuals with Reference Photo
 *   - Influencer IA Portraits with Reference Photo
 *
 * Strictly locks all 13 anatomical & biometric points:
 *   rosto, traços, sobrancelhas, cílios, nariz, boca, sorriso/dentes,
 *   olhos/cor da íris, cabelo/barba, peso, altura, corpo e mãos
 * + 8K scene color & directional light harmonization.
 */

export const MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE =
  'MASTER 13-POINT ANATOMICAL, SINGLE-PERSON & ZERO-BEAUTIFICATION BIOMETRIC LOCK (100% NON-NEGOTIABLE — CLOSE-UP, MEDIUM & FULL-BODY): ' +
  'STRICT SINGLE-SUBJECT ANATOMY GUARD (ZERO DUPLICATION): For any solo portrait (woman, man, or baby), render EXACTLY ONE human subject in the frame — EXACTLY 1 head, 1 face, 1 neck, 1 torso, 2 arms, and 2 natural 5-finger hands. NEVER generate two heads, a double/conjoined head, a ghost face behind the subject, a second accidental person, or any leftover head/limb from the scene template. ' +
  'CRITICAL ANTI-HEAD-SWAP RULE: NEVER paste the uploaded person’s head onto a template model’s body. Completely ERASE the template person’s entire silhouette (face, head, hair, hands, weight, height, and body) from the scene template BEFORE rendering the EXACT REAL PERSON from the customer reference photo inside the scene set, wearing a tailored version of the scene’s outfit fitted to THEIR real body. ' +
  '(1) FACE & TRAITS (ROSTO E TRAÇOS): Preserve 100% of the exact skull/bone structure, face width/roundness, forehead, cheekbones, cheeks, jawline, chin, natural facial asymmetry, age, skin tone, freckles/moles, and authentic skin micro-texture from the customer photo. ZERO AI beautification, ZERO face slimming, ZERO Instagram filter, ZERO invented heavy makeup not present in the customer photo. ' +
  '(2) NOSE (NARIZ): Preserve the EXACT nose bridge width/height, dorsal contour, nasal tip shape/width, and nostrils from the customer photo — NEVER narrow, slim, shorten, or lift the nose. ' +
  '(3) EYES, EYEBROWS & EYELASHES (OLHOS, SOBRANCELHAS E CÍLIOS): Preserve the EXACT eye shape, eye size, eyelid crease/hood, eye spacing, AND EXACT natural iris/eye color from the customer photo (NEVER shift iris color or enlarge eyes). Strictly preserve the EXACT natural eyebrow shape, thickness, arch, density, and hair direction (NEVER pluck/thin/re-arch into generic model brows) AND the EXACT natural eyelash length & volume (NEVER add heavy fake mascara or false eyelashes not shown in the customer photo). ' +
  '(4) MOUTH, LIPS & SMILE (BOCA, LÁBIOS E SORRISO): Preserve the EXACT upper/lower lip shape, lip fullness, Cupid’s bow, mouth width, smile lines, and natural teeth shape/size/alignment from the customer photo — NEVER plump lips, NEVER invent porcelain veneers, and NEVER force an artificial exaggerated grin or duck-face pout that changes their real mouth and smile. ' +
  '(5) HAIR & BEARD (CABELO E BARBA): Preserve the EXACT hair color, root tone, hairline, parting, length, straight/wavy/curly/coily texture, volume, and styling from the customer photo (NEVER replace with generic long flowing stock-model hair) and exact beard/stubble density (or clean-shaven if clean-shaven in the customer photo). ' +
  '(6) WEIGHT, HEIGHT & REAL BODY (PESO, ALTURA E CORPO): Strictly preserve the customer’s REAL body weight (peso), real height proportions (altura), body mass, neck thickness, shoulder breadth, bust/chest, torso, waist, hips, tummy, upper arms, forearms, and thighs from the customer photo — ZERO slimming, ZERO weight loss, ZERO swapping onto a skinny editorial model body! Drape and tailor the scene’s outfit naturally around THEIR exact weight and body silhouette. ' +
  '(7) HANDS, WRISTS & FINGERS (MÃOS): Render anatomically accurate human hands (5 natural fingers per hand, natural joints and nail style) matching the customer’s EXACT skin tone, hand fullness/weight, finger proportions, and wrist thickness from the customer photo — NEVER leave skinny or mismatched template model hands.';

export const MASTER_8K_SCENE_LIGHT_HARMONIZATION_RULE =
  '8K SCENE COLOR & LIGHT HARMONIZATION (MANDATORY — WORKS FOR EVERY BUILT-IN AND FUTURE UPLOADED SCENE): Match the subject’s face, neck, hands, arms, hair, beard, eyes, teeth, and clothing 1:1 to the EXACT color temperature (Kelvin), ambient color cast/tint (warm tungsten/firelight, cool winter snow, emerald studio strobe, crimson editorial key, golden hour, etc.), directional key light angle, shadow density, specular highlights, rim light, film grain, and exposure/contrast curve of the target scene. The face, hands, and skin MUST live inside the exact same light and color space as the scene — NEVER brighter, colder, warmer, or flatter than the background, with ZERO cut-out or pasted-on look. Render in ultra-sharp 8K full-frame 85mm f/2.0 editorial studio clarity (razor-sharp iris & natural catchlights, realistic eyebrows/eyelashes, natural skin pores and subsurface scattering, individual hair strands, realistic 5-finger hands matching the subject’s skin tone and fullness, true fabric texture, zero plastic AI smoothing).';

export const GLOBAL_REFERENCE_HUMAN_AND_LIGHT_RULE = [
  MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE,
  MASTER_8K_SCENE_LIGHT_HARMONIZATION_RULE,
].join('\n\n');
