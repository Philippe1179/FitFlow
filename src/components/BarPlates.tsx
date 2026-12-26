import type { BarLoad } from '@/lib/plates';

/** One end of the bar, with its plates drawn to scale by size. */
export function BarPlates({ plates }: { plates: BarLoad['plates'] }) {
  return (
    <div aria-hidden className="flex h-16 items-center justify-center">
      <div className="h-2 w-8 rounded-l-full bg-muted-foreground/40" />
      <div className="h-5 w-1.5 bg-muted-foreground/60" />
      {plates.map((plate, i) => (
        <div
          key={i}
          className="ml-0.5 flex w-7 items-center justify-center rounded bg-primary text-[11px] font-bold text-primary-foreground"
          style={{ height: `${Math.round(24 + 40 * Math.min(1, plate / plates[0]) * Math.min(1, plates[0] / 25))}px` }}
        >
          {plate}
        </div>
      ))}
      <div className="ml-0.5 h-3 w-8 rounded-r-sm bg-muted-foreground/40" />
    </div>
  );
}
