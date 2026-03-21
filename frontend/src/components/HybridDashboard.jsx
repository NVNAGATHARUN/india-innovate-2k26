import React, { useState, useEffect } from 'react';
import MapboxLayer from './MapboxLayer';
import SimulationLayer from './SimulationLayer';
import { motion, AnimatePresence } from 'framer-motion';
import useTrafficStore from '../store/trafficStore';
import { fetchCombined, switchScenario } from '../api/trafficApi';

export default function HybridDashboard() {
  const { 
    startPoint, endPoint, emergencyDetected, setEmergencyDetected, 
    updateFromCombined, setScenario, clearPoints 
  } = useTrafficStore();
  
  const [demoMode, setDemoMode] = useState(false);
  const [demoTime, setDemoTime] = useState(0);
  const [cameraMode, setCameraMode] = useState('overview');

  // Backend Sync
  useEffect(() => {
    const interval = setInterval(() => {
      fetchCombined()
        .then(data => updateFromCombined(data))
        .catch(err => console.error("Sync error:", err));
    }, 1000);
    return () => clearInterval(interval);
  }, [updateFromCombined]);

  // Demo Mode Logic
  useEffect(() => {
    if (!demoMode) {
      setDemoTime(0);
      return;
    }

    const timer = setInterval(() => {
      setDemoTime(prev => {
        const next = prev + 1;
        
        // 0-10s Normal
        if (next === 1) setScenario('normal');
        
        // 10-20s Heavy
        if (next === 10) setScenario('heavy');
        
        // 20s+ Emergency
        if (next === 20) {
          setEmergencyDetected(true);
          setScenario('emergency');
        }

        return next;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [demoMode]);

  const toggleDemo = () => {
    if (demoMode) {
      setDemoMode(false);
      setEmergencyDetected(false);
      clearPoints();
    } else {
      setDemoMode(true);
    }
  };

  return (
    <div className="h-full w-full bg-slate-950 relative overflow-hidden">
      {/* Full Screen 3D Map + Three.js Layer */}
      <div className="absolute inset-0 z-0">
        <MapboxLayer cameraMode={cameraMode} />
      </div>

      {/* Modern UI Overlays */}
      <div className="absolute top-6 left-6 z-20 flex flex-col gap-4 max-w-sm pointer-events-none">
        <motion.div 
          initial={{ x: -50, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          className="bg-black/60 backdrop-blur-xl p-6 rounded-[2rem] border border-white/10 shadow-2xl pointer-events-auto"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="w-3 h-3 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_10px_cyan]" />
            <h2 className="text-sm font-black text-white tracking-widest uppercase">Traffic Control Nexus</h2>
          </div>
          
          <div className="flex flex-col gap-3">
             <div className="flex justify-between items-center bg-white/5 p-3 rounded-2xl border border-white/5">
                <span className="text-[10px] text-zinc-500 font-bold uppercase">Grid Status</span>
                <span className={`text-[10px] font-black uppercase ${emergencyDetected ? 'text-cyan-400' : 'text-emerald-400'}`}>
                  {emergencyDetected ? 'EMERGENCY MODE' : 'OPTIMIZED'}
                </span>
             </div>
             
             <button 
               onClick={() => setEmergencyDetected(!emergencyDetected)}
               className={`w-full py-4 rounded-2xl text-xs font-black uppercase tracking-widest transition-all ${emergencyDetected ? 'bg-red-500 text-white shadow-[0_0_20px_rgba(239,68,68,0.4)]' : 'bg-cyan-500 text-black hover:scale-105 active:scale-95 shadow-[0_0_20px_rgba(6,182,212,0.3)]'}`}
             >
               {emergencyDetected ? '🚑 DISABLE EMERGENCY' : '🚑 Add Ambulance'}
             </button>
             
             <button 
               onClick={toggleDemo}
               className="w-full py-3 rounded-2xl bg-white/5 hover:bg-white/10 text-white text-[10px] font-black uppercase tracking-widest border border-white/10 transition-all"
             >
               {demoMode ? 'Stop System Demo' : 'Run Full System Demo'}
             </button>
          </div>
        </motion.div>

        {demoMode && (
          <motion.div 
            initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
            className="bg-black/80 backdrop-blur-md px-6 py-3 rounded-2xl border border-yellow-500/30 text-yellow-500 text-[10px] font-black uppercase tracking-[0.2em] pointer-events-auto"
          >
            PHASE: {demoTime < 10 ? 'NORMAL' : demoTime < 20 ? 'HEAVY' : 'EMERGENCY'} ({demoTime}s)
          </motion.div>
        )}
      </div>

      {/* Right Side: Camera Controls */}
      <div className="absolute top-6 right-6 z-20 flex flex-col gap-3 pointer-events-auto">
         {['overview', 'follow', 'driver'].map(mode => (
           <button 
             key={mode}
             onClick={() => setCameraMode(mode)}
             className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border ${cameraMode === mode ? 'bg-cyan-500 text-black border-cyan-400 shadow-[0_0_15px_cyan]' : 'bg-black/60 text-zinc-400 border-white/10 hover:bg-white/5'}`}
           >
             {mode}
           </button>
         ))}
      </div>

      {/* Bottom Area: Indicators */}
      <div className="absolute bottom-10 left-1/2 -translate-x-1/2 z-20 w-full max-w-2xl px-6 pointer-events-none">
         <div className="bg-black/40 backdrop-blur-3xl p-6 rounded-[3rem] border border-white/5 flex justify-around items-center">
            {[1, 2, 3].map(lane => (
              <div key={lane} className="flex flex-col items-center gap-2">
                 <div className="text-[9px] text-zinc-600 font-bold uppercase">Lane {lane}</div>
                 <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border-2 transition-all ${lane === 3 && emergencyDetected ? 'border-cyan-400 bg-cyan-400/10 shadow-[0_0_15px_cyan]' : 'border-white/10 bg-white/5'}`}>
                   <div className={`w-3 h-3 rounded-full ${lane === 1 ? 'bg-green-500' : 'bg-green-500/40'}`} />
                 </div>
              </div>
            ))}
         </div>
      </div>
    </div>
  );
}
