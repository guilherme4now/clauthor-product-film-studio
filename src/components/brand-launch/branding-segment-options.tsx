import { BRANDING_SEGMENT_GROUPS } from '@/lib/branding/segment-catalog';

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function matchingBrandingSegmentGroups(query = '', selectedId?: string | null) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return BRANDING_SEGMENT_GROUPS.map(group => ({
    ...group,
    entries: group.entries.filter(([id, label]) => id === selectedId || words.every(word => fold(group.label + ' ' + label + ' ' + id).includes(word))),
  })).filter(group => group.entries.length > 0);
}

/** Native grouped options: mobile-friendly, keyboard accessible and shared by Brand and Admin. */
export function BrandingSegmentOptions({ optionClassName, query = '', selectedId }: { optionClassName?: string; query?: string; selectedId?: string | null }) {
  const groups = matchingBrandingSegmentGroups(query, selectedId);
  return (
    <>
      {groups.map(group => (
        <optgroup key={group.id} label={group.label} className={optionClassName}>
          {group.entries.map(([id, label]) => (
            <option key={id} value={id} className={optionClassName}>{label}</option>
          ))}
        </optgroup>
      ))}
    </>
  );
}
