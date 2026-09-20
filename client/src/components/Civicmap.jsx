import { useEffect, useMemo, useState } from "react";
import api from "../lib/api";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup
} from "react-leaflet";
import L from "leaflet";

import "leaflet/dist/leaflet.css";

const API = import.meta.env.VITE_API_URL;

const DEFAULT_CENTER = [23.3441, 85.3096];

const STATUS_CONFIG = {
  REPORTED: {
    label: "Reported",
    className: "reported"
  },
  ROUTED: {
    label: "Routed",
    className: "reported"
  },
  ASSIGNED: {
    label: "Assigned",
    className: "reported"
  },
  IN_PROGRESS: {
    label: "In Progress",
    className: "in-progress"
  },
  RESOLUTION_SUBMITTED: {
    label: "Awaiting Verification",
    className: "in-progress"
  },
  LOCATION_VERIFIED: {
    label: "Verified",
    className: "resolved"
  },
  CITIZEN_CONFIRMED: {
    label: "Confirmed",
    className: "resolved"
  },
  CLOSED: {
    label: "Resolved",
    className: "resolved"
  },
  REOPENED: {
    label: "Reopened",
    className: "reported"
  }
};

function getStatusConfig(status) {
  return (
    STATUS_CONFIG[status] || {
      label: status?.replaceAll("_", " ") || "Unknown",
      className: "reported"
    }
  );
}

function formatCategory(category) {
  if (!category) return "Civic issue";

  return category
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function createMarkerIcon(status) {
  const { className } = getStatusConfig(status);

  return L.divIcon({
    className: "civic-marker-wrapper",
    html: `
      <div class="civic-marker ${className}">
        <span></span>
      </div>
    `,
    iconSize: [34, 42],
    iconAnchor: [17, 42],
    popupAnchor: [0, -38]
  });
}

export default function CivicMap() {
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMapIssues();
  }, []);

  const fetchMapIssues = async () => {
    try {
      setLoading(true);

      const response = await api.get(`${API}/issues/map`);

      if (response.data.status === "ok") {
        setIssues(response.data.issues || []);
      }
    } catch (error) {
      console.error("Failed to load map issues:", error);
    } finally {
      setLoading(false);
    }
  };

  /*
   * Multiple issues can have the exact same GPS coordinates.
   * We visually offset overlapping markers by a few pixels,
   * while keeping their actual database coordinates unchanged.
   */
  const markerPositions = useMemo(() => {
    const positions = {};

    return issues.map((issue) => {
      const key = `${issue.latitude},${issue.longitude}`;

      if (!positions[key]) {
        positions[key] = 0;
      }

      const index = positions[key];
      positions[key] += 1;

      if (index === 0) {
        return {
          ...issue,
          displayPosition: [
            Number(issue.latitude),
            Number(issue.longitude)
          ]
        };
      }

      const offset = 0.00012 * index;

      return {
        ...issue,
        displayPosition: [
          Number(issue.latitude) + offset,
          Number(issue.longitude) + offset
        ]
      };
    });
  }, [issues]);

  const statusCounts = useMemo(() => {
    return {
      reported: issues.filter(
        (issue) =>
          getStatusConfig(issue.status).className === "reported"
      ).length,

      inProgress: issues.filter(
        (issue) =>
          getStatusConfig(issue.status).className === "in-progress"
      ).length,

      resolved: issues.filter(
        (issue) =>
          getStatusConfig(issue.status).className === "resolved"
      ).length
    };
  }, [issues]);

  return (
    <section className="civic-map-section">
      <div className="civic-map-header">
        <div>
          <span className="eyebrow">CIVICPULSE MAP</span>

          <h2>Issues in the field</h2>

          <p>
            See civic issues by location and track their current state.
          </p>
        </div>

        <div className="civic-map-count">
          <strong>{loading ? "—" : issues.length}</strong>
          <span>issues mapped</span>
        </div>
      </div>

      <div className="civic-map-card">
        <div className="civic-map-wrapper">
          <MapContainer
            center={DEFAULT_CENTER}
            zoom={13}
            scrollWheelZoom={true}
            style={{
              width: "100%",
              height: "100%"
            }}
          >
            <TileLayer
              attribution='&copy; OpenStreetMap contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {markerPositions.map((issue) => {
              const status = getStatusConfig(issue.status);

              return (
                <Marker
                  key={issue.id}
                  position={issue.displayPosition}
                  icon={createMarkerIcon(issue.status)}
                >
                  <Popup>
                    <div className="civic-map-popup">
                      <div className="civic-map-popup-top">
                        <span className="civic-map-popup-code">
                          {issue.issue_code}
                        </span>

                        <span
                          className={`civic-map-popup-status ${status.className}`}
                        >
                          {status.label}
                        </span>
                      </div>

                      <h3>
                        {formatCategory(issue.category)}
                      </h3>

                      <p className="civic-map-popup-description">
                        {issue.description ||
                          "No description provided."}
                      </p>

                      <div className="civic-map-popup-details">
                        <div>
                          <span>Ward</span>
                          <strong>
                            {issue.ward || "—"}
                          </strong>
                        </div>

                        <div>
                          <span>Priority</span>
                          <strong>
                            {issue.priority || "—"}
                          </strong>
                        </div>
                      </div>

                      <div className="civic-map-popup-location">
                        <span>Report location</span>

                        <strong>
                          {Number(issue.latitude).toFixed(4)},{" "}
                          {Number(issue.longitude).toFixed(4)}
                        </strong>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>

        <div className="civic-map-legend">
          <span>
            <i className="legend-dot reported" />
            Reported
            <strong>{statusCounts.reported}</strong>
          </span>

          <span>
            <i className="legend-dot in-progress" />
            In progress
            <strong>{statusCounts.inProgress}</strong>
          </span>

          <span>
            <i className="legend-dot resolved" />
            Resolved
            <strong>{statusCounts.resolved}</strong>
          </span>
        </div>
      </div>
    </section>
  );
}