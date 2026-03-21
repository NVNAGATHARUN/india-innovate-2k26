import React, { useMemo, useRef, useState, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Box, Sphere, Sky, Stars, Cloud, Plane, MeshDistortMaterial, Text, Float } from '@react-three/drei';
import * as THREE from 'three';
import useTrafficStore from '../store/trafficStore';

const VEHICLE_COLORS = {
  car: '#3b82f6',
  bike: '#10b981',
  bus: '#f59e0b',
  truck: '#ef4444',
  ambulance: '#22d3ee'
};

function Vehicle({ type, position, rotation }) {
  const color = VEHICLE_COLORS[type] || '#ffffff';
  return (
    <group position={position} rotation={rotation}>
      <Box args={type === 'bus' ? [0.1, 0.1, 0.3] : [0.08, 0.05, 0.15]}>
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1} toneMapped={false} />
      </Box>
      {/* Headlights for immersion */}
      <pointLight position={[0, 0, 0.1]} intensity={0.5} color="#fff" distance={0.5} />
    </group>
  );
}

function TrafficLight({ signal, position }) {
  const color = signal === 'GREEN' ? '#10b981' : (signal === 'YELLOW' ? '#f59e0b' : '#ef4444');
  return (
    <group position={position}>
      <Box args={[0.04, 0.25, 0.04]}>
        <meshStandardMaterial color="#111" />
      </Box>
      <Sphere args={[0.03]} position={[0, 0.08, 0]}>
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2} toneMapped={false} />
      </Sphere>
    </group>
  );
}

// Procedural buildings to create a city feel
function Building({ position, scale }) {
  const color = useMemo(() => {
    const shades = ['#1a1a1a', '#222', '#2a2a2a', '#0f172a'];
    return shades[Math.floor(Math.random() * shades.length)];
  }, []);
  
  return (
    <Box position={position} args={scale}>
      <meshStandardMaterial color={color} roughness={0.8} metalness={0.2} />
      {/* Window glow effect */}
      <pointLight position={[0, scale[1]/2, 0]} intensity={0.2} color="#475569" distance={scale[0] * 2} />
    </Box>
  );
}

function Cityscape({ center }) {
  const buildings = useMemo(() => {
    const list = [];
    const count = 100;
    const range = 10;
    for (let i = 0; i < count; i++) {
        const x = (Math.random() - 0.5) * range * 2;
        const z = (Math.random() - 0.5) * range * 2;
        // Don't place buildings too close to the center road
        if (Math.abs(x) < 0.5 && Math.abs(z) < 2) continue; 
        
        const h = 0.5 + Math.random() * 2;
        const w = 0.2 + Math.random() * 0.4;
        list.push({
            id: i,
            position: [x, h/2 - 0.05, z],
            scale: [w, h, w]
        });
    }
    return list;
  }, []);

  return (
    <group>
      {buildings.map(b => <Building key={b.id} {...b} />)}
    </group>
  );
}

export default function VehicleSimulation3D({ viewState, cameraMode }) {
  const store = useTrafficStore();
  const { camera } = useThree();
  const ambulancePos = useRef(new THREE.Vector3(0, 0, 0));
  const ambulanceRot = useRef(new THREE.Euler(0, 0, 0));

  // Helper to map [lng, lat] to normalized Three.js space relative to map center
  const center = { lng: 77.205, lat: 28.614 };
  const project = (lng, lat) => {
    const x = (lng - center.lng) * 1000;
    const z = (center.lat - lat) * 1000;
    return [x, 0.05, z];
  };

  useFrame((state) => {
    // Sync ambulance position if route is active
    if (store.routeCoordinates && store.routeCoordinates.length > 0) {
        const t = (state.clock.elapsedTime * 0.15) % 1;
        const idxRaw = t * (store.routeCoordinates.length - 1);
        const index = Math.floor(idxRaw);
        const p1 = store.routeCoordinates[index];
        const p2 = store.routeCoordinates[index + 1] || p1;
        const alpha = idxRaw % 1;
        
        const lng = p1[0] + (p2[0] - p1[0]) * alpha;
        const lat = p1[1] + (p2[1] - p1[1]) * alpha;
        const [x, y, z] = project(lng, lat);
        
        // Calculate rotation based on direction to next point
        const angle = Math.atan2(p2[0] - p1[0], p2[1] - p1[1]) + Math.PI;
        ambulancePos.current.set(x, y, z);
        ambulanceRot.current.set(0, angle, 0);
    }
  });

  // Camera logic with smooth transitions
  useFrame((state) => {
    if (cameraMode === 'overview') {
      if (!viewState) return;
      const { zoom, pitch, bearing } = viewState;
      const targetDist = Math.pow(2, 20 - zoom) / 50; 
      const phi = (90 - pitch) * (Math.PI / 180);
      const theta = (bearing + 180) * (Math.PI / 180);

      const targetX = targetDist * Math.sin(phi) * Math.sin(theta);
      const targetY = targetDist * Math.cos(phi);
      const targetZ = targetDist * Math.sin(phi) * Math.cos(theta);

      camera.position.lerp(new THREE.Vector3(targetX, targetY, targetZ), 0.1);
      camera.lookAt(0, 0, 0);
    } 
    else if (cameraMode === 'driver') {
      // Geoguessr-style immersive first person
      const driverOffset = new THREE.Vector3(0, 0.04, 0.02).applyEuler(ambulanceRot.current);
      const lookAtTarget = ambulancePos.current.clone().add(new THREE.Vector3(0, 0, 1).applyEuler(ambulanceRot.current));
      
      camera.position.lerp(ambulancePos.current.clone().add(driverOffset), 0.2);
      camera.lookAt(lookAtTarget);
      // Slight camera shake for realism
      camera.position.y += Math.sin(state.clock.elapsedTime * 20) * 0.001;
    } 
    else if (cameraMode === 'follow') {
      const followOffset = new THREE.Vector3(0, 0.3, -0.6).applyEuler(ambulanceRot.current);
      camera.position.lerp(ambulancePos.current.clone().add(followOffset), 0.1);
      camera.lookAt(ambulancePos.current);
    }
  });

  const vehicles = useMemo(() => {
    const list = [];
    if (!store.edge_traffic || !store.allJunctions.length) return list;

    Object.entries(store.edge_traffic).forEach(([edgeKey, lanes]) => {
      const [uId, vId] = edgeKey.split('-');
      const u = store.allJunctions.find(j => j.id === uId);
      const v = store.allJunctions.find(j => j.id === vId);
      if (!u || !v) return;

      const [ux, uy, uz] = project(u.lng, u.lat);
      const [vx, vy, vz] = project(v.lng, v.lat);

      lanes.forEach((count, laneIdx) => {
        for(let i=0; i<count; i++) {
          const offset = (i / 10) + Math.random() * 0.05;
          const laneOffset = (laneIdx - 1) * 0.02;
          const shift = (store.emergencyDetected && laneIdx === 2) ? 0.05 : 0;

          list.push({
            id: `${edgeKey}-${laneIdx}-${i}`,
            type: i % 4 === 0 ? 'car' : (i % 4 === 1 ? 'bus' : 'truck'),
            position: [ux + (vx - ux) * offset + laneOffset + shift, uy, uz + (vz - uz) * offset],
            rotation: [0, Math.atan2(vx - ux, vz - uz), 0]
          });
        }
      });
    });
    return list;
  }, [store.tick, store.allJunctions, store.emergencyDetected]);

  return (
    <group>
      <Sky sunPosition={[100, 20, 100]} turbidity={0.1} rayleigh={2} />
      <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
      
      {/* Ground Plane */}
      <Plane rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} args={[100, 100]}>
        <meshStandardMaterial color="#050812" />
      </Plane>
      <gridHelper args={[100, 200, "#1e293b", "#0f172a"]} position={[0, 0, 0]} />

      <Cityscape center={center} />

      {vehicles.map((v) => (
        <Vehicle key={v.id} {...v} />
      ))}
      
      {/* Ambulance */}
      {store.routeCoordinates.length > 0 && (
         <Vehicle 
           type="ambulance" 
           position={[ambulancePos.current.x, ambulancePos.current.y, ambulancePos.current.z]} 
           rotation={[ambulanceRot.current.x, ambulanceRot.current.y, ambulanceRot.current.z]} 
         />
      )}

      {/* Traffic Lights */}
      {store.allJunctions.map((j, i) => {
        const [x, y, z] = project(j.lng, j.lat);
        const signal = store.signals.find(s => s.lane === (i % 3) + 1)?.signal || 'RED';
        return <TrafficLight key={j.id} signal={signal} position={[x, y + 0.1, z]} />;
      })}
    </group>
  );
}


