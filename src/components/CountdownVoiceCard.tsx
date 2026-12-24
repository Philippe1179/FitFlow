'use client';

import { useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import {
  COUNTDOWN_VOICES,
  countdownClipUrl,
  getCountdownVoice,
  saveCountdownVoice,
  type CountdownVoiceId,
} from '@/lib/countdown-voices';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Label } from './ui/label';
import { RadioGroup, RadioGroupItem } from './ui/radio-group';

/** Lets the user pick the HIIT countdown voice. Choosing a voice also plays it. */
export function CountdownVoiceCard() {
  const [voice, setVoice] = useState<CountdownVoiceId | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setVoice(getCountdownVoice());
    return () => audioRef.current?.pause();
  }, []);

  const playPreview = (id: CountdownVoiceId) => {
    audioRef.current?.pause();
    const audio = new Audio(countdownClipUrl(id, 'preview.mp3'));
    audioRef.current = audio;
    audio.play().catch(() => {});
  };

  const handleChange = (value: string) => {
    const id = value as CountdownVoiceId;
    setVoice(id);
    saveCountdownVoice(id);
    playPreview(id);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Countdown Voice</CardTitle>
        <CardDescription>Counts down the last 5 seconds of each HIIT interval.</CardDescription>
      </CardHeader>
      <CardContent>
        <RadioGroup value={voice ?? ''} onValueChange={handleChange} className="sm:grid-cols-2">
          {COUNTDOWN_VOICES.map(({ id, name, description }) => (
            <div key={id} className="flex items-center gap-3 rounded-md bg-muted/50 pl-3 pr-1 py-1">
              <RadioGroupItem value={id} id={`voice-${id}`} />
              <Label htmlFor={`voice-${id}`} className="flex-1 cursor-pointer py-2 font-normal">
                <span className="font-medium">{name}</span>
                <span className="block text-xs text-muted-foreground mt-1">{description}</span>
              </Label>
              <Button variant="ghost" size="icon" onClick={() => playPreview(id)} title={`Hear ${name}`}>
                <Volume2 className="h-4 w-4 text-muted-foreground" />
                <span className="sr-only">Hear {name}</span>
              </Button>
            </div>
          ))}
        </RadioGroup>
      </CardContent>
    </Card>
  );
}
