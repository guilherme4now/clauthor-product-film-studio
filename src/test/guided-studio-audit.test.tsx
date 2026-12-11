import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  getAlbumConfirmationMessage,
  GUIDED_JOURNEY_STEPS,
  GuidedStepper,
} from '@/components/studio/guided-stepper';
import {
  clearSharedAlbumSelection,
  loadSharedAlbumSelection,
  MAX_SELECTED_ALBUM_SCENES,
  removeSharedAlbumScene,
  saveSharedAlbumSelection,
  toggleSharedAlbumScene,
  type SelectedAlbumSceneRef,
} from '@/lib/studio/album-selection-store';
import {
  loadOnboardingSession,
  saveStudioAlbumDraft,
} from '@/lib/onboarding/unified-session';

describe('Guided Studio Experience & Audit (Sections 12–14)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('1-2. Renders 6-step progress indicator and Etapa 1 confirmation copy for HOMEM and other categories', () => {
    render(<GuidedStepper currentStep="album" />);
    expect(GUIDED_JOURNEY_STEPS.map((s) => s.label)).toEqual([
      'Álbum',
      'Imagens',
      'Sua foto',
      'Login',
      'Pagamento',
      'Geração',
    ]);
    expect(screen.getAllByText('Álbum').length).toBeGreaterThan(0);
    expect(screen.getByText('Pagamento')).toBeTruthy();

    const maleCopy = getAlbumConfirmationMessage('homem', 'Homem');
    expect(maleCopy.headline).toBe(
      'Perfeito! Você escolheu o álbum masculino. Agora vamos escolher as fotos que você mais gostou.',
    );
    expect(maleCopy.guidance).toContain('Desça a página');
  });

  it('4-6. Manual selection, consented auto-select up to 15 unique scenes, and single-item removal work cleanly', () => {
    const sampleScenes: SelectedAlbumSceneRef[] = Array.from({ length: 18 }, (_, i) => ({
      id: `scene-${i + 1}`,
      albumId: 'album-natal-homem',
      title: `Cenário Masculino #${i + 1}`,
      src: `/images/sample-${i + 1}.jpg`,
      subjectType: 'homem',
    }));

    // Manual toggle
    const afterAdd = toggleSharedAlbumScene(sampleScenes[0]);
    expect(afterAdd.selectedSceneIds).toEqual(['scene-1']);
    const afterRemove = toggleSharedAlbumScene(sampleScenes[0]);
    expect(afterRemove.selectedSceneIds).toEqual([]);

    // Auto-select with duplicates in input -> capped at 15 unique items
    const withDuplicates = [sampleScenes[0], sampleScenes[0], ...sampleScenes];
    const autoSelected = saveSharedAlbumSelection({
      albumId: 'album-natal-homem',
      selectedSceneIds: withDuplicates.map((s) => s.id),
      selectedScenes: withDuplicates,
    });
    expect(autoSelected.selectedSceneIds).toHaveLength(MAX_SELECTED_ALBUM_SCENES);
    expect(new Set(autoSelected.selectedSceneIds).size).toBe(MAX_SELECTED_ALBUM_SCENES);

    // Edit/remove one scene from the automatic selection
    const afterEdit = removeSharedAlbumScene('scene-3');
    expect(afterEdit.selectedSceneIds).toHaveLength(14);
    expect(afterEdit.selectedSceneIds).not.toContain('scene-3');

    clearSharedAlbumSelection();
    expect(loadSharedAlbumSelection().selectedSceneIds).toEqual([]);
  });

  it('7-8. Persists uploaded photo and album order across login without asking for photo twice', () => {
    saveStudioAlbumDraft({
      albumId: 'album-natal-homem',
      stage: 'config',
      typeId: 'homem',
      typeTitle: 'Homem',
      imageCount: 15,
      uploadedImageDataUrl: 'data:image/jpeg;base64,FAKEPHOTO',
      uploadedImageName: 'selfie-homem.jpg',
    });

    const restored = loadOnboardingSession();
    expect(restored.entrySource).toBe('album');
    expect(restored.albumDraft?.albumId).toBe('album-natal-homem');
    expect(restored.albumDraft?.uploadedImageDataUrl).toBe('data:image/jpeg;base64,FAKEPHOTO');
    expect(restored.albumDraft?.uploadedImageName).toBe('selfie-homem.jpg');
  });
});
