import React, { useState, useEffect, useRef, useCallback } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { Zap, BatteryCharging, Car, CheckCircle, AlertTriangle, ChevronLeft, Sun, MapPin, Activity, Shield, TrendingUp, Bell, X } from 'lucide-react';

const GridGuardDashboard = () => {
  const [zoneData, setZoneData] = useState([]);
  const [selectedZone, setSelectedZone] = useState(null);
  const [historyData, setHistoryData] = useState(null);
  const [microgridSuggestion, setMicrogridSuggestion] = useState(null);
  const [loading, setLoading] = useState(true);
  const [darkMode, setDarkMode] = useState(true);
  const [error, setError] = useState(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef({});

  const API_BASE_URL = 'http://127.0.0.1:5000/api';

  useEffect(() => {
    const tailwindScript = document.createElement('script');
    tailwindScript.src = 'https://cdn.tailwindcss.com';
    document.head.appendChild(tailwindScript);

    const style = document.createElement('style');
    style.innerHTML = `
      :root {
        --bg-cyber-dark: #0d0c22;
        --cyber-blue: #00f6ff;
        --cyber-pink: #ff00ff;
        --cyber-purple: #7d00ff;
        --cyber-panel: rgba(18, 16, 45, 0.8);
        --cyber-border: rgba(0, 246, 255, 0.2);
        --original-green: #22c55e;
        --original-yellow: #facc15;
      }
      .dark .bg-slate-900 { background-color: var(--bg-cyber-dark); }
      .dark .bg-slate-800\\/50 { background-color: var(--cyber-panel); }
      .dark .border-slate-700 { border-color: var(--cyber-border); }
      .dark .text-slate-100 { color: #e0e0e0; }
      .dark .bg-gradient-to-r.from-blue-500.to-green-500 { background-image: linear-gradient(to right, var(--cyber-blue), var(--cyber-pink)); }
      .dark .text-green-400 { color: var(--original-green); }
      .dark .animate-ping { background-color: var(--original-green); }
      .dark .text-yellow-500 { color: var(--original-yellow); }
      .dark .text-red-400 { color: #ff5555; }
      .dark .bg-red-500 { background-color: #ff2a2a; }
      .dark .hover\\:bg-red-600:hover { background-color: #ff5555; }
      .dark .text-blue-500 { color: var(--cyber-blue); }
      .dark .border-b-2.border-blue-500 { border-color: var(--cyber-pink); }
      .custom-marker { position: relative; }
      .marker-container { position: relative; width: 20px; height: 20px; }
      .marker-dot {
        position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
        width: 12px; height: 12px; border-radius: 50%; border: 2px solid white;
        box-shadow: 0 0 10px rgba(0, 0, 0, 0.3);
      }
      .marker-pulse {
        position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
        width: 20px; height: 20px; border-radius: 50%; border: 3px solid;
        animation: pulse 2s infinite;
      }
      @keyframes pulse {
        0% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
        100% { transform: translate(-50%, -50%) scale(2); opacity: 0; }
      }
      .dark-popup .leaflet-popup-content-wrapper { background-color: #1f2937; color: white; }
      .dark-popup .leaflet-popup-tip { background-color: #1f2937; }
    `;
    document.head.appendChild(style);

    document.body.classList.add(darkMode ? 'dark' : '');
    document.body.style.backgroundColor = darkMode ? '#0d0c22' : '#f8f9fa';

    return () => {
      document.body.classList.remove('dark');
      document.body.style.backgroundColor = '';
      document.head.removeChild(style);
    }
  }, [darkMode]);

  const fetchZoneData = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/zones/status`);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      setZoneData(data);
    } catch (e) {
      console.error("Failed to fetch zone statuses:", e);
      setError("Could not connect to the GridGuard server.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchZoneData();
    const intervalId = setInterval(fetchZoneData, 5000);
    return () => clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && !mapLoaded && mapRef.current) {
      const leafletLink = document.createElement('link');
      leafletLink.rel = 'stylesheet';
      leafletLink.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css';
      document.head.appendChild(leafletLink);

      const leafletScript = document.createElement('script');
      leafletScript.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
      leafletScript.onload = () => {
        setMapLoaded(true);
      };
      document.head.appendChild(leafletScript);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (mapInstanceRef.current) {
      setTimeout(() => {
        mapInstanceRef.current.invalidateSize();
      }, 200);
    }
  }, [mapLoaded]);

  useEffect(() => {
    if (mapLoaded && mapRef.current && window.L) {
      if (!mapInstanceRef.current) {
        initializeMap();
      } else {
        mapInstanceRef.current.eachLayer((layer) => {
          if (layer instanceof window.L.TileLayer) {
            layer.setUrl(darkMode ? 'https://cartodb-basemaps-{s}.global.ssl.fastly.net/dark_all/{z}/{x}/{y}.png' : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png');
          }
        });
      }
      addOrUpdateZoneMarkers(mapInstanceRef.current);
    }
  }, [mapLoaded, zoneData, darkMode]);

  useEffect(() => {
    if (!mapRef.current || !mapInstanceRef.current) return;

    const observer = new ResizeObserver(() => {
      mapInstanceRef.current.invalidateSize();
    });

    observer.observe(mapRef.current);

    return () => {
      observer.disconnect();
    };
  }, [mapLoaded]);

  useEffect(() => {
    if (!selectedZone && !showNotifications && mapLoaded) {
      setTimeout(() => {
        initializeMap();
        if (mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
        }
      }, 300);
    }
  }, [selectedZone, showNotifications, mapLoaded]);

  useEffect(() => {
    const handleFocus = () => {
      if (mapInstanceRef.current) {
        setTimeout(() => {
          mapInstanceRef.current.invalidateSize();
        }, 300);
      }
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, []);

  const initializeMap = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = window.L.map(mapRef.current, { zoomControl: false })
      .setView([9.5916, 76.5222], 8);

    const tileLayerUrl = darkMode
      ? "https://cartodb-basemaps-{s}.global.ssl.fastly.net/dark_all/{z}/{x}/{y}.png"
      : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

    window.L.tileLayer(tileLayerUrl, {
      attribution: "© OpenStreetMap contributors, © CartoDB"
    }).addTo(map);

    mapInstanceRef.current = map;

    addOrUpdateZoneMarkers(map);

    setTimeout(() => map.invalidateSize(), 300);
  };

  useEffect(() => {
    if (mapInstanceRef.current) {
      addOrUpdateZoneMarkers(mapInstanceRef.current);
    }
  }, [zoneData]);

  const handleZoneClick = useCallback(async (zone) => {
    setSelectedZone(zone);
    setLoading(true);
    setHistoryData(null);
    setMicrogridSuggestion(null);
    setError(null);

    try {
      const historyResponse = await fetch(`${API_BASE_URL}/zone/history/${zone.zone}`);
      if (!historyResponse.ok) throw new Error('Failed to fetch history');
      const history = await historyResponse.json();
      setHistoryData(history);

      if (zone.status === 'Drop') {
        const suggestionResponse = await fetch(`${API_BASE_URL}/microgrid/suggestion/${zone.zone}`);
        if (suggestionResponse.ok) {
          const suggestion = await suggestionResponse.json();
          setMicrogridSuggestion(suggestion);
        } else {
          console.warn(`No microgrid suggestion found for ${zone.zone}`);
        }
      }
    } catch (e) {
      console.error("Error fetching zone details:", e);
      setError(`Failed to load data for ${zone.zone}.`);
    } finally {
      setLoading(false);
    }
  }, [API_BASE_URL]);

  const addOrUpdateZoneMarkers = useCallback((map) => {
    if (!map) return;

    Object.values(markersRef.current).forEach(marker => {
      marker.remove();
    });
    markersRef.current = {};

    zoneData.forEach(zone => {
      const iconColor = zone.status === 'Drop' ? '#ff2a2a' : '#15b137ff';
      const markerHtml = `
        <div class="marker-container">
          <div class="marker-dot" style="background-color: ${iconColor};"></div>
          <div class="marker-pulse" style="border-color: ${iconColor};"></div>
        </div>
      `;

      const customIcon = window.L.divIcon({
        html: markerHtml,
        className: 'custom-marker',
        iconSize: [20, 20],
        iconAnchor: [10, 10]
      });

      const marker = window.L.marker([zone.lat, zone.lon], { icon: customIcon })
        .addTo(map)
        .bindPopup(`
          <div class="popup-content">
            <h3 style="font-weight: bold; margin-bottom: 8px;">${zone.zone}</h3>
            <p style="margin-bottom: 8px;">Status: <span style="color: ${iconColor}; font-weight: bold;">${zone.status}</span></p>
            <button 
              id="analyze-btn-${zone.zone.replace(/\s+/g, '')}"
              style="background: #7d00ff; color: white; padding: 6px 12px; border-radius: 4px; border: none; cursor: pointer; width: 100%;"
            >
              Analyze
            </button>
          </div>
        `, {
          className: darkMode ? 'dark-popup' : ''
        });

      marker.on('popupopen', () => {
        const btn = document.getElementById(`analyze-btn-${zone.zone.replace(/\s+/g, '')}`);
        if (btn) {
          btn.onclick = () => handleZoneClick(zone);
        }
      });

      markersRef.current[zone.zone] = marker;
    });
  }, [zoneData, darkMode, handleZoneClick]);

  const lineChartData = historyData?.map(d => ({
    time: new Date(d.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    power: d.ac_power
  })) || [];

  const pieChartData = [
    { name: 'Solar', value: microgridSuggestion?.composition?.solar_percentage || 0, fill: '#ff00ff' },
    { name: 'EV V2G', value: microgridSuggestion?.composition?.ev_percentage || 0, fill: '#00f6ff' }
  ];

  const mainContainerClasses = `min-h-screen transition-colors duration-300 ${darkMode ? 'dark bg-slate-900 text-slate-100' : 'bg-gray-50 text-gray-900'}`;

  if (error && !selectedZone) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-900 text-slate-100">
        <div className="text-center">
          <AlertTriangle size={48} className="mx-auto text-red-500 mb-4" />
          <h1 className="text-2xl font-bold mb-2">Connection Error</h1>
          <p className="text-slate-400">{error}</p>
          <p className="text-slate-500 text-sm mt-4">Please ensure the backend server is running.</p>
        </div>
      </div>
    );
  }

  if (showNotifications) {
    return (
      <div className={mainContainerClasses}>
        <header className="sticky top-0 z-50 border-b backdrop-blur-lg bg-white/80 dark:bg-slate-900/80 border-gray-200 dark:border-slate-700">
          <div className="flex justify-between items-center w-full px-6 py-4">
            <h1 className="text-2xl font-bold">Notifications</h1>
            <button onClick={() => setShowNotifications(false)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-700">
              <X size={24} />
            </button>
          </div>
        </header>
        <main className="p-6 max-w-4xl mx-auto">
          <div className="space-y-4">
            {zoneData.filter(z => z.status === 'Drop').length > 0 ? (
              zoneData.filter(z => z.status === 'Drop').map(zone => (
                <div key={zone.zone} className="p-4 rounded-lg border border-red-500/30 bg-red-500/10 flex justify-between items-center">
                  <div>
                    <p className="font-bold text-red-400">Power Drop Detected</p>
                    <p className="text-lg">{zone.zone}</p>
                    <p className="text-sm text-slate-400">A significant drop in power generation has been detected. Immediate analysis is recommended.</p>
                  </div>
                  <button onClick={() => { setShowNotifications(false); handleZoneClick(zone); }} className="bg-red-500 hover:bg-red-600 text-white font-bold py-2 px-4 rounded transition-colors">
                    Analyze
                  </button>
                </div>
              ))
            ) : (
              <div className="text-center py-12">
                <CheckCircle size={48} className="mx-auto text-green-400 mb-4" />
                <h2 className="text-xl font-semibold">No Active Alerts</h2>
                <p className="text-slate-400">The grid is stable and all zones are operating normally.</p>
              </div>
            )}
          </div>
        </main>
      </div>
    )
  }

  if (selectedZone) {
    return (
      <div className={mainContainerClasses}>
        <header className="sticky top-0 z-50 border-b backdrop-blur-lg bg-white/80 dark:bg-slate-900/80 border-gray-200 dark:border-slate-700">
          <div className="flex justify-between items-center w-full px-6 py-4">
            <button 
              onClick={() => setSelectedZone(null)} 
              className="flex items-center gap-2 px-3 py-2 rounded-lg transition-colors text-blue-600 dark:text-blue-400 hover:bg-gray-100 dark:hover:bg-slate-700"
            >
              <ChevronLeft size={20} />
              Back to Grid Overview
            </button>
            <h1 className="text-xl font-semibold">{selectedZone.zone} Analysis</h1>
          </div>
        </header>

        <main className="grid grid-cols-1 lg:grid-cols-2 gap-6 p-6 max-w-7xl mx-auto">
          <div className="rounded-xl border backdrop-blur-sm bg-white dark:bg-slate-800/50 border-gray-200 dark:border-slate-700 shadow-lg">
            <div className="p-6">
              <div className="flex justify-between items-start mb-6">
                <div>
                  <h2 className="text-xl font-semibold mb-1">Power Generation Timeline</h2>
                  <p className="text-sm text-gray-500 dark:text-slate-400">24-hour performance overview</p>
                </div>
                {selectedZone.status === 'Drop' && (
                  <div className="bg-red-500/80 text-white text-xs font-bold px-3 py-1 rounded-full animate-pulse">
                    DROP DETECTED
                  </div>
                )}
              </div>
              
              <div className="h-64 mb-6">
                {loading || !historyData ? (
                  <div className="flex items-center justify-center h-full"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div></div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={lineChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? 'rgba(0, 246, 255, 0.1)' : '#e5e7eb'} />
                      <XAxis 
                        dataKey="time" 
                        tick={{ fill: darkMode ? '#9ca3af' : '#4b5563', fontSize: 12 }} 
                        axisLine={{ stroke: darkMode ? '#374151' : '#d1d5db' }}
                        interval="preserveStartEnd"
                      />
                      <YAxis 
                        tick={{ fill: darkMode ? '#9ca3af' : '#4b5563', fontSize: 12 }} 
                        axisLine={{ stroke: darkMode ? '#374151' : '#d1d5db' }}
                        domain={['auto', 'auto']}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: darkMode ? 'var(--bg-cyber-dark)' : '#ffffff', 
                          border: `1px solid var(--cyber-border)`,
                          borderRadius: '8px',
                          padding: '8px'
                        }} 
                        labelStyle={{ color: darkMode ? '#e0e0e0' : '#000000' }}
                        itemStyle={{ color: 'var(--cyber-blue)' }}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="power" 
                        stroke="var(--cyber-blue)" 
                        strokeWidth={3} 
                        dot={{ fill: 'var(--cyber-blue)', r: 1 }} 
                        activeDot={{ r: 6, fill: 'var(--cyber-pink)' }}
                        animationDuration={500}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-gray-50 dark:bg-slate-700/30">
                  <h3 className="font-semibold mb-3 flex items-center gap-2"><Activity size={16} className="text-green-500" /> Current Status</h3>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between"><span>AC Power</span><span className={selectedZone.status === 'Drop' ? 'text-red-400' : 'text-green-400'}>{historyData && historyData.length > 0 ? historyData[historyData.length-1].ac_power.toFixed(0) : 'N/A'} kW</span></div>
                    <div className="flex justify-between"><span>Irradiation</span><span>{historyData && historyData.length > 0 ? historyData[historyData.length-1].irradiation.toFixed(2) : 'N/A'}</span></div>
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-gray-50 dark:bg-slate-700/30">
                  <h3 className="font-semibold mb-3 flex items-center gap-2"><Sun size={16} className="text-yellow-500" /> Environmental</h3>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between"><span>Ambient Temp.</span><span>{historyData && historyData.length > 0 ? historyData[historyData.length-1].ambient_temperature.toFixed(1) : 'N/A'}°C</span></div>
                    <div className="flex justify-between"><span>Module Temp.</span><span>{historyData && historyData.length > 0 ? historyData[historyData.length-1].module_temperature.toFixed(1) : 'N/A'}°C</span></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="rounded-xl border backdrop-blur-sm bg-white dark:bg-slate-800/50 border-gray-200 dark:border-slate-700 shadow-lg">
            <div className="p-6">
              <h2 className="text-xl font-semibold mb-6 flex items-center gap-2"><Shield size={20} className="text-blue-500" /> Autonomous Grid Recovery</h2>
              {loading ? (<div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div></div>
              ) : microgridSuggestion ? (
                <div className="space-y-6">
                  <div className={`p-4 rounded-lg flex items-center gap-3 ${microgridSuggestion.deficit_met ? 'bg-green-500/10 text-green-400' : 'bg-yellow-500/10 text-yellow-400'}`}>{microgridSuggestion.deficit_met ? <CheckCircle size={20}/> : <AlertTriangle size={20}/>}<p className="font-medium">{microgridSuggestion.headline}</p></div>
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div><p className="text-2xl font-bold text-red-400">{microgridSuggestion.power_deficit_kw}</p><p className="text-xs text-gray-500 dark:text-slate-400">DEFICIT (kW)</p></div>
                    <div><p className="text-2xl font-bold text-blue-400">{microgridSuggestion.total_power_supplied_kw}</p><p className="text-xs text-gray-500 dark:text-slate-400">AVAILABLE (kW)</p></div>
                    <div><p className="text-2xl font-bold text-green-400">+{microgridSuggestion.surplus_kw}</p><p className="text-xs text-gray-500 dark:text-slate-400">SURPLUS (kW)</p></div>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="w-1/3">
                      <ResponsiveContainer width="100%" height={120}><PieChart><Pie data={pieChartData} cx="50%" cy="50%" innerRadius={30} outerRadius={50} dataKey="value" stroke={'var(--bg-cyber-dark)'} strokeWidth={3}>{pieChartData.map((entry, index) => (<Cell key={`cell-${index}`} fill={entry.fill} />))}</Pie></PieChart></ResponsiveContainer>
                    </div>
                    <div className="w-2/3">
                      <h3 className="font-semibold mb-3">Resource Composition</h3>
                      <div className="space-y-2">
                        <div className="flex justify-between items-center"><span className="flex items-center gap-2"><div className="w-3 h-3 rounded-full" style={{backgroundColor: 'var(--cyber-pink)'}}></div>Solar</span><span className="font-mono font-semibold">{microgridSuggestion.composition.solar_percentage}%</span></div>
                        <div className="flex justify-between items-center"><span className="flex items-center gap-2"><div className="w-3 h-3 rounded-full" style={{backgroundColor: 'var(--cyber-blue)'}}></div>EV (V2G)</span><span className="font-mono font-semibold">{microgridSuggestion.composition.ev_percentage}%</span></div>
                      </div>
                    </div>
                  </div>
                  <div>
                    <h3 className="font-semibold mb-3">Activation Sequence</h3>
                    <div className="space-y-2">{microgridSuggestion.dispatch_plan.map((p, index) => (<div key={p.owner} className="flex justify-between items-center p-3 rounded-lg bg-gray-50 dark:bg-slate-700/50"><div className="flex items-center gap-3"><div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold bg-gray-200 dark:bg-slate-600 text-blue-600 dark:text-blue-400">{index + 1}</div><div><p className="font-semibold text-sm">{p.owner}</p><p className="text-xs flex items-center gap-1 text-gray-500 dark:text-slate-400">{p.type === 'Solar Battery' ? <BatteryCharging size={12} className="text-yellow-500"/> : <Car size={12} className="text-blue-500" />}{p.type}</p></div></div><p className="font-bold text-sm text-green-400">+{p.supply_kw} kW</p></div>))}</div>
                  </div>
                </div>
              ) : (<div className="flex flex-col items-center justify-center h-64 text-center"><CheckCircle size={40} className="text-green-500 mb-4" /><h3 className="text-lg font-semibold mb-2">Grid Stable</h3><p className="text-sm text-gray-500 dark:text-slate-400">No microgrid recovery needed for this zone.</p></div>)}
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className={mainContainerClasses}>
      <header className="sticky top-0 z-50 border-b backdrop-blur-lg bg-white/80 dark:bg-slate-900/80 border-gray-200 dark:border-slate-700">
        <div className="flex justify-between items-center w-full px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-gradient-to-r from-blue-500 to-green-500"><Zap className="text-white" size={24} /></div>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-500 to-green-500 bg-clip-text text-transparent">GridGuard</h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-green-400"><div className="w-2 h-2 bg-green-400 rounded-full animate-ping"></div>SYSTEM ACTIVE</div>
            <button onClick={() => setShowNotifications(true)} className="relative p-2 rounded-lg border transition-colors border-gray-300 dark:border-slate-600 hover:bg-gray-100 dark:hover:bg-slate-700"><Bell size={20} />{zoneData.filter(z => z.status === 'Drop').length > 0 && (<div className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full animate-pulse"></div>)}</button>
          </div>
        </div>
      </header>
      <div className="flex h-[calc(100vh-73px)]">
        <div className="flex-1 relative">
          <div ref={mapRef} className="absolute inset-0 z-10 border-r border-gray-200 dark:border-slate-600/50" style={{ height: '100%', width: '100%' }} />
          <div className="absolute top-4 left-4 z-20"><div className="p-3 rounded-lg backdrop-blur-md bg-white/80 dark:bg-slate-800/80 border border-gray-200 dark:border-slate-700"><div className="flex items-center gap-2 text-sm font-medium"><MapPin size={16} className="text-blue-500" />Kerala Grid Network</div><div className="text-xs mt-1 opacity-70">{zoneData.length} monitoring zones</div></div></div>
          
          <div className="absolute bottom-4 left-4 right-4 z-20 flex gap-4">
            <div className="p-4 rounded-lg backdrop-blur-md bg-white/80 dark:bg-slate-800/80 border border-gray-200 dark:border-slate-700">
              <div className="flex items-center gap-4">
                <div className="text-center">
                  <div className="text-2xl font-bold text-green-400">{zoneData.filter(z => z.status === 'Normal').length}</div>
                  <div className="text-xs opacity-70">NORMAL</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-red-400">{zoneData.filter(z => z.status === 'Drop').length}</div>
                  <div className="text-xs opacity-70">ALERTS</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-blue-400">{zoneData.length > 0 ? Math.round((zoneData.filter(z => z.status === 'Normal').length / zoneData.length) * 100) : 100}%</div>
                  <div className="text-xs opacity-70">UPTIME</div>
                </div>
              </div>
            </div>
            
            <div className="p-4 rounded-lg backdrop-blur-md bg-white/80 dark:bg-slate-800/80 border border-gray-200 dark:border-slate-700">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-gradient-to-r from-blue-500/20 to-green-500/20">
                  <Activity size={16} className="text-blue-400" />
                </div>
                <div>
                  <div className="text-sm font-medium">Network Health</div>
                  <div className="text-xs opacity-70 flex items-center gap-1">
                    <div className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse"></div>
                    Real-time monitoring active
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="w-80 border-l backdrop-blur-sm bg-white/50 dark:bg-slate-800/50 border-gray-200 dark:border-slate-700 shadow-xl">
          <div className="p-6 h-full flex flex-col">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2"><AlertTriangle size={20} className="text-yellow-500" />Alert Center</h2>
            
            <div className="space-y-3 mb-6 flex-1 overflow-y-auto">
              {loading ? (
                <div className="flex justify-center items-center h-48">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                </div>
              ) : zoneData.filter(z => z.status === 'Drop').length > 0 ? (
                zoneData.filter(z => z.status === 'Drop').map(zone => (
                  <div key={zone.zone} className="p-4 rounded-lg border border-red-500/20 bg-red-500/5 hover:bg-red-500/10 transition-colors cursor-pointer" onClick={() => handleZoneClick(zone)}>
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <p className="font-semibold">{zone.zone}</p>
                        <p className="text-sm text-red-400">Power Drop Detected</p>
                      </div>
                      <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
                    </div>
                    <button onClick={(e) => { e.stopPropagation(); handleZoneClick(zone); }} className="w-full bg-red-500 hover:bg-red-600 text-white py-2 px-3 rounded text-sm font-medium transition-colors">Analyze & Recover</button>
                  </div>
                ))
              ) : (
                <div className="p-4 rounded-lg border border-green-500/20 bg-green-500/5 flex items-center gap-3">
                  <CheckCircle size={20} className="text-green-400" />
                  <p className="text-sm">All zones operating normally</p>
                </div>
              )}
            </div>

            <div className="border-t pt-4 dark:border-slate-700">
              <h3 className="font-semibold mb-3 flex items-center gap-2"><TrendingUp size={16} className="text-blue-500" />System Metrics</h3>
              {loading ? (
                <div className="flex justify-center items-center h-24">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex justify-between items-center p-2 rounded bg-gray-50 dark:bg-slate-700/30">
                    <span className="text-sm">Active Zones</span>
                    <span className="font-semibold text-blue-400">{zoneData.length}</span>
                  </div>
                  <div className="flex justify-between items-center p-2 rounded bg-gray-50 dark:bg-slate-700/30">
                    <span className="text-sm">Critical Alerts</span>
                    <span className="font-semibold text-red-400">{zoneData.filter(z => z.status === 'Drop').length}</span>
                  </div>
                  <div className="flex justify-between items-center p-2 rounded bg-gray-50 dark:bg-slate-700/30">
                    <span className="text-sm text-white">Response Time</span>
                    <span className="font-semibold text-green-400">&lt; 2s</span>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 pt-4 border-t dark:border-slate-700">
              <div className="text-xs text-gray-500 dark:text-slate-400 text-center">
                <p>Last updated: {new Date().toLocaleTimeString()}</p>
                <p className="mt-1">GridGuard v2.1 • AI-Powered Grid Management</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GridGuardDashboard;