'use client';

import Link from 'next/link';
import PradoLogo from '@/components/PradoLogo';
import { useState } from 'react';
import LiveDemoModal from '@/components/LiveDemoModal';
import { getAppPageUrl } from '@/lib/appLinks';

interface FooterProps {
  locale?: string;
  onOpenLiveDemo?: () => void;
}

export default function Footer({ locale = 'en', onOpenLiveDemo }: FooterProps) {
  const isEs = locale.toLowerCase().startsWith('es');
  const [isDemoModalOpen, setIsDemoModalOpen] = useState(false);

  const handleOpenLiveDemo = (e: React.MouseEvent) => {
    e.preventDefault();
    if (onOpenLiveDemo) {
      onOpenLiveDemo();
    } else {
      setIsDemoModalOpen(true);
    }
  };

  return (
    <>
      <footer className="bg-white border-t border-[#eaecf0] pt-16 pb-12 px-6 md:px-12 text-slate-600">
        <div className="max-w-7xl mx-auto">
          {/* Top navigation grid */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-10 md:gap-8 pb-12">
            {/* Brand & Purpose column (2 cols wide on desktop) */}
            <div className="md:col-span-2 space-y-4">
              <Link href={`/${locale}`} className="inline-block hover:opacity-95 transition">
                <PradoLogo theme="light" size="md" subtitle="Field Service Management" />
              </Link>
              <p className="text-sm text-[#667085] max-w-sm leading-relaxed">
                {isEs
                  ? 'Una forma más clara de gestionar el trabajo y el negocio detrás de él.'
                  : 'A clearer way to manage the work and the business behind it.'}
              </p>
              <div className="flex items-center gap-3 pt-1">
                <a
                  href="https://www.facebook.com/pradofieldservice/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Prado on Facebook"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#eaecf0] text-[#667085] hover:border-[#d0d5dd] hover:text-[#101828] hover:bg-slate-50 transition"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
                  </svg>
                </a>
                <a
                  href="https://www.instagram.com/pradofieldservice/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Prado on Instagram"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#eaecf0] text-[#667085] hover:border-[#d0d5dd] hover:text-[#101828] hover:bg-slate-50 transition"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                  </svg>
                </a>
              </div>
            </div>

            {/* Platform column */}
            <div className="space-y-4">
              <h4 className="text-xs font-bold text-[#101828] uppercase tracking-wider">
                {isEs ? 'Plataforma' : 'Platform'}
              </h4>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <a href="#platform" className="text-[#667085] hover:text-[#101828] transition cursor-pointer">
                    {isEs ? 'Funciones' : 'Features'}
                  </a>
                </li>
                <li>
                  <a href="#industries" className="text-[#667085] hover:text-[#101828] transition cursor-pointer">
                    {isEs ? 'Industrias' : 'Industries'}
                  </a>
                </li>
                <li>
                  <a href="#pricing" className="text-[#667085] hover:text-[#101828] transition cursor-pointer">
                    {isEs ? 'Precios' : 'Pricing'}
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={handleOpenLiveDemo}
                    className="text-[#667085] hover:text-[#101828] transition cursor-pointer text-left"
                  >
                    {isEs ? 'Demo en Vivo' : 'Live Demo'}
                  </button>
                </li>
              </ul>
            </div>

            {/* Resources column */}
            <div className="space-y-4">
              <h4 className="text-xs font-bold text-[#101828] uppercase tracking-wider">
                {isEs ? 'Recursos' : 'Resources'}
              </h4>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <Link href={`/${locale}/blog`} className="text-[#667085] hover:text-[#101828] transition">
                    {isEs ? 'Blog' : 'Blog'}
                  </Link>
                </li>
                <li>
                  <Link href={`/${locale}/support`} className="text-[#667085] hover:text-[#101828] transition">
                    {isEs ? 'Soporte' : 'Support'}
                  </Link>
                </li>
              </ul>
            </div>

            {/* Get Started column */}
            <div className="space-y-4">
              <h4 className="text-xs font-bold text-[#101828] uppercase tracking-wider">
                {isEs ? 'Comenzar' : 'Get started'}
              </h4>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <a
                    href={getAppPageUrl(locale, 'signup')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#667085] hover:text-[#0a9d73] transition cursor-pointer font-medium text-left"
                  >
                    {isEs ? 'Prueba Gratis de 30 Días' : '30-day Free Trial'}
                  </a>
                </li>
                <li>
                  <a
                    href={getAppPageUrl(locale, 'login')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#667085] hover:text-[#101828] transition"
                  >
                    {isEs ? 'Iniciar Sesión' : 'Sign In'}
                  </a>
                </li>
              </ul>
            </div>
          </div>

          {/* Bottom legal row */}
          <div className="pt-8 border-t border-[#eaecf0] flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-[#667085]">
            <p>&copy; {new Date().getFullYear()} Prado Systems.</p>
            <div className="flex items-center gap-6">
              <Link href={`/${locale}/privacy`} className="hover:text-[#101828] transition">
                {isEs ? 'Política de Privacidad' : 'Privacy Policy'}
              </Link>
              <Link href={`/${locale}/terms`} className="hover:text-[#101828] transition">
                {isEs ? 'Términos y Condiciones' : 'Terms & Conditions'}
              </Link>
            </div>
          </div>
        </div>
      </footer>

      {!onOpenLiveDemo && (
        <LiveDemoModal
          isOpen={isDemoModalOpen}
          onClose={() => setIsDemoModalOpen(false)}
          locale={locale}
        />
      )}
    </>
  );
}