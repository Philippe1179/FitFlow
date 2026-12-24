import type { ReactNode } from 'react';
import { Card } from './ui/card';

/** One figure in a compact row of stats. */
export function StatTile({ label, value, icon }: { label: string; value: ReactNode; icon: ReactNode }) {
  return (
    <Card className="h-full p-4 text-left">
      <div className="flex items-center justify-between gap-1 text-muted-foreground">
        <span className="truncate text-xs font-medium">{label}</span>
        {icon}
      </div>
      <div className="mt-1 truncate font-headline text-xl font-bold">{value}</div>
    </Card>
  );
}
