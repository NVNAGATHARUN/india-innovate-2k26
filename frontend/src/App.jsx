import React, { useState } from 'react'
import Dashboard from './components/Dashboard'
import AdvancedSimulation from './components/AdvancedSimulation'
import ThreeJunction from './components/ThreeJunction'
import AITrafficGrid from './components/AITrafficGrid'
import DelhiTrafficGrid from './components/DelhiTrafficGrid'
import AIVision from './components/AIVision'

function App() {
  const [view,    setView]    = useState('dashboard')
  const [simMode, setSimMode] = useState('2d')

  const navBtn = (id, label, activeColor) => (
    <button
      onClick={() => setView(id)}
      className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${view === id ? activeColor + ' text-black' : 'bg-white/5 hover:bg-white/10 text-white'}`}
    >{label}</button>
  )

  return (
    <div className="h-screen w-screen bg-dark-900 text-slate-200 font-sans overflow-hidden flex flex-col">

      {/* Nav */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-white/10 bg-black/50 z-50 flex-shrink-0">
        <h1 className="font-black tracking-widest text-lg bg-gradient-to-r from-neon-blue to-neon-purple text-transparent bg-clip-text">
          Q-TRAFFIC AI CORE
        </h1>
        <div className="flex gap-2">
          {navBtn('dashboard',   'Live Dashboard (Backend)', 'bg-neon-blue')}
          {navBtn('advanced-sim','Standalone Simulator',     'bg-neon-purple')}
          {navBtn('ai-grid',     '🏙 AI Traffic Grid',      'bg-green-400')}
          {navBtn('delhi-city',  '🇮🇳 Delhi AI City',        'bg-orange-500')}
          {navBtn('ai-vision',   'Real-Time AI Vision',      'bg-cyan-500')}
        </div>
      </div>

      {/* Sub-tabs for Standalone Simulator */}
      {view === 'advanced-sim' && (
        <div className="flex-shrink-0 flex items-center gap-2 px-6 py-2 bg-black/30 border-b border-white/5 z-40">
          <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest mr-2">View Mode</span>
          <button onClick={() => setSimMode('2d')}
            className={`px-4 py-1 rounded-full text-[11px] font-black transition-all
              ${simMode==='2d' ? 'bg-cyan-500 text-black shadow-lg' : 'bg-white/5 text-zinc-400 hover:bg-white/10'}`}>
            📊 2D Simulation
          </button>
          <button onClick={() => setSimMode('3d')}
            className={`px-4 py-1 rounded-full text-[11px] font-black transition-all
              ${simMode==='3d' ? 'bg-purple-500 text-white shadow-lg' : 'bg-white/5 text-zinc-400 hover:bg-white/10'}`}>
            🎮 3D WebGL Junction
          </button>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-auto">
        {view === 'dashboard'    && <Dashboard />}
        {view === 'advanced-sim' && simMode === '2d' && <AdvancedSimulation />}
        {view === 'advanced-sim' && simMode === '3d' && <ThreeJunction />}
        {view === 'ai-grid'      && <AITrafficGrid />}
        {view === 'delhi-city'   && <DelhiTrafficGrid />}
        {view === 'ai-vision'    && <AIVision />}
      </div>
    </div>
  )
}

export default App
