import React, { useState, useCallback, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Canvas } from '@react-three/fiber';
import VehicleSimulation3D from './VehicleSimulation3D';
import useTrafficStore from '../store/trafficStore';

// Fix default marker icon issue in Leaflet + React
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: markerIcon2x,
    iconUrl: markerIcon,
    shadowUrl: markerShadow,
});

// Custom markers using DivIcon for the premium look
const createAmbulanceIcon = () => L.divIcon({
  className: 'custom-div-icon',
  html: `<div class="w-6 h-6 bg-cyan-400 rounded-full border-4 border-black shadow-[0_0_15px_#22d3ee] flex items-center justify-center text-[10px] font-black animate-bounce">🚑</div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12]
});

const createHospitalIcon = () => L.divIcon({
  className: 'custom-div-icon',
  html: `<div class="w-10 h-10 bg-red-500 rounded-lg border-4 border-black shadow-[0_0_20px_#ef4444] animate-pulse flex items-center justify-center text-xl">🏥</div>`,
  iconSize: [40, 40],
  iconAnchor: [20, 20]
});

// Sync component to update viewState for Three.js
function MapViewStateSync({ setViewState }) {
  const map = useMapEvents({
    move: () => {
      const center = map.getCenter();
      setViewState(prev => ({
        ...prev,
        longitude: center.lng,
        latitude: center.lat,
        zoom: map.getZoom()
      }));
    },
    zoom: () => {
      const center = map.getCenter();
      setViewState(prev => ({
        ...prev,
        longitude: center.lng,
        latitude: center.lat,
        zoom: map.getZoom()
      }));
    }
  });
  return null;
}

export default function MapView3D({ cameraMode }) {
  const store = useTrafficStore();
  const [viewState, setViewState] = useState({
    longitude: 77.205,
    latitude: 28.614,
    zoom: 15,
    pitch: 0, // Leaflet is 2D
    bearing: 0
  });

  const onMapClick = useCallback((e) => {
    const { lat, lng } = e.latlng;
    if (!store.startPoint) {
      store.setStartPoint([lng, lat]);
    } else if (!store.endPoint) {
      store.setEndPoint([lng, lat]);
    } else {
      store.clearPoints();
      store.setStartPoint([lng, lat]);
    }
  }, [store]);

  // Handle map clicks in Leaflet
  function ClickHandler() {
    useMapEvents({
      click: onMapClick
    });
    return null;
  }

  return (
    <div className="w-full h-full relative rounded-[2.5rem] overflow-hidden border border-white/10 shadow-3xl bg-black">
      <div className={`transition-opacity duration-1000 ${cameraMode === 'overview' ? 'opacity-100' : 'opacity-20'}`}>
        <MapContainer
          center={[viewState.latitude, viewState.longitude]}
          zoom={viewState.zoom}
          zoomControl={false}
          attributionControl={false}
          className="w-full h-full"
          style={{ background: '#000' }}
        >
          <TileLayer
            url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
            subdomains="abcd"
            maxZoom={20}
          />
          
          <MapViewStateSync setViewState={setViewState} />
          <ClickHandler />

          {/* Origin Marker */}
          {store.startPoint && (
            <Marker 
              position={[store.startPoint[1], store.startPoint[0]]} 
              icon={createAmbulanceIcon()}
            />
          )}

          {/* Destination Marker */}
          {store.endPoint && (
            <Marker 
              position={[store.endPoint[1], store.endPoint[0]]} 
              icon={createHospitalIcon()}
            />
          )}

          {/* Route Path */}
          {store.routeCoordinates && store.routeCoordinates.length > 0 && (
            <>
              <Polyline 
                positions={store.routeCoordinates.map(c => [c[1], c[0]])} 
                pathOptions={{
                  color: '#22d3ee',
                  weight: 6,
                  opacity: 0.8,
                  lineCap: 'round',
                  lineJoin: 'round'
                }}
              />
              <Polyline 
                positions={store.routeCoordinates.map(c => [c[1], c[0]])} 
                pathOptions={{
                  color: '#22d3ee',
                  weight: 12,
                  opacity: 0.2,
                  lineCap: 'round',
                  lineJoin: 'round'
                }}
              />
            </>
          )}
        </MapContainer>
      </div>

      {/* 3D Vehicle Overlay (Synchronized Canvas) */}
      <div className="absolute inset-0 pointer-events-none z-[1000]">
        <Canvas camera={{ position: [0, 10, 20], fov: cameraMode === 'driver' ? 75 : 45 }}>
          <ambientLight intensity={0.5} />
          <pointLight position={[10, 10, 10]} intensity={1} />
          <VehicleSimulation3D viewState={viewState} cameraMode={cameraMode} />
        </Canvas>
      </div>

      {/* HUD Guidance */}
      <div className="absolute top-6 left-1/2 -translate-x-1/2 px-6 py-3 bg-black/80 backdrop-blur-xl border border-white/10 rounded-full flex items-center gap-4 pointer-events-none transition-all scale-90 md:scale-100 z-[1001]">
        {cameraMode !== 'overview' && (
          <div className="flex items-center gap-2 mr-4 pr-4 border-r border-white/10">
            <span className="text-[10px] font-black text-white/40 uppercase tracking-widest">{cameraMode} MODE</span>
          </div>
        )}
        {!store.startPoint ? (
          <div className="flex items-center gap-3">
             <div className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
             <span className="text-[10px] font-black text-cyan-400 uppercase tracking-widest whitespace-nowrap">Click Map To Set Ambulance Origin</span>
          </div>
        ) : !store.endPoint ? (
          <div className="flex items-center gap-3">
             <div className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
             <span className="text-[10px] font-black text-red-500 uppercase tracking-widest whitespace-nowrap">Select Destination Hospital</span>
          </div>
        ) : (
          <div className="flex items-center gap-3">
             <div className="w-2 h-2 rounded-full bg-emerald-400" />
             <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest whitespace-nowrap">Quantum Grid Active: {store.vehicleCount} Units Syncing</span>
          </div>
        )}
      </div>

      <div className="absolute bottom-6 left-6 flex flex-col gap-3 pointer-events-auto z-[1001]">
         <button onClick={() => store.clearPoints()} title="Reset Simulation" className="w-10 h-10 bg-black text-white hover:bg-red-500 border border-white/10 rounded-xl font-black transition-all text-xs flex items-center justify-center">↻</button>
      </div>
    </div>
  );
}



