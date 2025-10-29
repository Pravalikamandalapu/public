import React, { useState, useEffect, useRef } from "react";
import MapView from "./components/MapView";
import "./styles.css";

function App() {
  const [routeData, setRouteData] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [distance, setDistance] = useState(0);
  const [speed, setSpeed] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const intervalRef = useRef(null);
  const startTimeRef = useRef(null);
  const elapsedIntervalRef = useRef(null);

  // Fetch route data on component mount
  useEffect(() => {
    setLoading(true);
    fetch("/dummy-route.json")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Failed to fetch route data");
        }
        return response.json();
      })
      .then((data) => {
        if (!Array.isArray(data) || data.length === 0) {
          throw new Error("Invalid route data format");
        }
        setRouteData(data);
        setError(null);
      })
      .catch((error) => {
        console.error("Error fetching route data:", error);
        setError(error.message);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  // Calculate distance between two coordinates (Haversine formula)
  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371e3; // Earth's radius in meters
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δφ = ((lat2 - lat1) * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;

    const a =
      Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
      Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c; // Distance in meters
  };

  // Calculate speed based on distance and time difference
  const calculateSpeed = (distance, timeDiff) => {
    if (timeDiff === 0) return 0;
    return (distance / timeDiff) * 3.6; // Convert m/s to km/h
  };

  // Update statistics
  useEffect(() => {
    if (routeData.length > 0 && currentIndex > 0) {
      const current = routeData[currentIndex];
      const previous = routeData[currentIndex - 1];

      const segmentDistance = calculateDistance(
        previous.latitude,
        previous.longitude,
        current.latitude,
        current.longitude
      );

      // Only add to distance if we're moving forward (to prevent double counting on reset)
      if (currentIndex > 0) {
        setDistance((prev) => {
          // Recalculate total distance from start to current point
          let totalDistance = 0;
          for (let i = 1; i <= currentIndex; i++) {
            totalDistance += calculateDistance(
              routeData[i - 1].latitude,
              routeData[i - 1].longitude,
              routeData[i].latitude,
              routeData[i].longitude
            );
          }
          return totalDistance;
        });
      }

      const currentTime = new Date(current.timestamp).getTime();
      const previousTime = new Date(previous.timestamp).getTime();
      const timeDiff = (currentTime - previousTime) / 1000; // in seconds

      const segmentSpeed = calculateSpeed(segmentDistance, timeDiff);
      setSpeed(segmentSpeed);
    }
  }, [currentIndex, routeData]);

  // Update elapsed time continuously when playing
  useEffect(() => {
    if (isPlaying && startTimeRef.current) {
      elapsedIntervalRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setElapsedTime(elapsed);
      }, 1000);
    } else {
      if (elapsedIntervalRef.current) {
        clearInterval(elapsedIntervalRef.current);
        elapsedIntervalRef.current = null;
      }
    }

    return () => {
      if (elapsedIntervalRef.current) {
        clearInterval(elapsedIntervalRef.current);
      }
    };
  }, [isPlaying]);

  // Handle play/pause with dynamic timing based on timestamps
  useEffect(() => {
    if (
      isPlaying &&
      routeData.length > 0 &&
      currentIndex < routeData.length - 1
    ) {
      const current = routeData[currentIndex];
      const next = routeData[currentIndex + 1];

      // Calculate time difference between current and next point
      const currentTime = new Date(current.timestamp).getTime();
      const nextTime = new Date(next.timestamp).getTime();
      const timeDiff = Math.max(500, nextTime - currentTime); // Minimum 500ms for smooth animation

      intervalRef.current = setTimeout(() => {
        setCurrentIndex((prev) => {
          if (prev < routeData.length - 1) {
            return prev + 1;
          } else {
            setIsPlaying(false);
            return prev;
          }
        });
      }, timeDiff);
    } else {
      if (intervalRef.current) {
        clearTimeout(intervalRef.current);
        intervalRef.current = null;
      }
    }

    return () => {
      if (intervalRef.current) {
        clearTimeout(intervalRef.current);
      }
    };
  }, [isPlaying, currentIndex, routeData]);

  const handlePlay = () => {
    if (currentIndex === 0) {
      startTimeRef.current = Date.now();
      setDistance(0);
      setElapsedTime(0);
    }
    setIsPlaying(true);
  };

  const handlePause = () => {
    setIsPlaying(false);
  };

  const handleReset = () => {
    setIsPlaying(false);
    setCurrentIndex(0);
    setDistance(0);
    setElapsedTime(0);
    setSpeed(0);
    startTimeRef.current = null;
  };

  const traveledRoute = routeData.slice(0, currentIndex + 1);
  const remainingRoute = routeData.slice(currentIndex + 1);
  const currentLocation = routeData[currentIndex];

  // Format time helper
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  if (loading) {
    return (
      <div className="app">
        <div className="loading-container">
          <div className="spinner"></div>
          <p>Loading route data...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="app">
        <div className="error-container">
          <h2>⚠️ Error</h2>
          <p>{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="btn btn-reset"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (routeData.length === 0) {
    return (
      <div className="app">
        <div className="error-container">
          <h2>⚠️ No Route Data</h2>
          <p>
            No route data available. Please check the dummy-route.json file.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>🚗 Vehicle Map Tracker</h1>
        <p>Real-time vehicle movement simulation</p>
      </header>

      <div className="controls-panel">
        <div className="control-buttons">
          <button
            onClick={handlePlay}
            disabled={isPlaying || currentIndex >= routeData.length - 1}
            className="btn btn-play"
          >
            ▶ Play
          </button>
          <button
            onClick={handlePause}
            disabled={!isPlaying}
            className="btn btn-pause"
          >
            ⏸ Pause
          </button>
          <button
            onClick={handleReset}
            disabled={currentIndex === 0 && !isPlaying}
            className="btn btn-reset"
          >
            🔄 Reset
          </button>
        </div>

        <div className="metadata-panel">
          <h3>Vehicle Information</h3>
          <div className="metadata-grid">
            <div className="metadata-item">
              <label>Latitude:</label>
              <span>
                {currentLocation ? currentLocation.latitude.toFixed(6) : "N/A"}
              </span>
            </div>
            <div className="metadata-item">
              <label>Longitude:</label>
              <span>
                {currentLocation ? currentLocation.longitude.toFixed(6) : "N/A"}
              </span>
            </div>
            <div className="metadata-item">
              <label>Timestamp:</label>
              <span>
                {currentLocation
                  ? new Date(currentLocation.timestamp).toLocaleTimeString()
                  : "N/A"}
              </span>
            </div>
            <div className="metadata-item">
              <label>Speed:</label>
              <span>{speed.toFixed(2)} km/h</span>
            </div>
            <div className="metadata-item">
              <label>Distance:</label>
              <span>{(distance / 1000).toFixed(2)} km</span>
            </div>
            <div className="metadata-item">
              <label>Elapsed Time:</label>
              <span>{formatTime(elapsedTime)}</span>
            </div>
            <div className="metadata-item">
              <label>Progress:</label>
              <span>
                {currentIndex + 1} / {routeData.length} waypoints
              </span>
            </div>
          </div>
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{
                width: `${((currentIndex + 1) / routeData.length) * 100}%`,
              }}
            ></div>
          </div>
        </div>
      </div>

      <div className="map-container">
        <MapView
          currentLocation={currentLocation}
          traveledRoute={traveledRoute}
          remainingRoute={remainingRoute}
          allRoute={routeData}
        />
      </div>
    </div>
  );
}

export default App;
