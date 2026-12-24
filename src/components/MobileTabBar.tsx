'use client';

import { useContext } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarDays, Footprints, Home, LineChart } from 'lucide-react';
import { AppContext } from '@/contexts/AppContext';
import { cn } from '@/lib/utils';

const TABS = [
  { href: '/', label: 'Home', icon: Home, paths: ['/'] },
  { href: '/plan', label: 'Plan', icon: CalendarDays, paths: ['/plan', '/plans', '/edit-plan'] },
  { href: '/cardio', label: 'Cardio', icon: Footprints, paths: ['/cardio'] },
  { href: '/progress', label: 'Progress', icon: LineChart, paths: ['/progress'] },
];

/** Workouts have their own controls, and a stray tap on a tab would leave the session. */
const HIDDEN_ON = ['/workout/', '/cardio/hiit/'];

export function MobileTabBar() {
  const pathname = usePathname();
  const { userProfile } = useContext(AppContext);

  if (!userProfile || HIDDEN_ON.some((path) => pathname.startsWith(path))) return null;

  return (
    <nav
      aria-label="Main"
      className="sticky bottom-0 z-20 grid grid-cols-4 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {TABS.map(({ href, label, icon: Icon, paths }) => {
        const isActive = paths.some((path) => pathname === path || (path !== '/' && pathname.startsWith(`${path}/`)));
        return (
          <Link
            key={href}
            href={href}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium',
              isActive ? 'text-primary' : 'text-muted-foreground'
            )}
          >
            <Icon className="h-6 w-6" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
