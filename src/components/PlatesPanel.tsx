'use client';

import { findLoad, type BarLoad } from '@/lib/plates';
import { useState } from 'react';
import { BarPlates } from './BarPlates';
import { MyPlatesDialog } from './MyPlatesDialog';
import { Button } from './ui/button';

interface PlatesPanelProps {
  loads: BarLoad[];
  weight: number;
  unit: 'kg' | 'lbs';
  /** Other lifts only show the plates when asked. */
  isBarbell: boolean;
  onPick: (weight: number) => void;
}

/** Shows what to put on each side of the bar for a weight. */
export function PlatesPanel({ loads, weight, unit, isBarbell, onPick }: PlatesPanelProps) {
  const [isShown, setIsShown] = useState(isBarbell);

  if (!isShown) {
    return (
      <Button variant="ghost" size="sm" className="mt-2 w-full text-muted-foreground" onClick={() => setIsShown(true)}>
        Show plates for a barbell
      </Button>
    );
  }

  const { exact, below, above } = findLoad(loads, weight);
  return (
    <div className="mt-2 space-y-2 rounded-lg bg-muted/60 p-3 text-center text-sm">
      {exact ? (
        <>
          <BarPlates plates={exact.plates} />
          <p>
            {exact.plates.length > 0 ? (
              <>
                Each side: <span className="font-semibold">{exact.plates.join(' + ')}</span>
              </>
            ) : (
              'Just the bar'
            )}
          </p>
        </>
      ) : (
        <>
          <p>{below ? "Your plates can't make this weight." : `Your bar alone is ${loads[0].weight} ${unit}.`}</p>
          <div className="flex justify-center gap-2">
            {[below, above].map(
              (load) =>
                load && (
                  <Button key={load.weight} size="sm" variant="outline" onClick={() => onPick(load.weight)}>
                    Use {load.weight}
                  </Button>
                )
            )}
          </div>
        </>
      )}
      <MyPlatesDialog
        trigger={
          <Button variant="link" size="sm" className="h-auto p-0">
            Edit my plates
          </Button>
        }
      />
    </div>
  );
}
