'use client';

import Image from 'next/image';
import { Route } from 'lucide-react';

interface DispatchWorkflowCardProps {
  isEs: boolean;
}

/**
 * Preserved "Dispatch Workflow" card for future reuse on the marketing landing page.
 */
export default function DispatchWorkflowCard({ isEs }: DispatchWorkflowCardProps) {
  return (
    <div className="lg:col-span-7 bg-[#f5f7fa] rounded-2xl sm:rounded-3xl p-6 sm:p-8 border border-[#eaecf0]/80">
      <div className="flex items-center justify-between pb-6">
        <div className="flex items-center gap-2">
          <Route className="w-5 h-5 text-[#0a9d73]" />
          <span className="text-sm font-semibold text-[#101828]">
            {isEs ? 'Tu día, conectado' : 'Your day, connected'}
          </span>
        </div>
        <span className="text-[11px] font-bold text-[#667085] uppercase tracking-wider">
          {isEs ? 'FLUJO DE DESPACHO' : 'DISPATCH WORKFLOW'}
        </span>
      </div>

      {/* High-res rendered Map Route from Figma */}
      <div className="relative w-full aspect-[1392/560] bg-[#e5ebed] rounded-2xl overflow-hidden">
        <Image
          src="/marketing/dispatch_illustration_2x.png"
          alt="Smart Dispatch Route Map"
          fill
          className="object-cover"
          sizes="(max-width: 1024px) 100vw, 700px"
        />
      </div>

      {/* 3 Route Stops Cards */}
      <div className="grid grid-cols-3 gap-3 pt-6">
        <div className="bg-white rounded-xl p-3 border border-[#eaecf0] shadow-2xs text-xs font-medium text-[#344054] flex items-center gap-2">
          <span className="text-[#0a9d73] font-bold font-mono">01</span>
          <span>{isEs ? 'Primera visita' : 'First visit'}</span>
        </div>
        <div className="bg-white rounded-xl p-3 border border-[#eaecf0] shadow-2xs text-xs font-medium text-[#344054] flex items-center gap-2">
          <span className="text-[#0a9d73] font-bold font-mono">02</span>
          <span>{isEs ? 'Siguiente propiedad' : 'Next property'}</span>
        </div>
        <div className="bg-white rounded-xl p-3 border border-[#eaecf0] shadow-2xs text-xs font-medium text-[#344054] flex items-center gap-2">
          <span className="text-[#0a9d73] font-bold font-mono">03</span>
          <span>{isEs ? 'Job final' : 'Final job'}</span>
        </div>
      </div>
    </div>
  );
}
