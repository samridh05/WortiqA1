import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export type NavTab = 'learn' | 'practice' | 'chapters' | 'words' | 'stats';

export interface NavTabItem {
  id: NavTab;
  label: string;
  icon: string;
  to: string;
}

export const NAV_TABS: NavTabItem[] = [
  { id: 'learn', label: 'Learn', icon: 'auto_stories', to: '/learn' },
  { id: 'practice', label: 'Practice', icon: 'quiz', to: '/practice' },
  { id: 'chapters', label: 'Chapters', icon: 'menu_book', to: '/chapters' },
  { id: 'words', label: 'Word Bank', icon: 'table_rows', to: '/words' },
  { id: 'stats', label: 'Stats', icon: 'bar_chart', to: '/stats' },
];

function getUserInitial(displayName: string): string {
  const trimmed = displayName.trim();
  return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() : '?';
}

export function Navbar() {
  const { user, logout } = useAuth();

  return (
    <>
      <header className="sticky top-0 z-50 h-14 w-full bg-[#131313]/90 backdrop-blur-md border-b border-[#e2e2e2]/[0.08]">
        <div className="max-w-[1280px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-4">
          {/* Left: WortiqA1 logo mark + wordmark */}
          <div className="flex items-center justify-start min-w-0">
            <Link
              to="/learn"
              className="inline-flex items-center gap-2.5 shrink-0 focus:outline-none group"
            >
              <img
                src="/wortiq-logo.png"
                alt="WortiqA1"
                className="w-7 h-7 rounded-lg object-cover border border-white/10 shrink-0 transition-transform duration-150 group-hover:scale-[1.03]"
              />
              <span className="font-sans text-[16px] leading-none font-semibold tracking-tight text-[#e2e2e2] group-hover:text-white transition-colors duration-150 whitespace-nowrap">
                WortiqA1
              </span>
            </Link>
          </div>

          {/* Center: Clean flat horizontal navigation links (dead-centered on desktop) */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center justify-center h-full gap-5 lg:gap-7 shrink-0"
          >
            {NAV_TABS.map((tab) => (
              <NavLink
                key={tab.id}
                to={tab.to}
                className={({ isActive }) =>
                  `h-full inline-flex items-center px-0.5 text-[14px] leading-none font-medium transition-colors duration-150 whitespace-nowrap ${
                    isActive
                      ? 'text-[#e2e2e2]'
                      : 'text-[#e5bcc4]/65 hover:text-[#e2e2e2]'
                  }`
                }
              >
                {({ isActive }) => (
                  <span className="relative leading-none">
                    {tab.label}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-[6px] left-0 right-0 h-[2px] rounded-full bg-[#ffb1c3]"
                      />
                    )}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>

          {/* Right: Flat account group */}
          <div className="flex items-center justify-end gap-2 shrink-0 min-w-0">
            {user && (
              <div className="flex items-center gap-2 shrink-0">
                <div
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full bg-[#2a2a2a] inline-flex items-center justify-center text-[12px] leading-none font-medium text-[#e2e2e2] shrink-0"
                >
                  {getUserInitial(user.displayName)}
                </div>
                <span className="text-[13px] leading-none font-medium text-[#e2e2e2]/85 max-w-[120px] truncate hidden lg:inline">
                  {user.displayName}
                </span>
                <button
                  type="button"
                  onClick={logout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="w-8 h-8 rounded-lg text-[#e5bcc4]/65 hover:text-[#e2e2e2] hover:bg-[#e2e2e2]/[0.06] transition-colors duration-150 inline-flex items-center justify-center shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#ffb1c3]/60"
                >
                  <span className="material-symbols-outlined w-4 h-4 inline-flex items-center justify-center text-[16px] leading-none">
                    logout
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile bottom navigation bar (quiet, flat baseline) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#131313]/95 backdrop-blur-md border-t border-[#e2e2e2]/[0.08] px-1 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))] flex items-center justify-around"
      >
        {NAV_TABS.map((tab) => (
          <NavLink
            key={tab.id}
            to={tab.to}
            className={({ isActive }) =>
              `relative flex-1 min-w-0 flex flex-col items-center justify-center py-1.5 rounded-lg text-[10px] leading-none font-medium transition-colors duration-150 ${
                isActive
                  ? 'text-[#e2e2e2]'
                  : 'text-[#e5bcc4]/65 hover:text-[#e2e2e2]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`material-symbols-outlined w-5 h-5 inline-flex items-center justify-center text-[19px] leading-none mb-1 ${
                    isActive ? 'text-[#ffb1c3]' : ''
                  }`}
                >
                  {tab.icon}
                </span>
                <span className="leading-none whitespace-nowrap">{tab.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
