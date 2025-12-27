import React from "react";
import { Link } from "react-router-dom";

export default function LegalShell({ title, children }) {
  return (
    <div className="min-h-screen bg-black text-white font-cinzel tracking-wide antialiased">
      <header className="nv-header sticky top-0 z-30">
        <div className="mx-auto max-w-6xl px-4 py-3 md:px-6 md:py-4 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 min-w-0">
            <img
              src="/assets/LOGO.png.png"
              alt="Night Vision"
              className="rounded glow-pulse h-10 w-10 md:h-12 md:w-12 shrink-0"
            />
            <span className="hidden sm:inline text-[10px] md:text-xs tracking-widest text-neutral-200 truncate">
              NIGHT VISION
            </span>
          </Link>

          <nav className="flex items-center gap-2 md:gap-4 text-[10px] md:text-xs text-neutral-300 flex-wrap justify-end">
            <Link to="/eshop" className="whitespace-nowrap hover:text-white rounded-lg border border-neutral-800 bg-neutral-950/30 px-3 py-1.5">
              ESHOP
            </Link>
            <Link to="/contact" className="hidden" aria-hidden="true">Contact</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 md:px-6 py-10">
        <h1 className="text-2xl md:text-3xl font-semibold tracking-wide">{title}</h1>
        <div className="mt-5 space-y-4 text-sm md:text-[15px] text-white/80 normal-case leading-relaxed">
          {children}
        </div>
      </main>

      <footer className="border-t border-neutral-900 bg-black py-10 text-center text-[10px] md:text-xs text-neutral-400 tracking-widest">
        <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 px-4">
          <Link className="hover:text-white" to="/mentions-legales">MENTIONS LÉGALES</Link>
          <span className="text-neutral-700">·</span>
          <Link className="hover:text-white" to="/confidentialite">CONFIDENTIALITÉ</Link>
          <span className="text-neutral-700">·</span>
          <Link className="hover:text-white" to="/cgv">CGV</Link>
        </div>
        <div className="mt-2">© NIGHT VISION</div>
      </footer>
    </div>
  );
}
