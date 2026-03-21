/**
 * ThreeJunction.jsx — Bug-free 3D Traffic Simulation (Steps 1–4)
 *
 * Core architecture:
 *  - Each vehicle stores world-position in posRef[x,y,z]
 *  - groupRef.position set each frame from posRef (no local-coord confusion)
 *  - Stop line math verified for all 4 directions
 *  - vRef.sig mutated by Scene.useFrame before Vehicle.useFrame reads it
 *  - Active count decremented via guard Set to prevent double-counting
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';

// ── Config ────────────────────────────────────────────────────────────────────
const ROAD_W  = 12;
const LANE_W  = ROAD_W / 3;      // 4 units
const HALF_RD = ROAD_W / 2;      // 6
const STOP_D  = HALF_RD + 1.8;   // 7.8 — world coord of stop line from center
const SPAWN   = 52;              // spawn/exit distance from center
const EXIT    = 56;
const CAP     = 14;              // capacity per road for density

// Lane offsets perpendicular to travel direction: -4, 0, +4
const LANE_OFFS = [-LANE_W, 0, LANE_W];

// Direction table — all axis/sign/spawn/stop in world coords
const DIR = {
  N: { mAxis:'z', sign:-1, lAxis:'x', spawn: SPAWN, stop: STOP_D,  rotY: 0             },
  S: { mAxis:'z', sign:+1, lAxis:'x', spawn:-SPAWN, stop:-STOP_D,  rotY: Math.PI       },
  E: { mAxis:'x', sign:+1, lAxis:'z', spawn:-SPAWN, stop:-STOP_D,  rotY:-Math.PI/2     },
  W: { mAxis:'x', sign:-1, lAxis:'z', spawn: SPAWN, stop: STOP_D,  rotY: Math.PI/2     },
};
const DIRS = ['N','S','E','W'];

const PALETTE = [
  '#3b82f6','#6366f1','#8b5cf6','#a855f7','#ec4899',
  '#f97316','#eab308','#22c55e','#06b6d4','#14b8a6',
];

let _uid = 1;
const nextId = () => _uid++;

// ── Pulsing siren point light ─────────────────────────────────────────────────
function SirenLight() {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (ref.current) ref.current.intensity = 2 + 2 * Math.sin(clock.elapsedTime * 10);
  });
  return <pointLight ref={ref} position={[0, 3, 0]} color="#ff2222" distance={18} decay={2} />;
}

// ── Traffic light post ────────────────────────────────────────────────────────
// Uses React state-flow signals prop so it re-renders on signal change
function SignalPost({ x, z, sig }) {
  const green = sig === 'GREEN' || sig === 'EMERGENCY_GREEN';
  const emerg = sig === 'EMERGENCY_GREEN';
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 1.8, 0]}>
        <cylinderGeometry args={[0.1, 0.13, 3.6, 8]} />
        <meshStandardMaterial color="#111" />
      </mesh>
      <mesh position={[0, 3.9, 0]}>
        <boxGeometry args={[0.7, 1.9, 0.55]} />
        <meshStandardMaterial color="#0a0a0a" />
      </mesh>
      {/* Red bulb */}
      <mesh position={[0, 4.55, 0.29]}>
        <circleGeometry args={[0.26, 20]} />
        <meshStandardMaterial
          color={!green ? '#ef4444' : '#2a0000'}
          emissive={!green ? '#ef4444' : '#000'}
          emissiveIntensity={!green ? 2.5 : 0}
        />
      </mesh>
      {!green && <pointLight position={[0, 4.55, 1.2]} color="#ef4444" intensity={1.5} distance={5} decay={2}/>}
      {/* Green bulb */}
      <mesh position={[0, 3.6, 0.29]}>
        <circleGeometry args={[0.26, 20]} />
        <meshStandardMaterial
          color={green ? (emerg ? '#00ffaa' : '#22c55e') : '#002200'}
          emissive={green ? (emerg ? '#00ffaa' : '#22c55e') : '#000'}
          emissiveIntensity={green ? 2.5 : 0}
        />
      </mesh>
      {green && <pointLight position={[0, 3.6, 1.2]} color={emerg ? '#00ffaa' : '#22c55e'} intensity={1.5} distance={5} decay={2}/>}
    </group>
  );
}

// ── Vehicle mesh ──────────────────────────────────────────────────────────────
function Vehicle({ vRef, onExit }) {
  const grpRef  = useRef();
  const exited  = useRef(false);
  const d = DIR[vRef.dir];

  // World-space start position stored in posRef
  const posRef = useRef([
    d.mAxis === 'x' ? d.spawn  : vRef.laneOff,
    0.4,
    d.mAxis === 'z' ? d.spawn  : vRef.laneOff,
  ]);

  useFrame(() => {
    if (!grpRef.current || exited.current) return;

    const sig = vRef.sig; // set by Scene before this runs
    const [x, y, z] = posRef.current;
    const coord = d.mAxis === 'x' ? x : z;

    // dist > 0 → before stop line, dist ≤ 0 → past stop or inside junction
    // For negative-sign dirs (N, W): dist = coord − stop
    // For positive-sign dirs (S, E): dist = stop − coord
    const dist = d.sign < 0 ? coord - d.stop : d.stop - coord;

    const shouldStop =
      dist >= 0 && dist < 4.5 &&
      sig !== 'GREEN' && sig !== 'EMERGENCY_GREEN' &&
      !vRef.isAmb;

    if (!shouldStop) {
      if (d.mAxis === 'x') posRef.current[0] += d.sign * vRef.spd;
      else                  posRef.current[2] += d.sign * vRef.spd;
    }

    grpRef.current.position.set(...posRef.current);

    // Exit check
    const cur = d.mAxis === 'x' ? posRef.current[0] : posRef.current[2];
    const out  = d.sign > 0 ? cur > EXIT : cur < -EXIT;
    if (out && !exited.current) {
      exited.current = true;
      onExit(vRef.id);
    }
  });

  return (
    <group ref={grpRef} position={[...posRef.current]} rotation={[0, d.rotY, 0]}>
      {vRef.isAmb ? (
        <>
          {/* Ambulance body */}
          <mesh><boxGeometry args={[2.2, 1.2, 3.8]}/><meshStandardMaterial color="#ffffff" roughness={0.2}/></mesh>
          {/* Cross H */}
          <mesh position={[0, 0.62, 0]}><boxGeometry args={[0.45,0.07,1.6]}/><meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.5}/></mesh>
          {/* Cross V */}
          <mesh position={[0, 0.62, 0]}><boxGeometry args={[1.6,0.07,0.45]}/><meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.5}/></mesh>
          {/* Blue siren */}
          <mesh position={[-0.65, 0.72, -1.7]}><boxGeometry args={[0.35,0.22,0.35]}/><meshStandardMaterial color="#3b82f6" emissive="#3b82f6" emissiveIntensity={4}/></mesh>
          {/* Red siren */}
          <mesh position={[ 0.65, 0.72, -1.7]}><boxGeometry args={[0.35,0.22,0.35]}/><meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={4}/></mesh>
          <SirenLight />
        </>
      ) : (
        <>
          {/* Car body */}
          <mesh><boxGeometry args={[1.6, 0.72, 2.9]}/><meshStandardMaterial color={vRef.color} roughness={0.4} metalness={0.35}/></mesh>
          {/* Cabin */}
          <mesh position={[0, 0.5, 0.2]}><boxGeometry args={[1.3, 0.5, 1.5]}/><meshStandardMaterial color={vRef.color} roughness={0.5} transparent opacity={0.8}/></mesh>
          {/* Headlights */}
          <mesh position={[-0.55, -0.05, -1.46]}><boxGeometry args={[0.35,0.22,0.06]}/><meshStandardMaterial color="#fffce6" emissive="#fffce6" emissiveIntensity={2}/></mesh>
          <mesh position={[ 0.55, -0.05, -1.46]}><boxGeometry args={[0.35,0.22,0.06]}/><meshStandardMaterial color="#fffce6" emissive="#fffce6" emissiveIntensity={2}/></mesh>
          {/* Taillights */}
          <mesh position={[-0.55, -0.05, 1.46]}><boxGeometry args={[0.35,0.22,0.06]}/><meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.5}/></mesh>
          <mesh position={[ 0.55, -0.05, 1.46]}><boxGeometry args={[0.35,0.22,0.06]}/><meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.5}/></mesh>
        </>
      )}
    </group>
  );
}

// ── Scene (inner Three.js world) ──────────────────────────────────────────────
function Scene({ mode, onStats }) {
  const listRef    = useRef([]);           // mutable vehicle list
  const removing   = useRef(new Set());    // guard double-remove
  const [, bump]   = useState(0);          // force re-render when list changes
  const active     = useRef({ N:0, S:0, E:0, W:0 });
  const totals     = useRef({ N:0, S:0, E:0, W:0 });
  const sig        = useRef({ N:'GREEN', S:'GREEN', E:'RED', W:'RED' });
  const sigT       = useRef(0);
  const spawnT     = useRef(0);
  const ambAlive   = useRef(false);
  const modeRef    = useRef(mode);
  const [signals, setSignals] = useState({ ...sig.current });

  useEffect(() => { modeRef.current = mode; }, [mode]);

  const removeVehicle = useCallback((id) => {
    if (removing.current.has(id)) return;
    removing.current.add(id);
    const v = listRef.current.find(v => v.id === id);
    if (v) {
      active.current[v.dir] = Math.max(0, active.current[v.dir] - 1);
      if (v.isAmb) ambAlive.current = false;
    }
    listRef.current = listRef.current.filter(v => v.id !== id);
    removing.current.delete(id);
    bump(n => n + 1);
  }, []);

  useFrame((_, delta) => {
    const m = modeRef.current;
    sigT.current   += delta;
    spawnT.current += delta;

    // ── Step 2: density-adaptive signal timing ─────────────────────────────
    const denNS = Math.min(1, (active.current.N + active.current.S) / (2 * CAP));
    const denEW = Math.min(1, (active.current.E + active.current.W) / (2 * CAP));
    const nsIsGreen = sig.current.N === 'GREEN';
    const curDen    = nsIsGreen ? denNS : denEW;
    const greenDur  = 4 + curDen * 10;  // 4–14 s

    if (m !== 'emergency') {
      if (sigT.current >= greenDur) {
        sigT.current = 0;
        sig.current = nsIsGreen
          ? { N:'RED', S:'RED', E:'GREEN', W:'GREEN' }
          : { N:'GREEN', S:'GREEN', E:'RED', W:'RED' };
        setSignals({ ...sig.current });
      }
    } else {
      // ── Step 3: emergency forces E/W green ────────────────────────────
      const prev = sig.current;
      sig.current = { N:'RED', S:'RED', E:'EMERGENCY_GREEN', W:'EMERGENCY_GREEN' };
      if (prev.N !== 'RED') setSignals({ ...sig.current });

      if (!ambAlive.current) {
        ambAlive.current = true;
        const amb = {
          id: nextId(), dir:'W', laneOff: LANE_OFFS[2],
          color:'#fff', spd:0.20, isAmb:true, sig:'EMERGENCY_GREEN',
        };
        listRef.current.push(amb);
        active.current.W++;
        totals.current.W++;
        bump(n => n + 1);
      }
    }

    // Copy current signal to each vehicle ref (read before Vehicle.useFrame)
    listRef.current.forEach(v => { v.sig = sig.current[v.dir]; });

    // ── Step 1/4: spawn ────────────────────────────────────────────────────
    const rate = m === 'heavy' ? 0.65 : m === 'emergency' ? 0.4 : 0.28;
    if (spawnT.current >= 1 / rate && listRef.current.length < 75) {
      spawnT.current = 0;
      const dir     = DIRS[Math.floor(Math.random() * 4)];
      const laneIdx = Math.floor(Math.random() * 3);
      // Block W lane 2 (LANE_OFFS[2]=+4) in emergency for normal vehicles
      if (m === 'emergency' && dir === 'W' && laneIdx === 2) return;
      const v = {
        id: nextId(), dir, laneOff: LANE_OFFS[laneIdx],
        color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        spd: 0.06 + Math.random() * 0.07,
        isAmb: false, sig: sig.current[dir],
      };
      listRef.current.push(v);
      active.current[dir]++;
      totals.current[dir]++;
      bump(n => n + 1);
    }

    // Publish stats
    onStats({
      signals: { ...sig.current },
      counts:  { ...totals.current },
      density: DIRS.reduce((o, d) => {
        o[d] = Math.min(1, active.current[d] / CAP); return o;
      }, {}),
    });
  });

  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[30, 40, 20]} intensity={1.3} castShadow
        shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
      <hemisphereLight args={['#153050', '#070a0f', 0.3]} />

      {/* Ground */}
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,-0.12,0]} receiveShadow>
        <planeGeometry args={[300,300]}/>
        <meshStandardMaterial color="#0c1208"/>
      </mesh>

      {/* N-S road */}
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,-0.04,0]} receiveShadow>
        <planeGeometry args={[ROAD_W,120]}/>
        <meshStandardMaterial color="#18181c" roughness={0.92}/>
      </mesh>
      {/* E-W road */}
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,-0.03,0]} receiveShadow>
        <planeGeometry args={[120,ROAD_W]}/>
        <meshStandardMaterial color="#18181c" roughness={0.92}/>
      </mesh>
      {/* Junction box */}
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,-0.02,0]}>
        <planeGeometry args={[ROAD_W+0.4, ROAD_W+0.4]}/>
        <meshStandardMaterial color="#202024"/>
      </mesh>

      {/* Lane dividers – N/S road */}
      {[-LANE_W, LANE_W].map((off,i) => (
        <mesh key={`nsl${i}`} rotation={[-Math.PI/2,0,0]} position={[off,0,0]}>
          <planeGeometry args={[0.18,120]}/><meshStandardMaterial color="#fff" transparent opacity={0.09}/>
        </mesh>
      ))}
      {/* Lane dividers – E/W road */}
      {[-LANE_W, LANE_W].map((off,i) => (
        <mesh key={`ewl${i}`} rotation={[-Math.PI/2,0,0]} position={[0,0,off]}>
          <planeGeometry args={[120,0.18]}/><meshStandardMaterial color="#fff" transparent opacity={0.09}/>
        </mesh>
      ))}

      {/* Centre yellow lines */}
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.002,0]}>
        <planeGeometry args={[0.14,120]}/><meshStandardMaterial color="#facc15" transparent opacity={0.2}/>
      </mesh>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.003,0]}>
        <planeGeometry args={[120,0.14]}/><meshStandardMaterial color="#facc15" transparent opacity={0.2}/>
      </mesh>

      {/* Stop lines */}
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.01, STOP_D]}>
        <planeGeometry args={[ROAD_W,0.3]}/><meshStandardMaterial color="#fff" transparent opacity={0.6}/>
      </mesh>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.01,-STOP_D]}>
        <planeGeometry args={[ROAD_W,0.3]}/><meshStandardMaterial color="#fff" transparent opacity={0.6}/>
      </mesh>
      <mesh rotation={[-Math.PI/2,0,0]} position={[ STOP_D,0.01,0]}>
        <planeGeometry args={[0.3,ROAD_W]}/><meshStandardMaterial color="#fff" transparent opacity={0.6}/>
      </mesh>
      <mesh rotation={[-Math.PI/2,0,0]} position={[-STOP_D,0.01,0]}>
        <planeGeometry args={[0.3,ROAD_W]}/><meshStandardMaterial color="#fff" transparent opacity={0.6}/>
      </mesh>

      {/* Traffic lights — keyed to signals state so they re-render on change */}
      <SignalPost x={-HALF_RD-2} z={ STOP_D+1.5} sig={signals.N}/>
      <SignalPost x={ HALF_RD+2} z={-STOP_D-1.5} sig={signals.S}/>
      <SignalPost x={ STOP_D+1.5} z={ HALF_RD+2} sig={signals.E}/>
      <SignalPost x={-STOP_D-1.5} z={-HALF_RD-2} sig={signals.W}/>

      {/* Grid */}
      <gridHelper args={[120,60,'#111820','#111820']} position={[0,-0.08,0]}/>

      {/* Vehicles */}
      {listRef.current.map(v => (
        <Vehicle key={v.id} vRef={v} onExit={removeVehicle}/>
      ))}
    </>
  );
}

// ── Demo mode hook ────────────────────────────────────────────────────────────
const PHASES = [
  { mode:'normal',    dur:10000, label:'🚗 Normal Traffic'     },
  { mode:'heavy',     dur:10000, label:'🚕 Heavy Traffic'      },
  { mode:'emergency', dur:15000, label:'🚑 Emergency Protocol' },
];

function useDemoMode(onPhase) {
  const timerRef = useRef(null);
  const idxRef   = useRef(0);

  const runNext = useCallback(() => {
    const p = PHASES[idxRef.current % PHASES.length];
    onPhase(p.mode, p.label);
    idxRef.current++;
    timerRef.current = setTimeout(runNext, p.dur);
  }, [onPhase]);

  const start = useCallback(() => {
    idxRef.current = 0;
    runNext();
  }, [runNext]);

  const stop = useCallback(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
  }, []);

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);
  return { start, stop };
}

// ── Main component ────────────────────────────────────────────────────────────
export default function ThreeJunction() {
  const [mode,     setMode]    = useState('normal');
  const [sceneKey, setScene]   = useState(0);
  const [demo,     setDemo]    = useState(false);
  const [label,    setLabel]   = useState(null);
  const [stats,    setStats]   = useState({
    signals: { N:'GREEN', S:'GREEN', E:'RED', W:'RED' },
    counts:  { N:0, S:0, E:0, W:0 },
    density: { N:0, S:0, E:0, W:0 },
  });

  const resetScene = useCallback((m) => {
    setMode(m);
    setScene(k => k + 1);
  }, []);

  const { start: dStart, stop: dStop } = useDemoMode(
    useCallback((m, lbl) => { resetScene(m); setLabel(lbl); }, [resetScene])
  );

  const handleDemo = () => {
    if (demo) { dStop(); setDemo(false); setLabel(null); resetScene('normal'); }
    else      { setDemo(true); dStart(); }
  };

  const handleMode = (m) => {
    if (demo) { dStop(); setDemo(false); setLabel(null); }
    resetScene(m);
  };

  const { signals, counts, density } = stats;
  const total = Object.values(counts).reduce((a,b) => a+b, 0);
  const sigCol = s => s === 'EMERGENCY_GREEN' ? '#00ffaa' : s === 'GREEN' ? '#22c55e' : '#ef4444';
  const denCol = d => d > 0.7 ? '#ef4444' : d > 0.4 ? '#eab308' : '#22c55e';
  const sigLbl = s => s === 'EMERGENCY_GREEN' ? '★ GREEN' : s;

  return (
    <div className="w-full h-full bg-[#070a0f] relative overflow-hidden" style={{minHeight:480}}>
      <Canvas key={sceneKey} shadows dpr={[1,1.5]}
        gl={{ antialias:true, powerPreference:'high-performance' }}>
        <PerspectiveCamera makeDefault position={[26,22,30]} fov={46} near={0.3} far={240}/>
        <OrbitControls enablePan={false} minPolarAngle={0.12} maxPolarAngle={Math.PI/2.1}
          minDistance={18} maxDistance={100} enableDamping dampingFactor={0.08}/>
        <fog attach="fog" args={['#070a0f',65,170]}/>
        <Scene mode={mode} onStats={setStats}/>
      </Canvas>

      {/* ── HUD left ── */}
      <div className="absolute top-3 left-3 z-20 flex flex-col gap-2 pointer-events-none select-none"
        style={{width:192}}>
        <div className="bg-black/85 backdrop-blur-md rounded-2xl border border-white/10 px-4 py-3">
          <div className="text-[10px] font-black uppercase tracking-widest text-cyan-400">Q-Traffic 3D Nexus</div>
          <div className="text-[8px] text-zinc-600 mt-0.5">All 4 Steps Active</div>
        </div>

        {DIRS.map(d => (
          <div key={d} className="bg-black/80 backdrop-blur-md rounded-xl border border-white/8 px-3 py-2">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[9px] font-black text-zinc-300">{d} Road</span>
              <span className="text-[8px] font-black px-1.5 py-0.5 rounded"
                style={{background: sigCol(signals[d])+'22', color: sigCol(signals[d])}}>
                {sigLbl(signals[d])}
              </span>
            </div>
            <div className="text-2xl font-black text-white tabular-nums leading-none mb-1">{counts[d]}</div>
            <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
              <div className="h-full rounded-full transition-all duration-500"
                style={{width:`${density[d]*100}%`, background:denCol(density[d]),
                  boxShadow:`0 0 5px ${denCol(density[d])}88`}}/>
            </div>
            <div className="text-[8px] text-zinc-600 mt-0.5">{Math.round(density[d]*100)}% density</div>
          </div>
        ))}

        <div className="bg-black/85 backdrop-blur-md rounded-xl border border-cyan-500/20 px-3 py-2.5">
          <div className="text-[9px] text-zinc-500 font-bold uppercase">Total Flow</div>
          <div className="text-3xl font-black text-cyan-400 tabular-nums">{total}</div>
        </div>
      </div>

      {/* Demo phase banner */}
      {label && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <div className="bg-black/90 backdrop-blur-md rounded-full border border-white/15 px-6 py-2 shadow-2xl">
            <span className="text-xs font-black text-white uppercase tracking-widest">{label}</span>
            <span className="ml-3 text-[9px] text-zinc-500">Auto Demo</span>
          </div>
        </div>
      )}

      {/* Controls */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2">
        <div className="flex gap-2">
          {[
            {id:'normal',    e:'🚗', l:'Normal',    a:'bg-blue-600 shadow-blue-600/30'   },
            {id:'heavy',     e:'🚕', l:'Heavy',     a:'bg-orange-500 shadow-orange-500/30'},
            {id:'emergency', e:'🚑', l:'Emergency', a:'bg-red-600 shadow-red-600/30'     },
          ].map(m => (
            <button key={m.id} onClick={() => handleMode(m.id)}
              className={`px-5 py-2.5 rounded-full text-[11px] font-black transition-all shadow-lg
                ${mode===m.id && !demo ? m.a+' text-white scale-105' : 'bg-white/8 text-zinc-400 hover:bg-white/15'}`}>
              {m.e} {m.l}
            </button>
          ))}
        </div>
        <button onClick={handleDemo}
          className={`px-8 py-2 rounded-full text-[11px] font-black transition-all border
            ${demo ? 'bg-purple-600 text-white border-purple-400 shadow-purple-500/30 scale-105'
                   : 'bg-white/5 text-zinc-400 border-white/10 hover:bg-white/12'}`}>
          {demo ? '⏹ Stop Demo' : '▶ Auto Demo (Steps 1→4)'}
        </button>
      </div>

      <div className="absolute top-3 right-3 z-20 bg-black/60 px-3 py-1.5 rounded-full border border-white/10 text-[9px] font-bold text-zinc-500 uppercase tracking-widest select-none">
        WebGL • R3F • Steps 1–4
      </div>
    </div>
  );
}
