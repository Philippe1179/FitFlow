'use client';

import { AppContext } from '@/contexts/AppContext';
import { getPlateSetup, PLATE_SIZES } from '@/lib/plates';
import type { PlateSetup } from '@/lib/types';
import { Minus, Plus } from 'lucide-react';
import { useContext, useState, type ReactNode } from 'react';
import { NumberPickerDialog } from './NumberPickerDialog';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './ui/dialog';

const MAX_PAIRS = 10;

/** Where the user says which bar and plates they own. */
export function MyPlatesDialog({ trigger }: { trigger: ReactNode }) {
  const { userProfile, setUserProfile } = useContext(AppContext);
  const unit = userProfile?.displayWeightUnit || 'kg';
  const [isOpen, setIsOpen] = useState(false);
  const [setup, setSetup] = useState<PlateSetup>(() => getPlateSetup(userProfile, unit));

  const handleOpenChange = (open: boolean) => {
    if (open) setSetup(getPlateSetup(userProfile, unit));
    setIsOpen(open);
  };

  const changePairs = (size: number, amount: number) =>
    setSetup((prev) => ({ ...prev, pairs: { ...prev.pairs, [size]: (prev.pairs[size] ?? 0) + amount } }));

  const handleSave = () => {
    if (userProfile) {
      setUserProfile({ ...userProfile, plateSetups: { ...userProfile.plateSetups, [unit]: setup } });
    }
    setIsOpen(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto p-4 sm:max-w-xs">
        <DialogHeader>
          <DialogTitle>My Plates</DialogTitle>
          <DialogDescription>Count pairs: two 45s are 1 pair.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          <div className="flex items-center justify-between border-b pb-2">
            <span className="font-medium">Bar</span>
            <NumberPickerDialog
              title={`Bar Weight (${unit})`}
              initialValue={setup.bar}
              onSave={(bar) => setSetup((prev) => ({ ...prev, bar }))}
              incrementSteps={[2.5, 5, 10]}
              trigger={
                <Button variant="outline" aria-label="Bar weight">
                  {setup.bar} {unit}
                </Button>
              }
            />
          </div>
          {PLATE_SIZES[unit].map((size) => {
            const pairs = setup.pairs[size] ?? 0;
            return (
              <div key={size} className="flex items-center justify-between">
                <span className={pairs ? 'font-medium' : 'text-muted-foreground'}>
                  {size} {unit}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`Fewer ${size} ${unit} plates`}
                    disabled={pairs === 0}
                    onClick={() => changePairs(size, -1)}
                  >
                    <Minus className="h-4 w-4" />
                  </Button>
                  <span className="w-16 text-center text-sm tabular-nums">
                    {pairs} {pairs === 1 ? 'pair' : 'pairs'}
                  </span>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`More ${size} ${unit} plates`}
                    disabled={pairs >= MAX_PAIRS}
                    onClick={() => changePairs(size, 1)}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
        <DialogFooter>
          <Button onClick={handleSave} className="h-12 w-full text-lg">
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
