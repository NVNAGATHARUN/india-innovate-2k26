import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Box, Sphere, Sky, Stars, Plane, PerspectiveCamera, OrbitControls, Gltf, Text, Float } from '@react-three/drei';
import * as THREE from 'three';
import useTrafficStore from '../store/trafficStore';

const ROAD_WIDTH = 2;
const LANE_WIDTH = 0.6;
const INTERSECTION_SIZE = 4;

const SCENES = {
  HUB: { name: 'Primary Hub', type: 'intersection' },
  EXPRESS: { name: 'Expressway', type: 'highway' },
  ROUND: { name: 'Nexus Roundabout', type: 'roundabout' },
  HOSPITAL: { name: 'Hospital Approach', type: 'narrow' },
  BYPASS: { name: 'Suburban Bypass', type: 'bridge' }
};

function Road({ type = 'intersection' }) {
  if (type === 'highway') {
    return (
      <group>
        <Plane args={[40, 6]} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
          <meshStandardMaterial color="#0a0a0a" />
        </Plane>
        {/* Guardrails */}
        <Box args={[40, 0.2, 0.1]} position={[0, 0.1, 3.05]}><meshStandardMaterial color="#444" /></Box>
        <Box args={[40, 0.2, 0.1]} position={[0, 0.1, -3.05]}><meshStandardMaterial color="#444" /></Box>
      </group>
    );
  }
  
  if (type === 'roundabout') {
    return (
      <group>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
          <ringGeometry args={[2, 6, 32]} />
          <meshStandardMaterial color="#111" />
        </mesh>
        <Sphere args={[1.8, 32, 32]} position={[0, -1, 0]}>
          <meshStandardMaterial color="#00ff88" emissive="#00ff88" emissiveIntensity={0.5} />
        </Sphere>
      </group>
    );
  }

  return (
    <group>
      {/* Horizontal Road */}
      <Plane args={[20, ROAD_WIDTH * 2]} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <meshStandardMaterial color="#111" />
      </Plane>
      {/* Vertical Road */}
      <Plane args={[ROAD_WIDTH * 2, 20]} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <meshStandardMaterial color="#111" />
      </Plane>
      {/* Lane Markings */}
      {[ -LANE_WIDTH, 0, LANE_WIDTH ].map((off, i) => (
         <group key={i}>
            <Plane args={[20, 0.05]} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, off]}>
                <meshStandardMaterial color="#333" />
            </Plane>
            <Plane args={[0.05, 20]} rotation={[-Math.PI / 2, 0, 0]} position={[off, 0.02, 0]}>
                <meshStandardMaterial color="#333" />
            </Plane>
         </group>
      ))}
    </group>
  );
}

function TrafficSignal({ position, signal, rotation = [0, 0, 0] }) {
  const color = signal === 'GREEN' ? '#00ff88' : (signal === 'YELLOW' ? '#ffcc00' : '#ff3300');
  return (
    <group position={position} rotation={rotation}>
      <Box args={[0.2, 0.8, 0.2]} position={[0, 0.4, 0]}>
        <meshStandardMaterial color="#050505" />
      </Box>
      <Sphere args={[0.1]} position={[0, 0.6, 0.11]}>
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2} toneMapped={false} />
      </Sphere>
    </group>
  );
}

function Vehicle({ type, position, rotation, color = '#3b82f6' }) {
  const isAmbulance = type === 'ambulance';
  const finalColor = isAmbulance ? '#ffffff' : color;
  
  return (
    <group position={position} rotation={rotation}>
      {/* Chassis */}
      <Box args={isAmbulance ? [0.4, 0.4, 0.8] : [0.3, 0.2, 0.6]}>
        <meshStandardMaterial color={finalColor} emissive={finalColor} emissiveIntensity={isAmbulance ? 1 : 0.2} toneMapped={false} />
      </Box>
      {/* Windows */}
      <Box args={[0.28, 0.15, 0.2]} position={[0, 0.12, 0.1]}>
        <meshStandardMaterial color="#000" metalness={0.9} roughness={0.1} />
      </Box>
      {/* Headlights */}
      <group position={[0, 0, 0.35]}>
        <Sphere args={[0.04]} position={[0.1, 0, 0]}>
          <meshStandardMaterial color="white" emissive="white" emissiveIntensity={5} />
        </Sphere>
        <Sphere args={[0.04]} position={[-0.1, 0, 0]}>
          <meshStandardMaterial color="white" emissive="white" emissiveIntensity={5} />
        </Sphere>
        <spotLight position={[0, 0, 0]} angle={0.5} intensity={1} color="white" />
      </group>
      
      {isAmbulance && (
        <group>
          <Sphere args={[0.08]} position={[0, 0.25, 0.2]}>
            <meshStandardMaterial color="#ff0000" emissive="#ff0000" emissiveIntensity={10} />
          </Sphere>
          <pointLight position={[0, 0.25, 0.2]} intensity={2} color="red" distance={2} />
        </group>
      )}
    </group>
  );
}

function SimulationCore({ cameraMode }) {
  const { signals, emergencyDetected, routePath, tick } = useTrafficStore();
  const ambulancePos = useRef(new THREE.Vector3(0, 0.25, -10));
  
  // Determine current scene based on route index
  const sceneKeys = Object.keys(SCENES);
  const currentScene = SCENES[sceneKeys[Math.floor(tick / 50) % sceneKeys.length]];

  const [vehicles, setVehicles] = useState(() => 
    Array.from({ length: 25 }, (_, i) => ({
      id: i,
      dir: ['N', 'S', 'E', 'W'][i % 4],
      lane: (i % 3) + 1,
      targetLane: (i % 3) + 1,
      progress: Math.random() * 20 - 10,
      speed: 0.05 + Math.random() * 0.03,
      color: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444'][Math.floor(Math.random() * 4)]
    }))
  );

  useFrame((state, delta) => {
    // 1. Move Vehicles
    setVehicles(prev => prev.map(v => {
      let currentLane = v.lane;
      let targetLane = (emergencyDetected && v.lane === 3) ? 2 : v.lane;
      const lane = currentLane + (targetLane - currentLane) * 0.1;
      
      let speed = v.speed;
      if (currentScene.type === 'highway') speed *= 2; // Faster on highway
      
      let progress = v.progress + speed;

      // Intersection logic
      if (currentScene.type === 'intersection' && progress > -2.5 && progress < -1.5) {
        const sig = signals.find(s => s.lane === (v.id % 3) + 1)?.signal || 'GREEN';
        if (sig === 'RED') speed = 0;
      }
      
      if (progress > 15) progress = -15;
      return { ...v, progress, speed, lane: Math.abs(lane - targetLane) < 0.01 ? targetLane : lane };
    }));

    // 2. Move Ambulance
    if (emergencyDetected) {
      const ambSpeed = currentScene.type === 'highway' ? 0.3 : 0.15;
      ambulancePos.current.z += ambSpeed;
      if (ambulancePos.current.z > 15) ambulancePos.current.z = -15;
    }

    // 3. Camera Control (Smooth interpolation)
    const camera = state.camera;
    if (cameraMode === 'overview') {
      camera.position.lerp(new THREE.Vector3(0, currentScene.type === 'highway' ? 12 : 18, currentScene.type === 'highway' ? 10 : 0), 0.1);
      camera.lookAt(0, 0, 0);
    } else if (cameraMode === 'follow') {
      const target = ambulancePos.current.clone().add(new THREE.Vector3(0, 4, -7));
      camera.position.lerp(target, 0.1);
      camera.lookAt(ambulancePos.current);
    } else if (cameraMode === 'driver') {
      const target = ambulancePos.current.clone().add(new THREE.Vector3(0, 0.6, 0.4));
      camera.position.lerp(target, 0.2);
      camera.lookAt(ambulancePos.current.clone().add(new THREE.Vector3(0, 0.6, 5)));
    }
  });

  return (
    <group>
      <Float speed={2} rotationIntensity={0.5} floatIntensity={0.5}>
        <Text position={[0, 8, -5]} fontSize={1} color="cyan" font="monospace" fontWeight="bold">
          {currentScene.name.toUpperCase()}
        </Text>
      </Float>

      <Road type={currentScene.type} />
      
      {currentScene.type === 'intersection' && (
        <>
          <TrafficSignal position={[-2.2, 0, 1.2]} signal={signals[0]?.signal} />
          <TrafficSignal position={[2.2, 0, -1.2]} signal={signals[1]?.signal} rotation={[0, Math.PI, 0]} />
          <TrafficSignal position={[1.2, 0, 2.2]} signal={signals[2]?.signal} rotation={[0, -Math.PI / 2, 0]} />
          <TrafficSignal position={[-1.2, 0, -2.2]} signal={signals[3]?.signal} rotation={[0, Math.PI / 2, 0]} />
        </>
      )}
      
      {vehicles.map(v => {
        let pos = [0, 0.15, 0];
        let rot = [0, 0, 0];
        const offset = (v.lane - 2) * LANE_WIDTH;
        
        if (v.dir === 'N' || currentScene.type === 'highway') { 
          pos = [offset, 0.15, v.progress]; rot = [0, 0, 0]; 
        } else if (v.dir === 'S') { 
          pos = [-offset, 0.15, -v.progress]; rot = [0, Math.PI, 0]; 
        } else if (v.dir === 'E') { 
          pos = [v.progress, 0.15, -offset]; rot = [0, -Math.PI/2, 0]; 
        } else if (v.dir === 'W') { 
          pos = [-v.progress, 0.15, offset]; rot = [0, Math.PI/2, 0]; 
        }

        return <Vehicle key={v.id} type="car" position={pos} rotation={rot} color={v.color} />;
      })}

      {emergencyDetected && (
        <Vehicle 
          type="ambulance" 
          position={[LANE_WIDTH, 0.25, ambulancePos.current.z]} 
          rotation={[0, 0, 0]}
        />
      )}

      <Plane args={[100, 100]} rotation={[-Math.PI/2, 0, 0]} position={[0, -0.05, 0]}>
        <meshStandardMaterial color="#050812" />
      </Plane>
      <gridHelper args={[60, 60, "#1e293b", "#0a1122"]} />
    </group>
  );
}

export default function SimulationLayer({ cameraMode }) {
  const camPos = cameraMode === 'top' ? [0, 10, 0] : (cameraMode === 'follow' ? [0, 4, 6] : [0, 0.4, 0.1]);

  return (
    <div className="w-full h-full bg-black">
      <Canvas shadows>
        <Sky sunPosition={[100, 20, 100]} turbidity={0.1} rayleigh={2} />
        <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
        <ambientLight intensity={0.4} />
        <pointLight position={[10, 10, 10]} intensity={1} castShadow />
        
        <SimulationCore cameraMode={cameraMode} />
        
        <OrbitControls />
      </Canvas>
    </div>
  );
}
