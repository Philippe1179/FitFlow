'use client';
import { useContext, useState, type FormEvent } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AppContext } from '@/contexts/AppContext';
import { useToast } from '@/hooks/use-toast';
import { fromKg, toKg } from '@/lib/body-weight';

function GoalWeightForm({ onDone }: { onDone: () => void }) {
  const { userProfile, setUserProfile } = useContext(AppContext);
  const { toast } = useToast();
  const unit = userProfile?.displayWeightUnit || 'kg';
  const goal = userProfile?.goalWeight;
  const [from, setFrom] = useState(goal ? `${fromKg(goal.min, unit)}` : '');
  const [to, setTo] = useState(goal && goal.max !== goal.min ? `${fromKg(goal.max, unit)}` : '');

  const handleSave = (event: FormEvent) => {
    event.preventDefault();
    if (!userProfile) return;
    const first = Number(from);
    const second = to ? Number(to) : first;
    if (!(first > 0 && second > 0)) {
      toast({ variant: 'destructive', title: 'Enter a weight above 0.' });
      return;
    }
    setUserProfile({
      ...userProfile,
      goalWeight: {
        min: toKg(Math.min(first, second), unit),
        max: toKg(Math.max(first, second), unit),
      },
    });
    toast({ title: 'Goal saved!' });
    onDone();
  };

  const handleRemove = () => {
    if (!userProfile) return;
    setUserProfile({ ...userProfile, goalWeight: null });
    toast({ title: 'Goal removed.' });
    onDone();
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="goal-from">From ({unit})</Label>
          <Input
            id="goal-from"
            type="number"
            inputMode="decimal"
            step="0.1"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="goal-to">To ({unit}), optional</Label>
          <Input
            id="goal-to"
            type="number"
            inputMode="decimal"
            step="0.1"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
      </div>
      <DialogFooter className="gap-2 sm:gap-0">
        {goal && (
          <Button type="button" variant="outline" onClick={handleRemove}>
            Remove goal
          </Button>
        )}
        <Button type="submit" disabled={!from}>
          Save goal
        </Button>
      </DialogFooter>
    </form>
  );
}

export function GoalWeightDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Goal weight</DialogTitle>
          <DialogDescription>Set a range, or fill in only the first box for a single weight.</DialogDescription>
        </DialogHeader>
        <GoalWeightForm onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
