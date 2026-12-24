'use client';

import { useEffect, useState } from 'react';
import { Share } from 'lucide-react';

/** iPhones only allow notifications from web apps opened from the Home Screen. */
export function InstallForAlertsHint() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const isIos =
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isInstalled = window.matchMedia('(display-mode: standalone)').matches;
    setShow(isIos && !isInstalled);
  }, []);

  if (!show) return null;
  return (
    <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
      <Share className="h-4 w-4 shrink-0 text-primary" />
      <span>
        To get rest alerts while using other apps, tap Share, then Add to Home Screen, and open
        FitFlow from there.
      </span>
    </div>
  );
}
