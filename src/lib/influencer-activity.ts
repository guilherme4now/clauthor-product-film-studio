export type InfluencerActivityState = 'idle' | 'working' | 'done';
export type InfluencerVideoActivityState = 'generating' | 'completed' | 'failed';

export interface InfluencerWorkspaceActivity {
  state: InfluencerActivityState;
  activeStep: number;
  request: string;
  video?: {
    state: InfluencerVideoActivityState;
    generationId?: string;
    startedAt: number;
    endedAt: number | null;
  };
}
