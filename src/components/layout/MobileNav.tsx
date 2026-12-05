import { Activity, MapPin, RadioTower, ScrollText, Siren } from 'lucide-react';

export type NavSectionId = 'kawasan' | 'tren' | 'perangkat' | 'log' | 'jaringan';

interface MobileNavProps {
  activeSection: NavSectionId;
}

const NAV_ITEMS: { id: NavSectionId; label: string; Icon: typeof MapPin }[] = [
  { id: 'kawasan', label: 'Kawasan', Icon: MapPin },
  { id: 'tren', label: 'Tren', Icon: Activity },
  { id: 'perangkat', label: 'Sirene', Icon: Siren },
  { id: 'log', label: 'Log', Icon: ScrollText },
  { id: 'jaringan', label: 'Jaringan', Icon: RadioTower },
];

export function MobileNav({ activeSection }: MobileNavProps) {
  return (
    <nav
      aria-label="Navigasi bagian dashboard"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const active = activeSection === id;
          return (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={active ? 'location' : undefined}
                className={`relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] no-underline transition-colors ${
                  active
                    ? 'font-bold text-accent'
                    : 'font-medium text-ink-muted hover:text-ink'
                }`}
              >
                {active && (
                  <span
                    className="absolute inset-x-3 top-0 h-[3px] rounded-b-full bg-accent"
                    aria-hidden="true"
                  />
                )}
                <Icon size={18} strokeWidth={2} aria-hidden="true" />
                <span>{label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
