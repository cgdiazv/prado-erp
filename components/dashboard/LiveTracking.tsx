'use client';

import React, { useEffect, useState } from 'react';
import { Navigation, Truck } from 'lucide-react';
import LiveGpsMap from '@/components/maps/LiveGpsMap';

type Vehicle = {
  id: string;
  name: string;
  driver: string;
  status: 'moving' | 'idle' | 'alert' | 'offline';
  speed: number;
  destination: string;
  lat: number;
  lng: number;
};

type TrackingTabId = 'map' | 'active-vehicles';

interface LiveTrackingProps {
  locale?: string;
}

export default function LiveTracking({ locale = 'en' }: LiveTrackingProps) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TrackingTabId>('active-vehicles');
  const [isLoading, setIsLoading] = useState(true);

  const isEs = locale.toLowerCase().startsWith('es');

  const fetchLiveLocations = async () => {
    try {
      const res = await fetch('/api/telematics/location');
      if (res.ok) {
        const data = await res.json();
        if (data.vehicles && Array.isArray(data.vehicles)) {
          setVehicles(data.vehicles);
          setSelectedVehicleId((prev) =>
            prev && data.vehicles.some((v: Vehicle) => v.id === prev) ? prev : null
          );
        }
      }
    } catch (err) {
      console.error('[LiveTracking] Failed to fetch live locations:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveLocations();
    const interval = setInterval(fetchLiveLocations, 3000);
    return () => clearInterval(interval);
  }, []);

  const tabs: { id: TrackingTabId; label: string; count?: number }[] = [
    {
      id: 'active-vehicles',
      label: isEs ? 'Vehículos Activos' : 'Active Vehicles',
      count: vehicles.length,
    },
    {
      id: 'map',
      label: isEs ? 'Mapa' : 'Map',
    },
  ];

  const handleSelectVehicle = (vehicleId: string) => {
    setSelectedVehicleId(vehicleId);
    setActiveTab('map');
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {isEs ? 'Telemetría y Rastreo GPS en Vivo' : 'Live Fleet Telematics & GPS Stream'}
          </h1>
          <p className="text-xs text-slate-500">
            {isEs
              ? 'Rastreo GPS en tiempo real, verificación de geocercas y flujo de telemetría de vehículos.'
              : 'Real-time GPS tracking, geofence site verification, and vehicle telemetry stream.'}
          </p>
        </div>
      </div>

      {/* Horizontal Tabs Navigation */}
      <div className="border-b border-slate-200">
        <nav
          className="flex items-center space-x-8 -mb-px overflow-x-auto no-scrollbar"
          role="tablist"
          aria-label={isEs ? 'Pestañas de rastreo en vivo' : 'Live tracking tabs'}
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                role="tab"
                type="button"
                aria-selected={isActive}
                aria-controls={`tabpanel-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`whitespace-nowrap pb-3 pt-1 px-1 text-sm transition-all border-b-[3px] cursor-pointer inline-flex items-center gap-2 ${
                  isActive
                    ? 'border-emerald-600 text-slate-900 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300 font-medium'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                      isActive
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Tab Panels */}
      <div>
        {/* Tab 1: Map */}
        <div
          id="tabpanel-map"
          role="tabpanel"
          aria-labelledby="tab-map"
          className={activeTab === 'map' ? 'block' : 'hidden'}
        >
          <LiveGpsMap vehicles={vehicles} selectedVehicleId={selectedVehicleId} />
        </div>

        {/* Tab 1: Active Vehicles */}
        <div
          id="tabpanel-active-vehicles"
          role="tabpanel"
          aria-labelledby="tab-active-vehicles"
          className={activeTab === 'active-vehicles' ? 'block' : 'hidden'}
        >
          {isLoading ? (
            <div className="h-32 rounded-xl border border-slate-200 bg-slate-100/80 animate-pulse" />
          ) : vehicles.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-8 text-center">
              <p className="text-sm font-semibold text-slate-700">
                {isEs ? 'No hay vehículos activos en este momento' : 'No active vehicles right now'}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {isEs
                  ? 'Los vehículos aparecerán aquí cuando un conductor inicie turno en el Portal de Chofer.'
                  : 'Vehicles appear here once a driver starts a shift in the Driver Portal.'}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Cards (< md) */}
              <div className="md:hidden space-y-3">
                {vehicles.map((vehicle) => {
                  const isSelected = selectedVehicleId === vehicle.id;
                  return (
                    <div
                      key={vehicle.id}
                      onClick={() => handleSelectVehicle(vehicle.id)}
                      className={`cursor-pointer space-y-2 rounded-xl border p-4 transition shadow-2xs ${
                        isSelected
                          ? 'border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-500/30'
                          : 'border-slate-200 bg-white hover:border-emerald-300 hover:shadow-xs'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 text-sm font-bold text-slate-900">
                          <Truck size={16} className="text-emerald-600 shrink-0" />
                          <span className="truncate">{vehicle.name}</span>
                        </span>
                        <span
                          className={`rounded-[5px] border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            vehicle.status === 'moving'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : vehicle.status === 'alert'
                              ? 'border-rose-300 bg-rose-50 text-rose-700'
                              : vehicle.status === 'offline'
                              ? 'border-slate-200 bg-slate-100 text-slate-500'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                        >
                          {vehicle.status === 'moving'
                            ? (isEs ? 'En movimiento' : 'Moving')
                            : vehicle.status === 'alert'
                            ? (isEs ? 'Alerta' : 'Alert')
                            : vehicle.status === 'offline'
                            ? (isEs ? 'Fuera de turno' : 'Off Duty')
                            : (isEs ? 'En espera' : 'Idle')}
                        </span>
                      </div>

                      <div className="flex justify-between text-xs text-slate-500">
                        <span>
                          {isEs ? 'Conductor' : 'Driver'}: <strong className="text-slate-800">{vehicle.driver}</strong>
                        </span>
                        <span>
                          {isEs ? 'Velocidad' : 'Speed'}: <strong className="text-slate-800">{vehicle.speed} mph</strong>
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
                        <Navigation size={12} className="text-emerald-600 shrink-0" />
                        <span className="truncate">{vehicle.destination}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Standalone Table (>= md) */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">{isEs ? 'Vehículo' : 'Vehicle'}</th>
                      <th className="py-3 px-4">{isEs ? 'Conductor' : 'Driver'}</th>
                      <th className="py-3 px-4">{isEs ? 'Estado' : 'Status'}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{isEs ? 'Velocidad' : 'Speed'}</th>
                      <th className="py-3 px-4">{isEs ? 'Destino' : 'Destination'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white text-xs">
                    {vehicles.map((vehicle) => {
                      const isSelected = selectedVehicleId === vehicle.id;
                      return (
                        <tr
                          key={vehicle.id}
                          onClick={() => handleSelectVehicle(vehicle.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-emerald-50/60' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                            <span className="inline-flex items-center gap-2">
                              <Truck size={15} className="text-emerald-600 shrink-0" />
                              <span>{vehicle.name}</span>
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-700 font-medium whitespace-nowrap">
                            {vehicle.driver}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center rounded-[5px] border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                vehicle.status === 'moving'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : vehicle.status === 'alert'
                                  ? 'border-rose-300 bg-rose-50 text-rose-700'
                                  : vehicle.status === 'offline'
                                  ? 'border-slate-200 bg-slate-100 text-slate-500'
                                  : 'border-slate-200 bg-slate-50 text-slate-700'
                              }`}
                            >
                              {vehicle.status === 'moving'
                                ? (isEs ? 'En movimiento' : 'Moving')
                                : vehicle.status === 'alert'
                                ? (isEs ? 'Alerta' : 'Alert')
                                : vehicle.status === 'offline'
                                ? (isEs ? 'Fuera de turno' : 'Off Duty')
                                : (isEs ? 'En espera' : 'Idle')}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-700 font-mono whitespace-nowrap">
                            {vehicle.speed} mph
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">
                            <span className="inline-flex items-center gap-1.5 max-w-[320px] truncate">
                              <Navigation size={12} className="text-emerald-600 shrink-0" />
                              <span className="truncate">{vehicle.destination}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
