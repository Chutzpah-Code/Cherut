import { VisionBoardItem } from '@/lib/api/services/vision-board';

// The 8 fields that count toward the "X/8" visualization progress — current
// state (currentEmotion/currentEnergy/currentConfidence) is NOT among them,
// since those are always-defaulted "current state" fields, not visualization
// content the user writes.
const VISUALIZATION_PROGRESS_FIELDS = [
  'desiredState',
  'empoweringBelief',
  'outcomeVisualizationText',
  'processVisualizationText',
  'likelyObstacle',
  'obstacleResponse',
  'nextAction',
  'nextActionDueDate',
] as const satisfies readonly (keyof VisionBoardItem)[];

export const VISUALIZATION_PROGRESS_TOTAL = VISUALIZATION_PROGRESS_FIELDS.length;

export function countFilledVisualizationFields(item: Partial<VisionBoardItem>): number {
  return VISUALIZATION_PROGRESS_FIELDS.reduce((count, field) => {
    const value = item[field];
    return count + (typeof value === 'string' && value.trim() ? 1 : 0);
  }, 0);
}

// currentEmotion's valid values ("how are you feeling right now?", in the
// edit drawer) — a separate, smaller vocabulary from the session player's
// own check-in feelings. Exported so callers can validate a stored value
// before passing it to t() — currentEmotion used to also get overwritten
// by the check-in's feeling (a different vocabulary), so an old item can
// still hold a value outside this list; translating that blindly renders
// the raw missing-key string instead of falling back gracefully.
export const EDIT_DRAWER_FEELING_OPTIONS = [
  'calm', 'confidence', 'courage', 'clarity', 'gratitude',
  'motivation', 'security', 'freedom', 'focus', 'joy',
] as const;
