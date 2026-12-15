import { Link, NavLink, Outlet } from 'react-router-dom';
import { Layers, Users } from 'lucide-react';

export function Layout() {
  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors duration-150 ${isActive
      ? 'bg-[#262421] text-[#efe9de] border border-[#efe9de]/10'
      : 'text-[#aaa398] border border-transparent hover:bg-[#1c1a18] hover:text-[#efe9de]'
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-[#161513] text-[#efe9de]">
      <header className="sticky top-0 z-30 border-b border-[#efe9de]/8 bg-[#12110f]/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-[17px] font-medium tracking-[-0.01em] text-[#efe9de]"
          >
            {/* Flat two-card geometric mark */}
            <span aria-hidden="true" className="relative flex h-6 w-6 items-center justify-center">
              <span className="absolute left-0.5 top-1 h-4 w-3 -rotate-6 rounded-[3px] border border-[#efe9de]/35 bg-[#1c1a18]" />
              <span className="absolute right-0.5 top-0.5 h-4 w-3 rotate-6 rounded-[3px] bg-[#d4a24c]" />
            </span>
            <span>
              <span className="text-[#d4a24c]">low</span>
              <span className="text-[#efe9de]">whiskey</span>
            </span>
          </Link>

          <nav className="flex items-center gap-1" aria-label="Primary Navigation">
            <NavLink to="/" end className={navLinkClass}>
              Modes
            </NavLink>
            <NavLink to="/single-player" className={navLinkClass}>
              <Layers className="h-4 w-4 text-[#8a847a]" strokeWidth={1.5} />
              <span className="hidden sm:inline">Single player</span>
            </NavLink>
            <NavLink to="/multiplayer" className={navLinkClass}>
              <Users className="h-4 w-4 text-[#8a847a]" strokeWidth={1.5} />
              <span className="hidden sm:inline">Multiplayer</span>
            </NavLink>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10 sm:py-12">
        <Outlet />
      </main>

      <footer className="border-t border-[#efe9de]/8 bg-[#12110f] py-5 text-xs text-[#8a847a]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6">
          <span>Lowwhiskey Card Table · Klondike Solitaire, Court Piece, Rummy, and Bluff</span>
          <span>
            Crafted by Priyanshu ·{' '}
            <a
              href="https://www.priyanshurawat.co.in"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded text-[#aaa398] underline decoration-[#efe9de]/20 underline-offset-4 transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-[#efe9de] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70"
            >
              www.priyanshurawat.co.in
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
