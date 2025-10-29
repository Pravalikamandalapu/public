import React, { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix for default marker icon issue in React-Leaflet
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// Create vehicle icon with rotation support
const createVehicleIcon = (heading = 0) => {
  return L.divIcon({
    className: 'vehicle-marker',
    html: `<div style="transform: rotate(${heading}deg); width: 40px; height: 40px;">
      <img src="https://cdn-icons-png.flaticon.com/512/743/743007.png" 
           style="width: 100%; height: 100%; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.3));" 
           alt="vehicle" />
    </div>`,
  iconSize: [40, 40],
  iconAnchor: [20, 20],
  });
};

// Calculate bearing between two points (for vehicle rotation)
const calculateBearing = (lat1, lon1, lat2, lon2) => {
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const lat1Rad = lat1 * Math.PI / 180;
  const lat2Rad = lat2 * Math.PI / 180;

  const y = Math.sin(dLon) * Math.cos(lat2Rad);
  const x = Math.cos(lat1Rad) * Math.sin(lat2Rad) - 
           Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLon);

  let bearing = Math.atan2(y, x) * 180 / Math.PI;
  return (bearing + 360) % 360;
};

// Component to initialize map and ensure proper rendering
function MapInitializer() {
  const map = useMap();

  useEffect(() => {
    // Force map to recalculate size and render tiles multiple times to ensure it works
    const timers = [
      setTimeout(() => {
        try {
          map.invalidateSize();
        } catch (e) {
          console.error('Map initialization error:', e);
        }
      }, 50),
      setTimeout(() => {
        try {
          map.invalidateSize();
          map.getContainer().style.visibility = 'visible';
        } catch (e) {
          console.error('Map initialization error:', e);
        }
      }, 200),
      setTimeout(() => {
        try {
          map.invalidateSize();
        } catch (e) {
          console.error('Map initialization error:', e);
        }
      }, 500)
    ];

    return () => {
      timers.forEach(timer => clearTimeout(timer));
    };
  }, [map]);

  return null;
}

// Component to handle map view updates with smooth panning
function MapUpdater({ currentLocation }) {
  const map = useMap();

  useEffect(() => {
    if (currentLocation) {
      map.setView([currentLocation.latitude, currentLocation.longitude], 15, {
        animate: true,
        duration: 1.5,
        easeLinearity: 0.25
      });
    }
  }, [currentLocation, map]);

  return null;
}

// Animated Marker Component for smooth movement
function AnimatedMarker({ position, previousPosition }) {
  const [animatedPosition, setAnimatedPosition] = useState(position || { latitude: 0, longitude: 0 });
  const markerRef = useRef(null);
  const animationFrameRef = useRef(null);

  useEffect(() => {
    if (!position) {
      return;
    }
    
    if (!previousPosition) {
      setAnimatedPosition(position);
      return;
    }

    const startPos = [previousPosition.latitude, previousPosition.longitude];
    const endPos = [position.latitude, position.longitude];
    const startTime = Date.now();
    const duration = 2000; // 2 seconds for smooth transition

    const animate = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      
      // Easing function for smooth animation
      const easeOutCubic = 1 - Math.pow(1 - progress, 3);
      
      const currentLat = startPos[0] + (endPos[0] - startPos[0]) * easeOutCubic;
      const currentLng = startPos[1] + (endPos[1] - startPos[1]) * easeOutCubic;
      
      setAnimatedPosition({ latitude: currentLat, longitude: currentLng });

      if (progress < 1) {
        animationFrameRef.current = requestAnimationFrame(animate);
      }
    };

    animationFrameRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [position, previousPosition]);

  // Calculate heading for vehicle rotation
  const heading = previousPosition && position
    ? calculateBearing(
        previousPosition.latitude,
        previousPosition.longitude,
        position.latitude,
        position.longitude
      )
    : 0;

  const vehicleIcon = createVehicleIcon(heading);

  if (!animatedPosition || (!animatedPosition.latitude && !animatedPosition.longitude)) {
    return null;
  }

  return (
    <Marker
      ref={markerRef}
      position={[animatedPosition.latitude, animatedPosition.longitude]}
      icon={vehicleIcon}
    />
  );
}

function MapView({ currentLocation, traveledRoute, remainingRoute, allRoute }) {
  const mapRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);

  // Default center (first route point or Hyderabad coordinates)
  const center = allRoute.length > 0
    ? [allRoute[0].latitude, allRoute[0].longitude]
    : [17.385044, 78.486671];

  // Convert route arrays to Leaflet format
  const traveledPath = traveledRoute.map(point => [point.latitude, point.longitude]);
  const fullPath = allRoute.map(point => [point.latitude, point.longitude]);

  // Get previous position for smooth animation
  const previousLocation = traveledRoute.length > 1 
    ? traveledRoute[traveledRoute.length - 2] 
    : null;

  // Ensure map container is mounted before rendering
  useEffect(() => {
    const timer = setTimeout(() => {
      setMapReady(true);
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  if (!mapReady || allRoute.length === 0) {
    return (
      <div style={{ 
        height: '100%', 
        width: '100%', 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center',
        backgroundColor: '#e0e0e0'
      }}>
        <p>Loading map...</p>
      </div>
    );
  }

  return (
    <MapContainer
      center={center}
      zoom={14}
      style={{ height: '600px', width: '100%', zIndex: 1 }}
      scrollWheelZoom={true}
      ref={mapRef}
    >
      <MapInitializer />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
        tileSize={256}
        zoomOffset={0}
      />

      {/* Full route (light blue) - shown as planned path */}
      {allRoute.length > 0 && (
        <Polyline
          positions={fullPath}
          pathOptions={{
            color: '#87CEEB',
            weight: 4,
            opacity: 0.6,
            dashArray: '5, 10'
          }}
        />
      )}

      {/* Traveled route (dark blue) - shown as actual path taken */}
      {traveledPath.length > 1 && (
        <Polyline
          positions={traveledPath}
          pathOptions={{
            color: '#0066CC',
            weight: 6,
            opacity: 0.9,
            lineCap: 'round',
            lineJoin: 'round'
          }}
        />
      )}

      {/* Animated vehicle marker with rotation */}
      {currentLocation && (
        <AnimatedMarker
          position={currentLocation}
          previousPosition={previousLocation}
        />
      )}

      {/* Update map view when location changes */}
      <MapUpdater currentLocation={currentLocation} />
    </MapContainer>
  );
}

export default MapView;

