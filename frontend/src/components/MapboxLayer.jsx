import React, { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import useTrafficStore from '../store/trafficStore';
import axios from 'axios';
import * as THREE from 'three';
import { DELHI_ROADS } from '../utils/trafficLanes';

export default function MapboxLayer({ cameraMode }) {
  const mapContainer = useRef(null);
  const map = useRef(null);
  const { 
    tick, emergencyDetected, startPoint, setStartPoint, endPoint, setEndPoint, 
    routeCoordinates, setRouteCoordinates, setRoutePath, setEtaSeconds 
  } = useTrafficStore();

  // Initial markers and route for demo
  useEffect(() => {
    if (!startPoint) setStartPoint([77.2185, 28.6328]);
    if (!endPoint) setEndPoint([77.2250, 28.6310]);
  }, []);
  const [markers, setMarkers] = useState([]);
  const [mapLoaded, setMapLoaded] = useState(false);

  useEffect(() => {
    if (map.current) return;
    try {
      console.log("Initializing MapLibre (Free alternative)...");
      map.current = new maplibregl.Map({
        container: mapContainer.current,
        style: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
        center: [77.2195, 28.6328], // Connaught Place, Delhi
        zoom: 16.5,
        pitch: 65,
        bearing: -20,
        antialias: true
      });
      
      map.current.on('load', () => setMapLoaded(true));

    } catch (err) {
      console.error("MapLibre Init Error:", err);
    }

    const setupThreeLayer = () => {
      const modelOrigin = [77.2195, 28.6328];
      const modelAltitude = 0;
      const modelRotate = [Math.PI / 2, 0, 0];

      const modelAsMercatorCoordinate = maplibregl.MercatorCoordinate.fromLngLat(modelOrigin, modelAltitude);

      const modelTransform = {
        translateX: modelAsMercatorCoordinate.x,
        translateY: modelAsMercatorCoordinate.y,
        translateZ: modelAsMercatorCoordinate.z,
        rotateX: modelRotate[0],
        rotateY: modelRotate[1],
        rotateZ: modelRotate[2],
        scale: modelAsMercatorCoordinate.meterInMercatorCoordinateUnits()
      };

      const customLayer = {
        id: '3d-model',
        type: 'custom',
        renderingMode: '3d',
        onAdd: function (map, gl) {
          this.camera = new THREE.Camera();
          this.scene = new THREE.Scene();

          // Lights
          const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
          this.scene.add(ambientLight);
          const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
          directionalLight.position.set(0, -70, 100).normalize();
          this.scene.add(directionalLight);

          // Render Roads (Part 2: 3 Lanes per road)
          this.vehicles = [];
          this.signals = [];
          DELHI_ROADS.forEach(road => {
            if (road.points) {
              const start = maplibregl.MercatorCoordinate.fromLngLat(road.points[0]);
              const end = maplibregl.MercatorCoordinate.fromLngLat(road.points[1]);
              
              const dx = (end.x - start.x) / modelTransform.scale;
              const dy = (end.y - start.y) / modelTransform.scale;
              const length = Math.sqrt(dx * dx + dy * dy);
              const angle = Math.atan2(dy, dx);

              // 3 Lanes
              [-1.5, 0, 1.5].forEach((offset, idx) => {
                const roadGeo = new THREE.PlaneGeometry(length, 1.2);
                const roadMat = new THREE.MeshStandardMaterial({ 
                  color: '#111', 
                  opacity: 0.8, 
                  transparent: true 
                });
                const roadMesh = new THREE.Mesh(roadGeo, roadMat);
                
                const relX = (start.x - modelAsMercatorCoordinate.x) / modelTransform.scale;
                const relY = (start.y - modelAsMercatorCoordinate.y) / modelTransform.scale;
                
                roadMesh.position.set(relX + dx / 2, -relY - dy / 2, 0.01);
                roadMesh.rotation.z = -angle;
                roadMesh.position.x += offset * Math.sin(angle);
                roadMesh.position.y += offset * Math.cos(angle);
                this.scene.add(roadMesh);

                // Add vehicles (moving demo)
                for (let i = 0; i < 4; i++) {
                   const vGeo = new THREE.BoxGeometry(0.8, 0.4, 0.3);
                   const vMat = new THREE.MeshStandardMaterial({ color: ['#3b82f6', '#ef4444', '#10b981', '#f59e0b'][i % 4] });
                   const vMesh = new THREE.Mesh(vGeo, vMat);
                   vMesh.position.copy(roadMesh.position);
                   vMesh.rotation.z = roadMesh.rotation.z;
                   this.vehicles.push({
                     mesh: vMesh,
                     start: new THREE.Vector3(relX + offset * Math.sin(angle), -relY - offset * Math.cos(angle), 0.2),
                     dx, dy, angle, progress: Math.random(), speed: 0.001 + Math.random() * 0.002
                   });
                   this.scene.add(vMesh);
                }
              });

              // Part 4 & 9: Visual Signals at junction (start of road)
              const sigGeo = new THREE.SphereGeometry(0.4, 16, 16);
              const sigMat = new THREE.MeshStandardMaterial({ color: '#ff0000', emissive: '#ff0000', emissiveIntensity: 2 });
              const sigMesh = new THREE.Mesh(sigGeo, sigMat);
              const relX = (start.x - modelAsMercatorCoordinate.x) / modelTransform.scale;
              const relY = (start.y - modelAsMercatorCoordinate.y) / modelTransform.scale;
              sigMesh.position.set(relX, -relY, 2.5);
              this.scene.add(sigMesh);
              this.signals.push({ mesh: sigMesh, roadId: road.id });

              // Part 5 & 9: Create Ambulance (hidden by default)
              const ambGeo = new THREE.BoxGeometry(1.5, 0.8, 0.6);
              const ambMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ff0000', emissiveIntensity: 0 });
              const ambMesh = new THREE.Mesh(ambGeo, ambMat);
              this.scene.add(ambMesh);
              this.ambulance = { mesh: ambMesh, progress: 0, roadId: road.id, dx, dy, start: new THREE.Vector3(relX, -relY, 0.4) };
              ambMesh.visible = false;
            }
          });

          this.map = map;
          this.renderer = new THREE.WebGLRenderer({
            canvas: map.getCanvas(),
            context: gl,
            antialias: true
          });
          this.renderer.autoClear = false;
        },
        render: function (gl, matrix) {
          const m = new THREE.Matrix4().fromArray(matrix);
          const l = new THREE.Matrix4()
            .makeTranslation(modelTransform.translateX, modelTransform.translateY, modelTransform.translateZ)
            .scale(new THREE.Vector3(modelTransform.scale, -modelTransform.scale, modelTransform.scale))
            .multiply(new THREE.Matrix4().makeRotationX(modelTransform.rotateX))
            .multiply(new THREE.Matrix4().makeRotationY(modelTransform.rotateY))
            .multiply(new THREE.Matrix4().makeRotationZ(modelTransform.rotateZ));

          this.camera.projectionMatrix = m.multiply(l);
          this.renderer.resetState();

          // Sync with Store Signals (Part 4)
          this.signals.forEach((s, idx) => {
             // Rotate signals for simple demo
             const isGreen = (Math.floor(Date.now() / 5000) % this.signals.length === idx) || emergencyDetected;
             s.mesh.material.color.set(isGreen ? '#00ff88' : '#ff0000');
             s.mesh.material.emissive.set(isGreen ? '#00ff88' : '#ff0000');
          });

          // Part 5 & 9: Animate Ambulance
          if (this.ambulance) {
            this.ambulance.mesh.visible = emergencyDetected;
            if (emergencyDetected) {
              // Part 8: Follow routeCoordinates if available
              if (routeCoordinates && routeCoordinates.length > 0) {
                 const currentIdx = Math.floor(this.ambulance.progress * (routeCoordinates.length - 1));
                 const pos = routeCoordinates[currentIdx];
                 if (pos) {
                   const merc = maplibregl.MercatorCoordinate.fromLngLat(pos);
                   this.ambulance.mesh.position.set(
                     (merc.x - modelTransform.translateX) / modelTransform.scale,
                     -(merc.y - modelTransform.translateY) / modelTransform.scale,
                     0.5
                   );
                 }
              } else {
                 const amb = this.ambulance;
                 amb.mesh.position.set(
                   amb.start.x + amb.dx * amb.progress,
                   amb.start.y - amb.dy * amb.progress,
                   0.5
                 );
              }

              this.ambulance.progress += 0.003; 
              if (this.ambulance.progress > 1) this.ambulance.progress = 0;
              
              // Flash lights (Part 9)
              const flash = Math.sin(Date.now() / 150) > 0;
              this.ambulance.mesh.material.emissiveIntensity = flash ? 8 : 0;
              this.ambulance.mesh.material.emissive.set(flash ? '#ff0000' : '#0000ff');
            }
          }

          // Move vehicles
          this.vehicles.forEach(v => {
            // Part 7: Real-time Lane Clearing based on Ambulance Proximity
            let shiftX = 0;
            let shiftY = 0;

            if (emergencyDetected && this.ambulance) {
               const dist = v.mesh.position.distanceTo(this.ambulance.mesh.position);
               if (dist < 15 && dist > -5) {
                  // Push vehicles away from the ambulance lane (approximate)
                  shiftX = 1.0 * Math.sin(v.angle + Math.PI/2);
                  shiftY = 1.0 * Math.cos(v.angle + Math.PI/2);
               }
            }
            
            const currentSig = this.signals.find(s => s.roadId === DELHI_ROADS.find(dr => dr.points && dr.points[0][0] === v.start.x * modelTransform.scale + modelAsMercatorCoordinate.x)?.id);
            const isGreen = currentSig ? currentSig.mesh.material.color.getHex() === 0x00ff88 : true;
            
            if (isGreen || v.progress > 0.1) {
               v.progress += v.speed * (emergencyDetected ? 2.5 : 1);
            }
            if (v.progress > 1) v.progress = 0;
            
            // Apply movement (Part 2 & 7)
            v.mesh.position.set(
                v.start.x + v.dx * v.progress + shiftX, 
                v.start.y - v.dy * v.progress + shiftY, 
                0.2
            );
          });

          this.renderer.render(this.scene, this.camera);
          this.map.triggerRepaint();
        }
      };
      
      map.current.addLayer(customLayer);
    };

    map.current.on('style.load', () => {
      // Removed 3D buildings since Carto basemaps do not have a 'composite' source with 'building' layer.
      /*
      map.current.addLayer({
        'id': 'add-3d-buildings',
        'source': 'composite',
        'source-layer': 'building',
        'filter': ['==', 'extrude', 'true'],
        'type': 'fill-extrusion',
        'minzoom': 15,
        'paint': {
          'fill-extrusion-color': [
            'interpolate',
            ['linear'],
            ['get', 'height'],
            0, '#1a1a2e',
            50, '#16213e',
            100, '#0f3460'
          ],
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-base': ['get', 'min_height'],
          'fill-extrusion-opacity': 0.8
        }
      });
      */

      setupThreeLayer();

      // Terrain requires a valid non-mapbox source, removing mapbox-dem to fix blank map
      // map.current.addSource('mapbox-dem', {
      //   'type': 'raster-dem',
      //   'url': 'mapbox://mapbox.mapbox-terrain-dem-v1',
      //   'tileSize': 512,
      //   'maxzoom': 14
      // });
      // map.current.setTerrain({ 'source': 'mapbox-dem', 'exaggeration': 1.5 });
    });

    map.current.on('click', (e) => {
      const { lng, lat } = e.lngLat;
      // Store logic handled via HybridDashboard or locally
      // Actually, we use the store
    });

    return () => map.current?.remove();
  }, []);

  // Handle Point Selection
  useEffect(() => {
    if (!map.current) return;

    const handleMapClick = (e) => {
      const { lng, lat } = e.lngLat;
      if (!startPoint) {
        setStartPoint([lng, lat]);
      } else if (!endPoint) {
        setEndPoint([lng, lat]);
      } else {
        setStartPoint([lng, lat]);
        setEndPoint(null);
        setRouteCoordinates([]);
      }
    };

    map.current.on('click', handleMapClick);
    return () => map.current?.off('click', handleMapClick);
  }, [startPoint, endPoint]);

  // Update Markers
  useEffect(() => {
    if (!map.current) return;
    
    // Clear old markers
    markers.forEach(m => m.remove());
    const newMarkers = [];

    if (startPoint) {
       const el = document.createElement('div');
       el.className = 'w-6 h-6 bg-cyan-400 rounded-full border-4 border-black shadow-[0_0_15px_#22d3ee] flex items-center justify-center text-[10px]';
       el.innerHTML = '🚑';
       const m = new maplibregl.Marker(el).setLngLat(startPoint).addTo(map.current);
       newMarkers.push(m);
    }

    if (endPoint) {
       const el = document.createElement('div');
       el.className = 'w-10 h-10 bg-red-500 rounded-lg border-4 border-black shadow-[0_0_20px_#ef4444] flex items-center justify-center text-xl';
       el.innerHTML = '🏥';
       const m = new maplibregl.Marker(el).setLngLat(endPoint).addTo(map.current);
       newMarkers.push(m);
    }

    setMarkers(newMarkers);
  }, [startPoint, endPoint]);

  // Fetch Route
  useEffect(() => {
    if (startPoint && endPoint) {
      axios.get(`http://localhost:8001/route?start_lng=${startPoint[0]}&start_lat=${startPoint[1]}&end_lng=${endPoint[0]}&end_lat=${endPoint[1]}`)
        .then(res => {
          const data = res.data;
          setRouteCoordinates(data.coordinates);
          setRoutePath(data.path);
          setEtaSeconds(data.eta_seconds);

          // Draw on map
          if (!map.current || !map.current.isStyleLoaded()) return;
          if (map.current.getSource('route')) {
            map.current.getSource('route').setData({
              type: 'Feature',
              geometry: {
                type: 'LineString',
                coordinates: data.coordinates
              }
            });
          } else {
            map.current.addSource('route', {
              type: 'geojson',
              data: {
                type: 'Feature',
                geometry: {
                  type: 'LineString',
                  coordinates: data.coordinates
                }
              }
            });
            map.current.addLayer({
              id: 'route',
              type: 'line',
              source: 'route',
              layout: { 'line-join': 'round', 'line-cap': 'round' },
              paint: {
                'line-color': '#22d3ee',
                'line-width': 6,
                'line-opacity': 0.8
              }
            });
          }
        })
        .catch(err => console.error("Route error:", err));
    }
  }, [startPoint, endPoint]);

  // Follow View: Sync Mapbox camera with ambulance
  useEffect(() => {
    if (!map.current || !startPoint || !emergencyDetected || cameraMode !== 'follow' || !routeCoordinates.length) return;

    // Use current progress to find map location
    // Here we approximate based on tick for simplicity
    const idx = Math.floor((tick * 2) % routeCoordinates.length);
    const pos = routeCoordinates[idx];
    if (!pos) return;

    map.current.flyTo({
      center: pos,
      zoom: 17,
      pitch: 60,
      bearing: map.current.getBearing() + 0.1, // Slight rotation for immersion
      essential: true,
      duration: 1000
    });
  }, [tick, cameraMode, emergencyDetected]);

  return (
    <div ref={mapContainer} className="w-full h-full relative">
       {/* Diagnostic Overlay */}
       {!map.current && (
         <div className="absolute inset-0 flex items-center justify-center bg-slate-900 z-[100]">
           <div className="text-cyan-400 font-black animate-pulse uppercase tracking-[0.3em]">
             System Initializing: Delhi 3D Grid...
           </div>
         </div>
       )}
    </div>
  );
}
