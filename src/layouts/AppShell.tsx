import { NavLink, Outlet } from 'react-router-dom';
import { Home, BookOpen, Compass, User } from 'lucide-react';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/library', label: 'Library', icon: BookOpen },
  { to: '/resources', label: 'Resources', icon: Compass },
  { to: '/profile', label: 'Profile', icon: User },
];

export function AppShell() {
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 border-r border-slate-200 bg-white px-4 py-6">
        <div className="px-2 mb-8">
          <div className="text-lg font-bold tracking-tight text-slate-900">
            Merit Badge Workbook
          </div>
          <div className="text-xs text-slate-500">Digital Scout Organizer</div>
        </div>
        <nav className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon className="h-5 w-5" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto flex gap-3 px-2 text-xs text-slate-500"><NavLink to="/privacy" className="hover:text-slate-900">Privacy</NavLink><NavLink to="/terms" className="hover:text-slate-900">Terms</NavLink></div>
      </aside>

      <main className="flex-1 md:pl-60 pb-24 md:pb-10">
        <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
          <Outlet />
        </div>
      </main>

      <nav
        aria-label="Primary Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-xs"
      >
        <div className="grid grid-cols-4 h-16">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                  isActive ? 'text-emerald-700 font-semibold' : 'text-slate-500'
                }`
              }
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
