'use client';

import type { getWarmUpSets } from '@/lib/plates';
import { cn } from '@/lib/utils';
import { ChevronDown, Flame } from 'lucide-react';
import { useState } from 'react';

interface WarmUpSetsProps {
  sets: ReturnType<typeof getWarmUpSets>;
  unit: 'kg' | 'lbs';
}

/** One line with the warm-up weights, which opens to show reps and plates. */
export function WarmUpSets({ sets, unit }: WarmUpSetsProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="rounded-lg bg-muted/60 text-sm">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
      >
        <Flame className="h-5 w-5 shrink-0 text-primary" />
        <span className="flex-1">
          Warm up: <span className="font-medium">{sets.map((set) => set.weight).join(', ')}</span> {unit}
        </span>
        <ChevronDown className={cn('h-5 w-5 shrink-0 text-muted-foreground', isOpen && 'rotate-180')} />
      </button>
      {isOpen && (
        <ul className="space-y-1.5 px-3 pb-3 pl-11">
          {sets.map(({ weight, reps, plates }) => (
            <li key={weight} className="flex justify-between gap-4">
              <span className="font-medium">
                {weight} {unit} x {reps}
              </span>
              <span className="text-right text-muted-foreground">
                {plates.length > 0 ? `${plates.join(' + ')} each side` : 'just the bar'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
