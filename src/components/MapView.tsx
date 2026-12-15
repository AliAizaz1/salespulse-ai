import React, { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { BusinessRecord } from '../types';

interface MapViewProps {
  businesses: BusinessRecord[];
  onSelectBusiness?: (b: BusinessRecord) => void;
}

// Custom Leaflet Pin Icons
const createCustomIcon = (priority: string) => {
  const color = priority === 'HOT' ? '#f43f5e' : priority === 'WARM' ? '#f59e0b' : '#3b82f6';
  return L.divIcon({
    className: 'custom-map-pin',
    html: `<div style="background-color: ${color}; width: 14px; height: 14px; border-radius: 50%; border: 2px solid white; box-shadow: 0 0 8px ${color};"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7]
  });
};

function MapRecenter({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, 11);
  }, [center[0], center[1], map]);
  return null;
}

export const MapView: React.FC<MapViewProps> = ({ businesses, onSelectBusiness }) => {
  // Center coordinates defaulting to Texas / US center
  const defaultCenter: [number, number] = [31.9686, -99.9018];

  const validPoints = businesses.filter(b => b.latitude && b.longitude && b.latitude !== 0);

  const center: [number, number] = validPoints.length > 0
    ? [validPoints[0].latitude, validPoints[0].longitude]
    : defaultCenter;

  return (
    <div className="w-full h-80 sm:h-96 rounded-xl overflow-hidden border border-slate-800 shadow-inner relative z-0">
      <MapContainer center={center} zoom={6} scrollWheelZoom={true} className="w-full h-full">
        <MapRecenter center={center} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {validPoints.map((b) => (
          <Marker
            key={b.id}
            position={[b.latitude, b.longitude]}
            icon={createCustomIcon(b.priority)}
          >
            <Popup>
              <div className="p-1 space-y-1 text-slate-800">
                <div className="font-bold text-xs">{b.name}</div>
                <div className="text-[11px] text-slate-600">{b.city}, {b.state}</div>
                <div className="flex items-center space-x-2 text-[11px]">
                  <span className="font-semibold text-amber-600">★ {b.rating} ({b.reviewCount})</span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold text-white ${
                    b.priority === 'HOT' ? 'bg-rose-600' : b.priority === 'WARM' ? 'bg-amber-600' : 'bg-blue-600'
                  }`}>
                    {b.priority} ({b.opportunityScore}/100)
                  </span>
                </div>
                {onSelectBusiness && (
                  <button
                    onClick={() => onSelectBusiness(b)}
                    className="mt-1.5 text-[11px] font-semibold text-blue-600 underline"
                  >
                    View Lead Analysis & Pitch →
                  </button>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
};
