'use client';

import { useEffect, useState } from 'react';
import { getAutoStartRest, saveAutoStartRest } from '@/lib/auto-rest';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Label } from './ui/label';
import { Switch } from './ui/switch';

export function RestTimerCard() {
  const [autoStart, setAutoStart] = useState(true);

  useEffect(() => setAutoStart(getAutoStartRest()), []);

  const handleChange = (on: boolean) => {
    setAutoStart(on);
    saveAutoStartRest(on);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Rest Timer</CardTitle>
      </CardHeader>
      <CardContent className="flex items-center justify-between gap-4">
        <Label htmlFor="auto-start-rest" className="space-y-1">
          <span className="block">Start rest automatically</span>
          <span className="block text-sm font-normal leading-snug text-muted-foreground">
            Begin the rest timer when you tick off a set.
          </span>
        </Label>
        <Switch id="auto-start-rest" checked={autoStart} onCheckedChange={handleChange} />
      </CardContent>
    </Card>
  );
}
