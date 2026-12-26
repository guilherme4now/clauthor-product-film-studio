import { BRANDING_SEGMENT_GROUPS } from '@/lib/branding/segment-catalog';

/** Native grouped options: mobile-friendly, keyboard accessible and shared by Brand and Admin. */
export function BrandingSegmentOptions({ optionClassName }: { optionClassName?: string }) {
  return (
    <>
      {BRANDING_SEGMENT_GROUPS.map(group => (
        <optgroup key={group.id} label={group.label} className={optionClassName}>
          {group.entries.map(([id, label]) => (
            <option key={id} value={id} className={optionClassName}>{label}</option>
          ))}
        </optgroup>
      ))}
    </>
  );
}
