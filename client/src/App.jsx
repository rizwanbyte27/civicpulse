import CivicMap from "./components/CivicMap";
import Landing from "./pages/Landing";
import "./OfficerDashboard.css";
import "./CitizenDashboard.css";
import { useEffect, useState } from "react";
import axios from "axios";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock3,
  MapPin,
  Navigation,
  Play,
  RefreshCw,
  LogOut,
  ShieldCheck,
  Map,
  Route,
  LayoutDashboard,
  Home,
  FileText,
  Activity,
  Camera,
  LocateFixed,
  Upload,
  Send,
  Image as ImageIcon,
  Check,
} from "lucide-react";

const API = "http://localhost:5000/api";

function App() {
  const path = window.location.pathname;

  // Landing page
  if (path === "/") {
    return <Landing />;
  }

  // Admin dashboard
  if (path === "/admin") {
    return <AdminDashboard />;
  }

  // Citizen dashboard
  if (path === "/citizen") {
    return <CitizenDashboard />;
  }

  // Officer dashboard
  // The existing CivicMap remains available separately and is not removed.
  if (path === "/officer") {
    return <OfficerDashboard />;
  }

  // Unknown routes return to the landing page
  return <Landing />;
}

/* =========================================================
   OFFICER DASHBOARD
   ========================================================= */

function OfficerDashboard() {
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [startingWork, setStartingWork] = useState(false);
  const [submittingResolution, setSubmittingResolution] = useState(false);
  const [queueFilter, setQueueFilter] = useState("ALL");
  const [searchTerm, setSearchTerm] = useState("");

  const officerId = "513c1a44-b96a-4943-8e32-a13dca5c0efb";

  useEffect(() => {
    fetchIssues();
  }, []);

  const fetchIssues = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await axios.get(`${API}/issues/officer/${officerId}`);
      setIssues(response.data.issues || []);
    } catch (requestError) {
      console.error("Failed to fetch issues:", requestError);
      setError(
        requestError.response?.data?.message ||
          "We couldn't load your assigned issues. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const startWork = async () => {
    if (!selectedIssue || startingWork) return;

    try {
      setStartingWork(true);
      const response = await axios.post(
        `${API}/issues/${selectedIssue.id}/start-work`
      );

      if (response.data.status === "ok") {
        const updatedIssue = response.data.issue;
        setSelectedIssue(updatedIssue);
        setIssues((currentIssues) =>
          currentIssues.map((issue) =>
            issue.id === updatedIssue.id ? updatedIssue : issue
          )
        );
      }
    } catch (requestError) {
      console.error("Failed to start work:", requestError);
      alert(requestError.response?.data?.message || "Failed to start work");
    } finally {
      setStartingWork(false);
    }
  };

  const submitResolution = async () => {
    if (!selectedIssue || submittingResolution) return;

    if (!navigator.geolocation) {
      alert("Geolocation is not supported by this browser.");
      return;
    }

    try {
      setSubmittingResolution(true);

      navigator.geolocation.getCurrentPosition(
        async (position) => {
          try {
            const latitude = position.coords.latitude;
            const longitude = position.coords.longitude;

            const response = await axios.post(
              `${API}/issues/${selectedIssue.id}/submit-resolution`,
              { latitude, longitude, photo_url: null }
            );

            if (response.data.status === "ok") {
              const updatedIssue = response.data.issue;
              setSelectedIssue(updatedIssue);
              setIssues((currentIssues) =>
                currentIssues.map((issue) =>
                  issue.id === updatedIssue.id ? updatedIssue : issue
                )
              );

              alert(
                `Resolution submitted successfully.\n\nDistance from reported location: ${response.data.distance_meters} m`
              );
            }
          } catch (requestError) {
            console.error("Failed to submit resolution:", requestError);
            alert(
              requestError.response?.data?.message ||
                "Failed to submit resolution"
            );
          } finally {
            setSubmittingResolution(false);
          }
        },
        (geoError) => {
          console.error("Geolocation error:", geoError);
          let message = "Unable to get your current location.";

          if (geoError.code === 1) {
            message =
              "Location permission was denied. Please allow location access and try again.";
          } else if (geoError.code === 2) {
            message = "Your current location could not be determined.";
          } else if (geoError.code === 3) {
            message = "Location request timed out. Please try again.";
          }

          alert(message);
          setSubmittingResolution(false);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        }
      );
    } catch (requestError) {
      console.error("Unexpected resolution error:", requestError);
      setSubmittingResolution(false);
    }
  };

  const counts = {
    assigned: issues.filter((issue) => issue.status === "ASSIGNED").length,
    active: issues.filter((issue) => issue.status === "IN_PROGRESS").length,
    verification: issues.filter(
      (issue) => issue.status === "RESOLUTION_SUBMITTED"
    ).length,
    closed: issues.filter((issue) => issue.status === "CLOSED").length,
  };

  const statusMeta = {
    ASSIGNED: { label: "Assigned", tone: "blue" },
    IN_PROGRESS: { label: "In progress", tone: "amber" },
    RESOLUTION_SUBMITTED: { label: "Awaiting verification", tone: "orange" },
    LOCATION_VERIFIED: { label: "Location verified", tone: "green" },
    CITIZEN_CONFIRMED: { label: "Citizen confirmed", tone: "green" },
    CLOSED: { label: "Closed", tone: "green" },
  };

  const getStatus = (status = "") =>
    statusMeta[status] || {
      label: status.replaceAll("_", " ").toLowerCase(),
      tone: "slate",
    };

  const workflow = [
    { key: "ASSIGNED", label: "Assigned" },
    { key: "IN_PROGRESS", label: "Work" },
    { key: "RESOLUTION_SUBMITTED", label: "Resolve" },
    { key: "LOCATION_VERIFIED", label: "Verify" },
    { key: "CITIZEN_CONFIRMED", label: "Confirm" },
    { key: "CLOSED", label: "Close" },
  ];

  const getWorkflowIndex = (status) =>
    workflow.findIndex((step) => step.key === status);

  const formatDate = (value) => {
    if (!value) return "Not available";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Not available";
    return date.toLocaleString([], {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const visibleIssues = issues.filter((issue) => {
    const matchesFilter = queueFilter === "ALL" || issue.status === queueFilter;
    const query = searchTerm.trim().toLowerCase();
    if (!query) return matchesFilter;
    const searchable = [
      issue.issue_code,
      issue.category,
      issue.description,
      issue.ward,
      issue.status,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return matchesFilter && searchable.includes(query);
  });

  const openCase = (issue) => {
    setSelectedIssue(issue);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Authentication is owned by the auth flow. This UI action returns to
  // the public landing page until the auth sign-out callback is connected.
  const handleLogout = () => {
    window.location.href = "/";
  };

  if (selectedIssue) {
    const selectedStatus = getStatus(selectedIssue.status);
    const currentIndex = getWorkflowIndex(selectedIssue.status);
    const progress = Math.max(0, currentIndex + 1) / workflow.length * 100;

    return (
      <div className="officer-dashboard officer-dashboard-case">
        <aside className="officer-sidebar">
          <button
            className="officer-sidebar-brand"
            onClick={() => setSelectedIssue(null)}
          >
            <span className="officer-brand-mark">CP</span>
            <span>
              <strong>Civic<span>Pulse</span></strong>
              <small>Field Operations</small>
            </span>
          </button>

          <div className="officer-sidebar-label">WORKSPACE</div>
          <nav className="officer-sidebar-nav">
            <button className="is-active" onClick={() => setSelectedIssue(null)}>
              <ClipboardList size={18} />
              <span>Case queue</span>
            </button>
            <button onClick={() => setSelectedIssue(null)}>
              <Navigation size={18} />
              <span>Field operations</span>
            </button>
          </nav>

          <div className="officer-sidebar-bottom">
            <div className="officer-sidebar-online">
              <span className="online-dot" />
              <div>
                <strong>Officer online</strong>
                <span>Ready for field work</span>
              </div>
            </div>
            <div className="officer-sidebar-user">
              <div className="officer-avatar">DE</div>
              <div>
                <strong>Demo Electrical Officer</strong>
                <span>Electrical Department</span>
              </div>
            </div>
          </div>
        </aside>

        <main className="officer-content">
          <header className="officer-topbar">
            <div>
              <span className="officer-topbar-kicker">FIELD CASE</span>
              <strong>{selectedIssue.issue_code}</strong>
            </div>
            <div className="officer-topbar-right">
              <span className="officer-live-badge"><span /> Live operations</span>
              <button className="officer-topbar-refresh" onClick={fetchIssues} disabled={loading}>
                <RefreshCw size={16} className={loading ? "officer-spin" : ""} />
              </button>
            </div>
          </header>

          <div className="officer-page-wrap">
            <button className="officer-back-button" onClick={() => setSelectedIssue(null)}>
              <ArrowLeft size={17} />
              Back to case queue
            </button>

            <section className="officer-case-hero">
              <div className="officer-case-hero-main">
                <div className="officer-case-kicker">
                  <span className={`officer-status officer-status-${selectedStatus.tone}`}>{selectedStatus.label}</span>
                  <span>{selectedIssue.category}</span>
                </div>
                <h1>{selectedIssue.description || selectedIssue.category}</h1>
                <p>Case {selectedIssue.issue_code} · Assigned to Electrical Department</p>
              </div>
              <span className={`officer-priority officer-priority-${String(selectedIssue.priority || "MEDIUM").toLowerCase()}`}>
                {selectedIssue.priority || "MEDIUM"} priority
              </span>
            </section>

            <div className="officer-case-grid">
              <div className="officer-case-main-column">
                <section className="officer-modern-panel">
                  <div className="officer-panel-heading">
                    <div>
                      <span className="officer-section-eyebrow">CASE DETAILS</span>
                      <h2>Field information</h2>
                    </div>
                    <span className="officer-case-code-pill">{selectedIssue.issue_code}</span>
                  </div>

                  <div className="officer-field-grid">
                    <div className="officer-field-card">
                      <span>Ward</span>
                      <strong>{selectedIssue.ward || "Not assigned"}</strong>
                    </div>
                    <div className="officer-field-card">
                      <span>SLA deadline</span>
                      <strong>{formatDate(selectedIssue.sla_deadline)}</strong>
                    </div>
                    <div className="officer-field-card officer-field-location">
                      <span>Reported location</span>
                      <strong><MapPin size={15} /> {selectedIssue.latitude}, {selectedIssue.longitude}</strong>
                    </div>
                  </div>
                </section>

                <section className="officer-modern-panel">
                  <div className="officer-panel-heading">
                    <div>
                      <span className="officer-section-eyebrow">TRACEABILITY</span>
                      <h2>Resolution journey</h2>
                    </div>
                    <strong className="officer-progress-text">{Math.max(1, currentIndex + 1)} of {workflow.length}</strong>
                  </div>

                  <div className="officer-journey">
                    {workflow.map((step, index) => {
                      const complete = currentIndex >= index;
                      const current = currentIndex === index;
                      return (
                        <div className={`officer-journey-step ${complete ? "is-complete" : ""} ${current ? "is-current" : ""}`} key={step.key}>
                          <div className="officer-journey-node">{complete ? <CheckCircle2 size={15} /> : index + 1}</div>
                          <div>
                            <strong>{step.label}</strong>
                            <span>{current ? "Current step" : complete ? "Completed" : "Pending"}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {selectedIssue.status === "ASSIGNED" && (
                  <section className="officer-command-card officer-command-start">
                    <div className="officer-command-icon"><Play size={19} /></div>
                    <div className="officer-command-copy">
                      <span>READY FOR DISPATCH</span>
                      <strong>Start field work for this case</strong>
                      <p>Move the issue into the active workflow when you begin work on site.</p>
                    </div>
                    <button onClick={startWork} disabled={startingWork} className="officer-command-button">
                      {startingWork ? "Starting..." : "Start Work"}
                      {!startingWork && <ChevronRight size={17} />}
                    </button>
                  </section>
                )}

                {selectedIssue.status === "IN_PROGRESS" && (
                  <section className="officer-command-card officer-command-gps">
                    <div className="officer-command-icon"><Navigation size={19} /></div>
                    <div className="officer-command-copy">
                      <span>FIELD VERIFICATION REQUIRED</span>
                      <strong>Submit a GPS-verified resolution</strong>
                      <p>Your device location will be checked against the reported issue location.</p>
                    </div>
                    <button onClick={submitResolution} disabled={submittingResolution} className="officer-command-button officer-command-button-orange">
                      {submittingResolution ? "Getting GPS..." : "Submit Resolution"}
                      {!submittingResolution && <ChevronRight size={17} />}
                    </button>
                  </section>
                )}

                {selectedIssue.status === "RESOLUTION_SUBMITTED" && (
                  <div className="officer-result-card officer-result-warning">
                    <CheckCircle2 size={21} />
                    <div><strong>Resolution submitted</strong><span>Your field evidence is waiting for location verification.</span></div>
                  </div>
                )}
                {selectedIssue.status === "LOCATION_VERIFIED" && (
                  <div className="officer-result-card officer-result-success">
                    <ShieldCheck size={21} />
                    <div><strong>Location verified</strong><span>The resolution location passed the configured verification check.</span></div>
                  </div>
                )}
                {selectedIssue.status === "CITIZEN_CONFIRMED" && (
                  <div className="officer-result-card officer-result-success">
                    <CheckCircle2 size={21} />
                    <div><strong>Citizen confirmed</strong><span>The citizen has confirmed the resolution.</span></div>
                  </div>
                )}
                {selectedIssue.status === "CLOSED" && (
                  <div className="officer-result-card officer-result-success">
                    <CheckCircle2 size={21} />
                    <div><strong>Issue closed</strong><span>This civic issue has completed the full resolution lifecycle.</span></div>
                  </div>
                )}
              </div>

              <aside className="officer-case-rail">
                <section className="officer-rail-card officer-rail-progress">
                  <span className="officer-section-eyebrow">CASE PROGRESS</span>
                  <div className="officer-progress-number">{Math.max(1, currentIndex + 1)}<small>/06</small></div>
                  <p>Current workflow position</p>
                  <div className="officer-progress-track"><span style={{ width: `${progress}%` }} /></div>
                  <strong>{Math.round(progress)}% complete</strong>
                </section>

                <section className="officer-rail-card">
                  <span className="officer-section-eyebrow">FIELD CHECK</span>
                  <div className="officer-rail-item"><MapPin size={17} /><div><strong>GPS reference</strong><span>Required for resolution submission</span></div></div>
                  <div className="officer-rail-item"><Clock3 size={17} /><div><strong>SLA tracking</strong><span>{formatDate(selectedIssue.sla_deadline)}</span></div></div>
                </section>
              </aside>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="officer-dashboard">
      <aside className="officer-sidebar">
        <button className="officer-sidebar-brand" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
          <span className="officer-brand-mark">CP</span>
          <span>
            <strong>Civic<span>Pulse</span></strong>
            <small>Field Operations</small>
          </span>
        </button>

        <div className="officer-sidebar-label">MAIN</div>
        <nav className="officer-sidebar-nav">
          <button className="is-active" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
            <LayoutDashboard size={18} /><span>Dashboard</span>
          </button>
          <button onClick={() => document.getElementById("officer-queue")?.scrollIntoView({ behavior: "smooth" })}>
            <ClipboardList size={18} /><span>Assigned Cases</span><b>{issues.length}</b>
          </button>
          <button onClick={() => { setQueueFilter("IN_PROGRESS"); document.getElementById("officer-queue")?.scrollIntoView({ behavior: "smooth" }); }}>
            <Clock3 size={18} /><span>In Progress</span><b>{counts.active}</b>
          </button>
          <button onClick={() => { setQueueFilter("RESOLUTION_SUBMITTED"); document.getElementById("officer-queue")?.scrollIntoView({ behavior: "smooth" }); }}>
            <Navigation size={18} /><span>Verification</span><b>{counts.verification}</b>
          </button>
          <button onClick={() => { setQueueFilter("CLOSED"); document.getElementById("officer-queue")?.scrollIntoView({ behavior: "smooth" }); }}>
            <CheckCircle2 size={18} /><span>Closed Cases</span><b>{counts.closed}</b>
          </button>
          <button onClick={() => document.getElementById("officer-map")?.scrollIntoView({ behavior: "smooth" })}>
            <Map size={18} /><span>Live Map</span>
          </button>
        </nav>

        <div className="officer-sidebar-summary">
          <span className="officer-sidebar-label">TODAY</span>
          <div><strong>{issues.length}</strong><span>total assigned</span></div>
          <div><strong>{counts.active}</strong><span>active in field</span></div>
          <div><strong>{counts.verification}</strong><span>awaiting verification</span></div>
        </div>

        <div className="officer-sidebar-bottom">
          <div className="officer-sidebar-online"><span className="online-dot" /><div><strong>Officer online</strong><span>Ready for field work</span></div></div>
          <div className="officer-sidebar-user"><div className="officer-avatar">DE</div><div><strong>Demo Electrical Officer</strong><span>Electrical Department</span></div></div>
          <button className="officer-logout-button" onClick={handleLogout}>
            <LogOut size={16} />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      <main className="officer-content">
        <header className="officer-topbar officer-topbar-modern">
          <div className="officer-topbar-heading">
            <span className="officer-topbar-kicker">FIELD OPERATIONS</span>
            <strong>Dashboard</strong>
            <p>Track your cases, monitor field activity and make your city better.</p>
          </div>
          <div className="officer-profile-pill">
            <div className="officer-avatar">DE</div>
            <div><strong>Demo Electrical Officer</strong><span>Electrical Department</span></div>
            <b>OFFICER</b>
            <span className="officer-profile-online"><span /> Online</span>
          </div>
        </header>

        <div className="officer-page-wrap">
          {error && <div className="officer-error-banner"><AlertCircle size={19} /><div><strong>Unable to load cases</strong><span>{error}</span></div><button onClick={fetchIssues}>Try again</button></div>}

          <section className="officer-top-command-grid">
            <article className="officer-map-preview-section officer-map-card" id="officer-map">
              <div className="officer-map-shell-header">
                <div className="officer-map-shell-title">
                  <div className="officer-map-icon"><Map size={21} /></div>
                  <div>
                    <span className="officer-map-shell-kicker">CIVICPULSE MAP</span>
                    <h2>Issues in the <span>field</span></h2>
                    <p>See civic issues by location and track their current state.</p>
                  </div>
                </div>
                <div className="officer-map-shell-meta">
                  <span className="officer-map-count"><strong>{issues.length}</strong> issues mapped</span>
                  <span className="officer-map-live officer-map-live-dark"><span /> Live map</span>
                </div>
              </div>

              <div className="officer-map-filter-row">
                <span className="officer-map-filter is-active">All Issues <b>{issues.length}</b></span>
                <span className="officer-map-filter officer-map-filter-red">Reported <b>{issues.filter((issue) => ["REPORTED", "ASSIGNED"].includes(String(issue.status).toUpperCase())).length}</b></span>
                <span className="officer-map-filter officer-map-filter-orange">In Progress <b>{counts.active}</b></span>
                <span className="officer-map-filter officer-map-filter-green">Resolved <b>{counts.closed}</b></span>
                <span className="officer-map-filter officer-map-filter-muted">Others <b>{counts.verification}</b></span>
              </div>

              <div className="officer-map-preview">
                <div className="officer-map-native">
                  <CivicMap />
                </div>
                <div className="officer-map-overlay-note">
                  <Map size={15} />
                  Live issue locations
                </div>
              </div>

              <div className="officer-map-footer-action">
                <button onClick={() => document.getElementById("officer-map")?.scrollIntoView({ behavior: "smooth" })}>
                  <Navigation size={15} /> Open field map <ChevronRight size={15} />
                </button>
              </div>
            </article>

            <aside className="officer-activity-card">
              <div className="officer-activity-heading">
                <span className="officer-section-eyebrow">FIELD OVERVIEW</span>
                <h2>Today's Activity</h2>
                <p>Quick stats from your assigned area.</p>
              </div>

              <div className="officer-activity-grid">
                <div className="officer-activity-stat officer-activity-stat-red">
                  <span><MapPin size={18} /></span>
                  <strong>{issues.length}</strong>
                  <small>Total Issues</small>
                  <em>{issues.length ? `${issues.length} assigned today` : "No assigned cases"}</em>
                </div>
                <div className="officer-activity-stat officer-activity-stat-blue">
                  <span><ClipboardList size={18} /></span>
                  <strong>{issues.length}</strong>
                  <small>Assigned to You</small>
                  <em>Active case queue</em>
                </div>
                <div className="officer-activity-stat officer-activity-stat-green">
                  <span><CheckCircle2 size={18} /></span>
                  <strong>{counts.closed}</strong>
                  <small>Resolved</small>
                  <em>Closed cases</em>
                </div>
                <div className="officer-activity-stat officer-activity-stat-orange">
                  <span><Clock3 size={18} /></span>
                  <strong>{counts.active}</strong>
                  <small>In Progress</small>
                  <em>Currently in field</em>
                </div>
              </div>

              <button className="officer-route-card" onClick={() => document.getElementById("officer-map")?.scrollIntoView({ behavior: "smooth" })}>
                <span><Route size={20} /></span>
                <div><strong>Review your route</strong><small>Find the next issue to handle in your assigned area.</small></div>
                <ChevronRight size={20} />
              </button>
            </aside>
          </section>

          <section className="officer-workflow-section officer-workflow-compact" id="officer-workflow">
            <div><span className="officer-section-eyebrow">CIVICPULSE WORKFLOW</span><h2>Every case leaves a trail.</h2><p>From assignment to citizen confirmation, each step is traceable.</p></div>
            <div className="officer-workflow-line">{["Report", "Route", "Assign", "Resolve", "Verify", "Close"].map((step, index) => <div className="officer-workflow-step" key={step}><span>{String(index + 1).padStart(2, "0")}</span><strong>{step}</strong>{index < 5 && <ChevronRight size={15} />}</div>)}</div>
          </section>

          <section className="officer-queue-panel" id="officer-queue">
            <div className="officer-queue-header">
              <div><span className="officer-section-eyebrow">WORK QUEUE</span><h2>Assigned civic cases</h2><p>Prioritize field work and keep every resolution traceable.</p></div>
              <button className="officer-refresh-button" onClick={fetchIssues} disabled={loading}><RefreshCw size={15} className={loading ? "officer-spin" : ""} /> Refresh</button>
            </div>

            <div className="officer-queue-toolbar">
              <div className="officer-filter-tabs">
                {[{ key: "ALL", label: "All", count: issues.length }, { key: "ASSIGNED", label: "Assigned", count: counts.assigned }, { key: "IN_PROGRESS", label: "Active", count: counts.active }, { key: "RESOLUTION_SUBMITTED", label: "Verification", count: counts.verification }, { key: "CLOSED", label: "Closed", count: counts.closed }].map((filter) => (
                  <button key={filter.key} className={queueFilter === filter.key ? "is-active" : ""} onClick={() => setQueueFilter(filter.key)}>{filter.label}<span>{filter.count}</span></button>
                ))}
              </div>
              <input className="officer-search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search case, category or ward..." aria-label="Search cases" />
            </div>

            {loading ? (
              <div className="officer-issue-grid">{[1, 2, 3].map((item) => <div className="officer-skeleton-card" key={item}><div className="officer-skeleton officer-skeleton-short" /><div className="officer-skeleton officer-skeleton-title" /><div className="officer-skeleton" /><div className="officer-skeleton officer-skeleton-small" /></div>)}</div>
            ) : visibleIssues.length === 0 ? (
              <div className="officer-empty-state"><div className="officer-empty-icon"><CheckCircle2 size={23} /></div><h3>No cases match this view</h3><p>Try another filter or refresh the case queue.</p><button onClick={() => { setQueueFilter("ALL"); setSearchTerm(""); fetchIssues(); }}>Reset queue</button></div>
            ) : (
              <div className="officer-issue-grid">
                {visibleIssues.map((issue) => {
                  const status = getStatus(issue.status);
                  return (
                    <article className="officer-issue-card" key={issue.id} onClick={() => openCase(issue)}>
                      <div className="officer-issue-topline"><span className="officer-issue-code">{issue.issue_code}</span><span className={`officer-status officer-status-${status.tone}`}>{status.label}</span></div>
                      <div className="officer-issue-title-row"><div><span>{issue.category}</span><h3>{issue.description || issue.category}</h3></div><span className={`officer-priority officer-priority-${String(issue.priority || "MEDIUM").toLowerCase()}`}>{issue.priority || "MEDIUM"}</span></div>
                      <div className="officer-issue-details"><div><span>WARD</span><strong>{issue.ward || "Not assigned"}</strong></div><div><span>REPORTED</span><strong>{formatDate(issue.created_at || issue.reported_at)}</strong></div></div>
                      <div className="officer-issue-footer"><span><MapPin size={14} /> {issue.latitude}, {issue.longitude}</span><button onClick={(event) => { event.stopPropagation(); openCase(issue); }}>Open case <ChevronRight size={16} /></button></div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}


const REPORT_CATEGORY_GROUPS = [
  {
    label: "ROADS & FOOTPATHS",
    options: [
      "Potholes",
      "Damaged roads",
      "Broken footpaths",
      "Open manholes",
      "Road obstructions",
    ],
  },
  {
    label: "WASTE & CLEANLINESS",
    options: [
      "Garbage accumulation",
      "Overflowing bins",
      "Illegal dumping",
      "Public-area cleanliness issues",
    ],
  },
  {
    label: "PUBLIC INFRASTRUCTURE",
    options: [
      "Broken streetlights",
      "Damaged road signs",
      "Damaged public structures",
      "Damaged barriers",
    ],
  },
  {
    label: "WATER & DRAINAGE",
    options: [
      "Water leakage",
      "Drain blockage",
      "Sewage issues",
      "Waterlogging / flooding",
    ],
  },
  {
    label: "PUBLIC SPACES & OTHER",
    options: [
      "Damaged park/playground equipment",
      "Fallen trees or branches",
      "Encroachments or public obstructions",
      "Other location-based civic issues",
    ],
  },
];

function ReportIssueForm() {
  const [issueGroup, setIssueGroup] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState("");
  const [submitError, setSubmitError] = useState("");

  const selectedIssueGroup = REPORT_CATEGORY_GROUPS.find(
    (group) => group.label === issueGroup
  );

  const handleIssueGroupChange = (event) => {
    setIssueGroup(event.target.value);
    // Reset the second dropdown whenever the main category changes.
    setCategory("");
    setSubmitError("");
    setSubmitMessage("");
  };

  const getLocation = () => {
    if (!navigator.geolocation) {
      setSubmitError("Location is not supported by this browser.");
      return;
    }

    setLocationLoading(true);
    setSubmitError("");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          latitude: Number(position.coords.latitude.toFixed(7)),
          longitude: Number(position.coords.longitude.toFixed(7)),
          accuracy: Math.round(position.coords.accuracy || 0),
        });
        setLocationLoading(false);
      },
      (geoError) => {
        setLocationLoading(false);
        if (geoError.code === 1) {
          setSubmitError("Location permission was denied. Please allow location access and try again.");
        } else if (geoError.code === 2) {
          setSubmitError("Your current location could not be determined.");
        } else {
          setSubmitError("Location request timed out. Please try again.");
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
    );
  };

  const handlePhoto = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setSubmitError("Please select an image file.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setSubmitError("Please choose an image smaller than 10 MB.");
      return;
    }

    setPhoto(file);
    setSubmitError("");
    setSubmitMessage("");
    const url = URL.createObjectURL(file);
    setPhotoPreview((oldUrl) => {
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      return url;
    });
  };

  const removePhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhoto(null);
    setPhotoPreview("");
  };

  const resetForm = () => {
    removePhoto();
    setIssueGroup("");
    setCategory("");
    setDescription("");
    setLocation(null);
    setSubmitMessage("");
    setSubmitError("");
  };

  const submitReport = async (event) => {
    event.preventDefault();
    setSubmitError("");
    setSubmitMessage("");

    if (!issueGroup || !category || !description.trim()) {
      setSubmitError("Select a main category, a specific issue, and describe what is happening.");
      return;
    }

    if (!location) {
      setSubmitError("Add your current location before submitting the report.");
      return;
    }

    try {
      setSubmitting(true);

      /*
       * The supplied project specification confirms that the backend accepts
       * category, description, latitude and longitude. Photo persistence is
       * intentionally kept frontend-ready until the backend upload contract
       * is provided, so we do not invent a new API or change the backend.
       */
      const response = await axios.post(`${API}/issues`, {
        category,
        description: description.trim(),
        latitude: location.latitude,
        longitude: location.longitude,
      });

      if (response.data?.status === "ok" || response.data?.issue) {
        setSubmitMessage(
          photo
            ? "Report submitted. Your location was attached. The captured photo is ready for the project's photo-upload integration."
            : "Report submitted successfully."
        );
        setDescription("");
        setCategory("");
        setLocation(null);
        removePhoto();
      } else {
        setSubmitMessage("Report submitted successfully.");
      }
    } catch (requestError) {
      console.error("Failed to submit civic report:", requestError);
      setSubmitError(
        requestError.response?.data?.message ||
          "The report could not be submitted. Please check the server and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="citizen-report-card" id="citizen-report">
      <div className="citizen-report-header">
        <div>
          <span className="citizen-section-label">REPORT A CIVIC ISSUE</span>
          <h2>Something broken in your area?</h2>
          <p>Choose what you found, describe it, and attach a location-aware photo from the field.</p>
        </div>
        <div className="citizen-report-badge">
          <ShieldCheck size={16} />
          Evidence ready
        </div>
      </div>

      <form className="citizen-report-form" onSubmit={submitReport}>
        <div className="citizen-report-category citizen-report-category-grid">
          <div className="citizen-category-field">
            <label htmlFor="issue-group">1. What type of civic issue is this?</label>
            <select
              id="issue-group"
              value={issueGroup}
              onChange={handleIssueGroupChange}
            >
              <option value="">Select a category</option>
              {REPORT_CATEGORY_GROUPS.map((group) => (
                <option value={group.label} key={group.label}>
                  {group.label}
                </option>
              ))}
            </select>
          </div>

          <div className="citizen-category-field">
            <label htmlFor="issue-category">2. What specifically is wrong?</label>
            <select
              id="issue-category"
              value={category}
              onChange={(event) => {
                setCategory(event.target.value);
                setSubmitError("");
                setSubmitMessage("");
              }}
              disabled={!issueGroup}
            >
              <option value="">
                {issueGroup ? "Select a specific issue" : "Select a category first"}
              </option>
              {selectedIssueGroup?.options.map((option) => (
                <option value={option} key={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          {category && (
            <div className="citizen-selected-category">
              <Check size={15} />
              {issueGroup} · {category}
            </div>
          )}
        </div>

        <div className="citizen-report-description">
          <label htmlFor="issue-description">3. Tell us what happened</label>
          <textarea
            id="issue-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={500}
            placeholder="Example: The streetlight has been off for three nights near the main road."
          />
          <span>{description.length}/500</span>
        </div>

        <div className="citizen-report-evidence-grid">
          <div className={`citizen-capture-card ${location ? "ready" : ""}`}>
            <div className="citizen-capture-top">
              <div className="citizen-capture-icon"><LocateFixed size={21} /></div>
              <div>
                <span className="citizen-section-label">4. REPORT LOCATION</span>
                <h3>{location ? "Location captured" : "Use your current location"}</h3>
              </div>
            </div>

            {location ? (
              <div className="citizen-location-data">
                <strong>{location.latitude}, {location.longitude}</strong>
                <span>Accuracy ±{location.accuracy || "—"} m</span>
              </div>
            ) : (
              <p>We use your device GPS to place the report at the actual issue location.</p>
            )}

            <button
              type="button"
              className="citizen-capture-btn"
              onClick={getLocation}
              disabled={locationLoading}
            >
              <LocateFixed size={17} />
              {locationLoading ? "Finding you..." : location ? "Refresh location" : "Use My Location"}
            </button>
          </div>

          <div className={`citizen-capture-card ${photo ? "ready" : ""}`}>
            <div className="citizen-capture-top">
              <div className="citizen-capture-icon photo"><Camera size={21} /></div>
              <div>
                <span className="citizen-section-label">5. ISSUE PHOTO</span>
                <h3>Capture evidence</h3>
              </div>
            </div>

            <label className="citizen-camera-dropzone">
              {photoPreview ? (
                <img src={photoPreview} alt="Selected civic issue" />
              ) : (
                <>
                  <Camera size={27} />
                  <strong>Take a photo</strong>
                  <span>Camera on mobile · image upload on desktop</span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhoto}
              />
            </label>

            <div className="citizen-photo-meta">
              <span><ImageIcon size={14} /> {photo ? photo.name : "No photo selected"}</span>
              {photo && (
                <button type="button" onClick={removePhoto}>Remove</button>
              )}
            </div>
          </div>
        </div>

        {location && photo && (
          <div className="citizen-geotag-notice">
            <MapPin size={18} />
            <div>
              <strong>Photo evidence is location-aware</strong>
              <span>
                The captured image is paired with your GPS coordinates in this report session.
                Photo-file persistence will use the project's future upload endpoint without changing the existing issue API.
              </span>
            </div>
          </div>
        )}

        {submitError && (
          <div className="citizen-report-message error">
            <AlertCircle size={17} />
            {submitError}
          </div>
        )}

        {submitMessage && (
          <div className="citizen-report-message success">
            <CheckCircle2 size={17} />
            {submitMessage}
          </div>
        )}

        <div className="citizen-report-actions">
          <button type="button" className="citizen-secondary-btn" onClick={resetForm}>
            Clear
          </button>
          <button type="submit" className="citizen-primary-btn" disabled={submitting}>
            <Send size={17} />
            {submitting ? "Submitting..." : "Submit Report"}
          </button>
        </div>
      </form>
    </section>
  );
}

function CitizenDashboard() {
  const [issue, setIssue] = useState(null);
  const [resolution, setResolution] = useState(null);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  const issueId = "1f322f6b-6212-4ca4-be9e-d1c9bb3ed3a4";

  useEffect(() => {
    fetchCitizenIssue();
  }, []);

  const fetchCitizenIssue = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await axios.get(`${API}/issues/citizen/${issueId}`);
      setIssue(response.data.issue || null);
      setResolution(response.data.resolution || null);
    } catch (requestError) {
      console.error("Failed to load citizen issue:", requestError);
      setError(requestError.response?.data?.message || "Failed to load your civic case.");
    } finally {
      setLoading(false);
    }
  };

  const confirmResolution = async () => {
    if (!issue || confirming) return;
    try {
      setConfirming(true);
      const response = await axios.post(
        `${API}/issues/${issue.id}/confirm-resolution`,
        { comment: "The issue has been resolved successfully." }
      );
      if (response.data.status === "ok") {
        setIssue(response.data.issue);
        alert("Resolution confirmed successfully.");
      }
    } catch (requestError) {
      console.error("Failed to confirm resolution:", requestError);
      alert(requestError.response?.data?.message || "Failed to confirm resolution");
    } finally {
      setConfirming(false);
    }
  };

  const closeIssue = async () => {
    if (!issue || issue.status !== "CITIZEN_CONFIRMED") return;
    try {
      setConfirming(true);
      const response = await axios.post(`${API}/issues/${issue.id}/close`);
      if (response.data.status === "ok") {
        setIssue(response.data.issue);
        alert("Issue closed successfully.");
      }
    } catch (requestError) {
      console.error("Failed to close issue:", requestError);
      alert(requestError.response?.data?.message || "Failed to close issue");
    } finally {
      setConfirming(false);
    }
  };

  const formatDistance = (meters) => {
    const distance = Number(meters);
    if (!Number.isFinite(distance)) return "N/A";
    if (distance >= 1000) return `${(distance / 1000).toFixed(2)} km`;
    return `${distance.toFixed(2)} m`;
  };

  const statusSteps = [
    { key: "REPORTED", label: "Submitted", detail: "Your issue was received by CivicPulse." },
    { key: "ROUTED", label: "Routed", detail: "The report was sent to the responsible department." },
    { key: "ASSIGNED", label: "Assigned", detail: "An officer was assigned to the case." },
    { key: "IN_PROGRESS", label: "In Progress", detail: "Field work has started." },
    { key: "RESOLUTION_SUBMITTED", label: "Resolution Submitted", detail: "The officer submitted resolution evidence." },
    { key: "LOCATION_VERIFIED", label: "Location Verified", detail: "CivicPulse checked the submitted GPS evidence." },
    { key: "CITIZEN_CONFIRMED", label: "Citizen Confirmed", detail: "You confirmed the reported issue was resolved." },
    { key: "CLOSED", label: "Closed", detail: "The civic case is complete." },
  ];

  const currentStep = issue ? statusSteps.findIndex((step) => step.key === issue.status) : -1;
  const currentStatus = issue ? statusSteps[currentStep] : null;
  const progress = currentStep >= 0 ? Math.round(((currentStep + 1) / statusSteps.length) * 100) : 0;

  const statusMap = {
    REPORTED: { label: "Report received", tone: "danger" },
    ROUTED: { label: "Routed to department", tone: "info" },
    ASSIGNED: { label: "Officer assigned", tone: "info" },
    IN_PROGRESS: { label: "Work in progress", tone: "warning" },
    RESOLUTION_SUBMITTED: { label: "Awaiting verification", tone: "purple" },
    LOCATION_VERIFIED: { label: "Ready for your confirmation", tone: "success" },
    CITIZEN_CONFIRMED: { label: "Confirmed by you", tone: "success" },
    CLOSED: { label: "Case closed", tone: "success" },
  };

  const statusInfo = statusMap[issue?.status] || { label: "Loading status", tone: "info" };

  return (
    <div className="citizen-dashboard">
      <aside className="citizen-sidebar">
        <div className="citizen-brand">
          <div className="citizen-brand-mark">CP</div>
          <div>
            <div className="citizen-brand-name">Civic<span>Pulse</span></div>
            <div className="citizen-brand-subtitle">Citizen Portal</div>
          </div>
        </div>

        <div className="citizen-sidebar-label">MY CIVIC SPACE</div>
        <nav className="citizen-nav">
          <button className="citizen-nav-item active" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
            <Home size={18} /> Dashboard
          </button>
          <button className="citizen-nav-item" onClick={() => document.getElementById("citizen-map")?.scrollIntoView({ behavior: "smooth" })}>
            <Map size={18} /> Live Map
          </button>
          <button className="citizen-nav-item report" onClick={() => document.getElementById("citizen-report")?.scrollIntoView({ behavior: "smooth" })}>
            <Send size={18} /> Report Issue
          </button>
          <button className="citizen-nav-item" onClick={() => document.getElementById("citizen-case")?.scrollIntoView({ behavior: "smooth" })}>
            <FileText size={18} /> My Report
          </button>
          <button className="citizen-nav-item" onClick={() => document.getElementById("citizen-timeline")?.scrollIntoView({ behavior: "smooth" })}>
            <Activity size={18} /> Progress
          </button>
          <button className="citizen-nav-item" onClick={() => document.getElementById("citizen-evidence")?.scrollIntoView({ behavior: "smooth" })}>
            <ShieldCheck size={18} /> Evidence
          </button>
        </nav>

        <div className="citizen-sidebar-bottom">
          <button className="citizen-logout" onClick={() => { window.location.href = "/"; }}>
            <LogOut size={18} /> Log Out
          </button>
        </div>
      </aside>

      <main className="citizen-main">
        <header className="citizen-topbar">
          <div>
            <span className="citizen-top-eyebrow">CIVIC CASE TRACKER</span>
            <h1>Track your report.</h1>
            <p>See what has happened, what is being verified, and what happens next.</p>
          </div>
          <div className="citizen-user-card">
            <div className="citizen-user-avatar">C</div>
            <div>
              <strong>Citizen Portal</strong>
              <span>Case tracking</span>
            </div>
            <span className="citizen-online-dot"><i /> Live</span>
          </div>
        </header>

        {loading ? (
          <div className="citizen-loading-grid">
            <div className="citizen-skeleton hero" />
            <div className="citizen-skeleton side" />
            <div className="citizen-skeleton wide" />
          </div>
        ) : error ? (
          <section className="citizen-error-card">
            <div className="citizen-error-icon"><AlertCircle size={22} /></div>
            <div>
              <span className="citizen-top-eyebrow">UNABLE TO LOAD CASE</span>
              <h2>We couldn't load your civic report.</h2>
              <p>{error}</p>
            </div>
            <button onClick={fetchCitizenIssue} className="citizen-primary-btn"><RefreshCw size={16} /> Try again</button>
          </section>
        ) : !issue ? (
          <section className="citizen-empty-card">
            <div className="citizen-empty-icon"><FileText size={24} /></div>
            <span className="citizen-top-eyebrow">NO CASE FOUND</span>
            <h2>Your civic report isn't available.</h2>
            <p>The requested case could not be loaded.</p>
            <button onClick={() => window.location.href = "/"} className="citizen-secondary-btn">Return home</button>
          </section>
        ) : (
          <>
            <section className="citizen-citizen-map-card" id="citizen-map">
              <div className="citizen-map-card-header">
                <div>
                  <span className="citizen-section-label">CIVICPULSE MAP</span>
                  <h2>Issues raised in your area</h2>
                  <p>See reported civic issues by location and track what is happening nearby.</p>
                </div>
                <span className="citizen-map-live"><i /> Live issue map</span>
              </div>
              <div className="citizen-map-frame">
                <CivicMap />
              </div>
            </section>

            <ReportIssueForm />

            <section className="citizen-overview-grid" id="citizen-case">
              <article className="citizen-case-card">
                <div className="citizen-card-topline">
                  <span className="citizen-section-label">MY REPORT</span>
                  <button className="citizen-refresh" onClick={fetchCitizenIssue} title="Refresh case"><RefreshCw size={16} /></button>
                </div>
                <div className="citizen-case-code-row">
                  <span className="citizen-case-code">{issue.issue_code}</span>
                  <span className={`citizen-status-pill ${statusInfo.tone}`}><i /> {statusInfo.label}</span>
                </div>
                <span className="citizen-category">{issue.category || "CIVIC ISSUE"}</span>
                <h2>{issue.description}</h2>
                <p className="citizen-case-location"><MapPin size={15} /> {issue.ward || "Ward not assigned"} · Priority {issue.priority || "MEDIUM"}</p>

                <div className="citizen-progress-box">
                  <div className="citizen-progress-header">
                    <div>
                      <span>CASE PROGRESS</span>
                      <strong>{progress}% complete</strong>
                    </div>
                    <strong>{Math.max(currentStep + 1, 0)} / {statusSteps.length}</strong>
                  </div>
                  <div className="citizen-progress-track"><div style={{ width: `${Math.max(progress, 3)}%` }} /></div>
                  <p>{currentStatus?.detail || "Your case is moving through the CivicPulse workflow."}</p>
                </div>
              </article>

              <article className="citizen-status-card">
                <div className="citizen-status-card-icon"><Activity size={22} /></div>
                <span className="citizen-section-label">CURRENT MILESTONE</span>
                <h2>{currentStatus?.label || issue.status}</h2>
                <p>{currentStatus?.detail || "Case in progress."}</p>
                <div className="citizen-next-step">
                  <span>NEXT STEP</span>
                  <strong>{statusSteps[currentStep + 1]?.label || "Case complete"}</strong>
                  <ChevronRight size={17} />
                </div>
              </article>
            </section>

            <section className="citizen-journey-card" id="citizen-timeline">
              <div className="citizen-section-heading">
                <div>
                  <span className="citizen-section-label">CIVICPULSE WORKFLOW</span>
                  <h2>Your report's journey</h2>
                  <p>Every milestone is recorded so you can follow the resolution from submission to closure.</p>
                </div>
                <span className="citizen-trace-badge"><CheckCircle2 size={15} /> Traceable case</span>
              </div>

              <div className="citizen-stepper">
                {statusSteps.map((step, index) => {
                  const completed = index <= currentStep;
                  const active = index === currentStep;
                  return (
                    <div className={`citizen-step ${completed ? "completed" : ""} ${active ? "active" : ""}`} key={step.key}>
                      <div className="citizen-step-node">{completed ? <CheckCircle2 size={17} /> : index + 1}</div>
                      {index < statusSteps.length - 1 && <div className="citizen-step-line" />}
                      <div className="citizen-step-copy">
                        <strong>{step.label}</strong>
                        <span>{step.detail}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="citizen-evidence-layout" id="citizen-evidence">
              <article className="citizen-evidence-card original">
                <div className="citizen-evidence-icon blue"><MapPin size={20} /></div>
                <span className="citizen-section-label">ORIGINAL REPORT</span>
                <h3>Where you reported it</h3>
                <div className="citizen-coordinate">{issue.latitude}, {issue.longitude}</div>
                <div className="citizen-evidence-footer">
                  <span>Reported</span>
                  <strong>{issue.created_at ? new Date(issue.created_at).toLocaleString() : "N/A"}</strong>
                </div>
              </article>

              <article className={`citizen-evidence-card ${resolution?.location_status === "VERIFIED" ? "verified" : "pending"}`}>
                <div className={`citizen-evidence-icon ${resolution?.location_status === "VERIFIED" ? "green" : "amber"}`}><ShieldCheck size={20} /></div>
                <span className="citizen-section-label">RESOLUTION EVIDENCE</span>
                <h3>{resolution ? "Officer's submitted location" : "Waiting for field evidence"}</h3>
                {resolution ? (
                  <>
                    <div className="citizen-coordinate">{resolution.latitude}, {resolution.longitude}</div>
                    <div className="citizen-evidence-stats">
                      <div><span>Distance</span><strong>{formatDistance(resolution.distance_from_report_meters)}</strong></div>
                      <div><span>Verification</span><strong>{resolution.location_status}</strong></div>
                    </div>
                  </>
                ) : (
                  <p>The officer's GPS evidence will appear here once a resolution is submitted.</p>
                )}
              </article>

              <article className="citizen-evidence-card route-card">
                <div className="citizen-evidence-icon purple"><Route size={20} /></div>
                <span className="citizen-section-label">CASE TRACE</span>
                <h3>Built for accountability</h3>
                <p>Your report, field activity, GPS evidence, verification and confirmation remain connected throughout the case lifecycle.</p>
                <div className="citizen-trace-mini"><CheckCircle2 size={16} /> Evidence-backed workflow</div>
              </article>
            </section>

            {resolution?.location_status === "VERIFIED" && (
              <section className="citizen-verified-banner">
                <div className="citizen-verified-mark"><CheckCircle2 size={22} /></div>
                <div>
                  <span className="citizen-section-label">LOCATION VERIFIED</span>
                  <h3>CivicPulse verified the officer's resolution location.</h3>
                  <p>The submitted GPS location was checked against the original report. You can now confirm whether the issue is actually resolved.</p>
                </div>
              </section>
            )}

            {issue.status === "LOCATION_VERIFIED" && (
              <section className="citizen-action-card">
                <div>
                  <span className="citizen-section-label">ACTION REQUIRED</span>
                  <h2>Is the issue actually resolved?</h2>
                  <p>Review the resolution and confirm the fix so the case can move toward closure.</p>
                </div>
                <button onClick={confirmResolution} disabled={confirming} className="citizen-primary-btn">
                  <CheckCircle2 size={17} /> {confirming ? "Confirming..." : "Confirm Resolution"}
                </button>
              </section>
            )}

            {issue.status === "CITIZEN_CONFIRMED" && (
              <section className="citizen-action-card confirmed">
                <div>
                  <span className="citizen-section-label">CONFIRMATION RECEIVED</span>
                  <h2>Your confirmation is recorded.</h2>
                  <p>Close the case when you're ready to complete the CivicPulse lifecycle.</p>
                </div>
                <button onClick={closeIssue} disabled={confirming} className="citizen-primary-btn">
                  <CheckCircle2 size={17} /> {confirming ? "Closing..." : "Close Issue"}
                </button>
              </section>
            )}

            {issue.status === "CLOSED" && (
              <section className="citizen-complete-card">
                <div className="citizen-complete-icon"><CheckCircle2 size={28} /></div>
                <div>
                  <span className="citizen-section-label">CASE COMPLETE</span>
                  <h2>Issue resolved, verified and closed.</h2>
                  <p>This report completed the full CivicPulse journey from citizen submission to field resolution and confirmation.</p>
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

/* =========================================================
   ADMIN DASHBOARD
   ========================================================= */

function AdminDashboard() {
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checkingId, setCheckingId] = useState(null);

  useEffect(() => {
    fetchVerificationQueue();
  }, []);

  const fetchVerificationQueue = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${API}/issues/admin/verification`);
      setQueue(response.data.resolutions || []);
    } catch (error) {
      console.error("Failed to load verification queue:", error);
      alert(error.response?.data?.message || "Failed to load verification queue");
    } finally {
      setLoading(false);
    }
  };

  const verifyLocation = async (issueId) => {
    if (checkingId) return;

    try {
      setCheckingId(issueId);
      const response = await axios.post(`${API}/issues/${issueId}/verify-location`);

      if (response.data.status === "ok") {
        const result = response.data;
        if (result.verified) {
          alert(`Location verified successfully.\n\nDistance: ${result.distance_meters} m`);
        } else {
          alert(`Location flagged for review.\n\nDistance: ${result.distance_meters} m`);
        }
        await fetchVerificationQueue();
      }
    } catch (error) {
      console.error("Failed to verify location:", error);
      alert(error.response?.data?.message || "Failed to verify location");
    } finally {
      setCheckingId(null);
    }
  };

  const formatDistance = (meters) => {
    const distance = Number(meters);
    if (!Number.isFinite(distance)) return "N/A";
    if (distance >= 1000) return `${(distance / 1000).toFixed(2)} km`;
    return `${distance.toFixed(2)} m`;
  };

  const flaggedCount = queue.filter(
    (item) => item.resolution?.location_status === "FLAGGED"
  ).length;
  const pendingCount = queue.filter(
    (item) => item.resolution?.location_status === "PENDING"
  ).length;

  return (
    <div style={styles.app}>
      <header style={styles.header}>
        <div style={styles.brandRow}>
          <div style={styles.brandMark}>CP</div>
          <div>
            <h1 style={styles.title}>CivicPulse</h1>
            <p style={styles.subtitle}>Admin · Evidence Verification</p>
          </div>
        </div>

        <div style={styles.adminIdentity}>
          <div style={styles.adminIdentityIcon}>A</div>
          <div>
            <strong>System Administrator</strong>
            <p style={styles.small}>Verification workspace</p>
          </div>
        </div>
      </header>

      <main style={styles.main}>
        <section style={styles.adminHero}>
          <div>
            <span style={styles.eyebrow}>RESOLUTION CONTROL</span>
            <h2 style={styles.adminHeroTitle}>Verify the evidence. Then close the case.</h2>
            <p style={styles.adminHeroCopy}>
              CivicPulse checks the officer's submitted resolution location against the original report before the workflow can move forward.
            </p>
          </div>
          <button onClick={fetchVerificationQueue} style={styles.refresh}>
            ↻ Refresh queue
          </button>
        </section>

        <section style={styles.verificationPrinciple}>
          <div style={styles.principleIcon}>✓</div>
          <div>
            <strong>Location evidence is a verification signal, not a blind acceptance.</strong>
            <p>Review the reported point, resolution point, distance and submission time before approving the field evidence.</p>
          </div>
          <span style={styles.radiusBadge}>Configured radius · 50 m</span>
        </section>

        <div style={styles.adminKpiGrid}>
          <div style={styles.adminKpiCard}>
            <span style={styles.kpiLabel}>Awaiting review</span>
            <strong style={styles.adminKpiValue}>{queue.length}</strong>
            <span style={styles.kpiHint}>Resolution evidence</span>
          </div>
          <div style={styles.adminKpiCard}>
            <span style={styles.kpiLabel}>Pending</span>
            <strong style={styles.adminKpiValue}>{pendingCount}</strong>
            <span style={styles.kpiHint}>Not yet evaluated</span>
          </div>
          <div style={styles.adminKpiCardDanger}>
            <span style={styles.kpiLabel}>Flagged</span>
            <strong style={styles.adminKpiValue}>{flaggedCount}</strong>
            <span style={styles.kpiHint}>Outside configured radius</span>
          </div>
        </div>

        <div style={styles.sectionHeaderRow}>
          <div>
            <h2 style={{ margin: 0 }}>Verification Queue</h2>
            <p style={styles.muted}>Review location evidence submitted by field officers.</p>
          </div>
          <span style={styles.caseCount}>{queue.length} item{queue.length === 1 ? "" : "s"}</span>
        </div>

        {loading ? (
          <div style={styles.empty}>
            <div style={styles.loadingPulse}>Loading verification evidence…</div>
          </div>
        ) : queue.length === 0 ? (
          <div style={styles.empty}>
            <div style={styles.emptyIcon}>✓</div>
            <h3>Verification queue is clear</h3>
            <p>New resolution evidence will appear here when field officers submit a case.</p>
          </div>
        ) : (
          <div style={styles.adminGrid}>
            {queue.map(({ resolution, issue }) => {
              const flagged = resolution.location_status === "FLAGGED";
              const distance = Number(resolution.distance_from_report_meters);

              return (
                <article key={resolution.id} style={styles.adminCardPolished}>
                  <div style={styles.adminCardTopLine}>
                    <div>
                      <span style={styles.issueCode}>{issue?.issue_code || "Unknown Issue"}</span>
                      <span style={styles.adminCategory}>{issue?.category || "Unknown Category"}</span>
                    </div>
                    <span style={flagged ? styles.flaggedStatus : styles.pendingStatus}>
                      {flagged ? "FLAGGED" : "PENDING REVIEW"}
                    </span>
                  </div>

                  <div style={styles.adminIssueHeader}>
                    <div>
                      <h2 style={styles.adminIssueTitle}>{issue?.category || "Unknown Category"}</h2>
                      <p style={styles.description}>{issue?.description || "No description available"}</p>
                    </div>
                    <div style={styles.priorityBadge}>{issue?.priority || "N/A"}</div>
                  </div>

                  <div style={styles.locationComparison}>
                    <div style={styles.locationColumn}>
                      <span style={styles.locationEyebrow}>01 · REPORTED</span>
                      <div style={styles.coordinateStrong}>📍 {issue?.latitude}, {issue?.longitude}</div>
                      <span style={styles.locationCaption}>Original citizen report</span>
                    </div>

                    <div style={styles.distanceConnector}>
                      <span>↕</span>
                      <strong>{formatDistance(distance)}</strong>
                      <small>between points</small>
                    </div>

                    <div style={styles.locationColumn}>
                      <span style={styles.locationEyebrow}>02 · RESOLUTION</span>
                      <div style={styles.coordinateStrong}>📍 {resolution.latitude}, {resolution.longitude}</div>
                      <span style={styles.locationCaption}>Officer-submitted location</span>
                    </div>
                  </div>

                  <div style={flagged ? styles.evidenceWarning : styles.evidenceNeutral}>
                    <span style={styles.evidenceSignal}>{flagged ? "!" : "i"}</span>
                    <div>
                      <strong>
                        {flagged
                          ? "Resolution is outside the configured verification radius."
                          : "Resolution evidence is ready for verification."}
                      </strong>
                      <p>
                        GPS distance is used as supporting evidence. Review the case context before approving it.
                      </p>
                    </div>
                  </div>

                  <div style={styles.adminMetaGrid}>
                    <div>
                      <span style={styles.label}>Ward</span>
                      <strong>{issue?.ward || "N/A"}</strong>
                    </div>
                    <div>
                      <span style={styles.label}>Submitted</span>
                      <strong>{resolution.submitted_at ? new Date(resolution.submitted_at).toLocaleString() : "N/A"}</strong>
                    </div>
                    <div>
                      <span style={styles.label}>Evidence state</span>
                      <strong>{resolution.location_status}</strong>
                    </div>
                  </div>

                  <button
                    onClick={() => verifyLocation(resolution.issue_id)}
                    disabled={checkingId === resolution.issue_id}
                    style={{
                      ...styles.verifyButton,
                      opacity: checkingId === resolution.issue_id ? 0.7 : 1,
                      cursor: checkingId === resolution.issue_id ? "not-allowed" : "pointer",
                    }}
                  >
                    {checkingId === resolution.issue_id
                      ? "Checking evidence…"
                      : "Run location verification →"}
                  </button>
                </article>
              );
            })}
          </div>
        )}

        <div style={styles.navigationBox}>
          <span>Continue the workflow:</span>
          <div style={styles.navigationActions}>
            <button onClick={() => { window.location.href = "/officer"; }} style={styles.linkButton}>
              Officer Dashboard →
            </button>
            <button onClick={() => { window.location.href = "/citizen"; }} style={styles.linkButton}>
              Citizen Dashboard →
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

/* =========================================================
   STYLES
   ========================================================= */

const citizenStyles = {
  pageIntro: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: "24px",
    marginBottom: "24px",
  },
  eyebrow: {
    display: "block",
    color: "#2563eb",
    fontSize: "10px",
    fontWeight: 800,
    letterSpacing: "0.1em",
    textTransform: "uppercase",
    marginBottom: "7px",
  },
  pageTitle: {
    margin: 0,
    color: "#0f172a",
    fontSize: "clamp(25px, 4vw, 38px)",
    lineHeight: 1.08,
    letterSpacing: "-1.2px",
    maxWidth: "720px",
  },
  pageSubtitle: {
    margin: "10px 0 0",
    color: "#64748b",
    fontSize: "14px",
    lineHeight: 1.6,
    maxWidth: "650px",
  },
  loadingCard: {
    background: "white",
    border: "1px solid #e2e8f0",
    borderRadius: "22px",
    padding: "28px",
  },
  loadingBar: {
    height: "14px",
    borderRadius: "999px",
    background: "#e2e8f0",
    marginBottom: "12px",
  },
  caseShell: {
    background: "white",
    border: "1px solid #e2e8f0",
    borderRadius: "24px",
    padding: "clamp(20px, 4vw, 34px)",
    boxShadow: "0 18px 45px rgba(15,23,42,0.07)",
  },
  caseHeader: {
    display: "flex",
    justifyContent: "space-between",
    gap: "24px",
    alignItems: "flex-start",
    paddingBottom: "24px",
    borderBottom: "1px solid #eef2f7",
  },
  caseMetaRow: {
    display: "flex",
    alignItems: "center",
    gap: "9px",
    flexWrap: "wrap",
  },
  categoryLabel: {
    color: "#64748b",
    fontSize: "11px",
    fontWeight: 800,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
  },
  caseTitle: {
    margin: "13px 0 7px",
    color: "#0f172a",
    fontSize: "clamp(20px, 3vw, 28px)",
    lineHeight: 1.2,
    letterSpacing: "-0.5px",
    maxWidth: "760px",
  },
  caseSubline: {
    margin: 0,
    color: "#64748b",
    fontSize: "13px",
  },
  statusHero: {
    minWidth: "190px",
    padding: "15px 16px",
    border: "1px solid",
    borderRadius: "16px",
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
  statusHeroLabel: {
    fontSize: "9px",
    fontWeight: 800,
    letterSpacing: "0.09em",
    opacity: 0.75,
  },
  progressSummary: {
    display: "grid",
    gridTemplateColumns: "180px 1fr",
    gap: "18px",
    alignItems: "center",
    padding: "20px 0 8px",
  },
  summaryLabel: {
    display: "block",
    color: "#94a3b8",
    fontSize: "9px",
    fontWeight: 800,
    letterSpacing: "0.09em",
    marginBottom: "5px",
  },
  progressTrack: {
    height: "9px",
    background: "#e2e8f0",
    borderRadius: "999px",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    background: "linear-gradient(90deg, #2563eb, #0f766e)",
    borderRadius: "999px",
    transition: "width 300ms ease",
  },
  section: {
    marginTop: "24px",
    paddingTop: "24px",
    borderTop: "1px solid #eef2f7",
  },
  sectionHeader: {
    display: "flex",
    justifyContent: "space-between",
    gap: "18px",
    alignItems: "flex-end",
    marginBottom: "18px",
  },
  sectionTitle: {
    margin: 0,
    color: "#0f172a",
    fontSize: "19px",
    letterSpacing: "-0.3px",
  },
  sectionHint: {
    color: "#94a3b8",
    fontSize: "11px",
    fontWeight: 700,
  },
  verticalTimeline: {
    display: "flex",
    flexDirection: "column",
  },
  timelineRow: {
    display: "grid",
    gridTemplateColumns: "40px 1fr",
    gap: "12px",
    minHeight: "70px",
  },
  timelineRail: {
    position: "relative",
    display: "flex",
    justifyContent: "center",
  },
  timelineNode: {
    position: "relative",
    zIndex: 2,
    width: "28px",
    height: "28px",
    marginTop: "4px",
    border: "3px solid",
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "10px",
    fontWeight: 900,
    flexShrink: 0,
    transition: "box-shadow 200ms ease",
  },
  timelineLine: {
    position: "absolute",
    top: "32px",
    bottom: 0,
    width: "2px",
  },
  timelineContent: {
    minHeight: "58px",
    padding: "12px 14px",
    marginBottom: "10px",
    border: "1px solid",
    borderRadius: "14px",
    display: "flex",
    justifyContent: "space-between",
    gap: "14px",
    alignItems: "center",
  },
  nowBadge: {
    flexShrink: 0,
    padding: "5px 8px",
    borderRadius: "999px",
    background: "#dbeafe",
    color: "#1d4ed8",
    fontSize: "9px",
    fontWeight: 900,
    letterSpacing: "0.06em",
  },
  evidenceGridSection: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "14px",
    marginTop: "24px",
  },
  evidenceCard: {
    padding: "19px",
    background: "#f8fafc",
    border: "1px solid #e2e8f0",
    borderRadius: "18px",
  },
  evidenceTitle: {
    margin: "0 0 16px",
    fontSize: "16px",
    color: "#0f172a",
  },
  coordinateLarge: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "12px",
    background: "white",
    border: "1px solid #e2e8f0",
    borderRadius: "12px",
    color: "#0f172a",
    fontSize: "12px",
    overflowWrap: "anywhere",
  },
  evidenceMeta: {
    display: "flex",
    justifyContent: "space-between",
    gap: "12px",
    marginTop: "12px",
    color: "#64748b",
    fontSize: "10px",
  },
  evidenceMetrics: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "10px",
    marginTop: "12px",
  },
  evidenceCopy: {
    margin: 0,
    color: "#64748b",
    fontSize: "13px",
    lineHeight: 1.6,
  },
  verifiedBanner: {
    display: "flex",
    alignItems: "flex-start",
    gap: "12px",
    marginTop: "16px",
    padding: "16px",
    background: "#f0fdf4",
    border: "1px solid #bbf7d0",
    borderRadius: "16px",
    color: "#166534",
  },
  verifiedIcon: {
    width: "32px",
    height: "32px",
    flex: "0 0 32px",
    borderRadius: "10px",
    background: "#16a34a",
    color: "white",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 900,
  },
  actionPanel: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "20px",
    marginTop: "18px",
    padding: "20px",
    background: "#eff6ff",
    border: "1px solid #bfdbfe",
    borderRadius: "18px",
  },
  closedHero: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    marginTop: "18px",
    padding: "20px",
    background: "linear-gradient(135deg, #f0fdf4, #ecfdf5)",
    border: "1px solid #bbf7d0",
    borderRadius: "18px",
    color: "#166534",
  },
  closedIcon: {
    width: "42px",
    height: "42px",
    flex: "0 0 42px",
    borderRadius: "13px",
    background: "#16a34a",
    color: "white",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 900,
    fontSize: "18px",
  },
};

const styles = {
  app: {
    minHeight: "100vh",
    background: "#f6f8fb",
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    color: "#0f172a",
  },

  header: {
    background: "linear-gradient(135deg, #0b1220 0%, #111c34 55%, #172554 100%)",
    color: "white",
    padding: "24px clamp(22px, 5vw, 64px)",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "24px",
    borderBottom: "1px solid rgba(255,255,255,0.08)",
    boxShadow: "0 8px 30px rgba(15,23,42,0.16)",
  },

  title: {
    margin: 0,
    fontSize: "30px",
    lineHeight: 1,
    letterSpacing: "-0.8px",
    fontWeight: 800,
  },

  subtitle: {
    margin: "8px 0 0",
    color: "#a7b4c9",
    fontSize: "13px",
    fontWeight: 500,
    letterSpacing: "0.2px",
  },

  brandRow: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
  },

  brandMark: {
    width: "34px",
    height: "34px",
    borderRadius: "10px",
    background: "linear-gradient(135deg, #60a5fa, #2563eb)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "11px",
    fontWeight: 900,
    letterSpacing: "0.5px",
    boxShadow: "0 8px 20px rgba(37,99,235,0.3)",
  },

  heroIntro: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: "24px",
    marginBottom: "24px",
  },

  eyebrow: {
    display: "block",
    color: "#2563eb",
    fontSize: "10px",
    fontWeight: 900,
    letterSpacing: "1.1px",
    textTransform: "uppercase",
    marginBottom: "7px",
  },

  dashboardHeading: {
    margin: 0,
    fontSize: "clamp(26px, 4vw, 36px)",
    lineHeight: 1.08,
    letterSpacing: "-1px",
    maxWidth: "700px",
  },

  heroCopy: {
    margin: "10px 0 0",
    color: "#64748b",
    lineHeight: 1.65,
    maxWidth: "720px",
    fontSize: "14px",
  },

kpiGrid: {
  display: "grid",
  gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
  gap: "14px",
  marginBottom: "22px",
},

kpiCard: {
  position: "relative",
  minHeight: "124px",
  display: "flex",
  flexDirection: "column",
  justifyContent: "space-between",
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: "16px",
  padding: "17px 18px",
  boxShadow: "0 4px 18px rgba(15, 23, 42, 0.045)",
  transition: "box-shadow 160ms ease, transform 160ms ease",
},

kpiLabel: {
  display: "block",
  color: "#64748b",
  fontSize: "10px",
  fontWeight: 800,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
  marginBottom: "10px",
},

kpiValue: {
  display: "block",
  color: "#0f172a",
  fontSize: "30px",
  lineHeight: 1,
  fontWeight: 750,
  letterSpacing: "-0.8px",
},

kpiHint: {
  display: "block",
  marginTop: "10px",
  color: "#94a3b8",
  fontSize: "11px",
  fontWeight: 500,
},

  workflowPanel: {
    background: "linear-gradient(135deg, #ffffff 0%, #f8fbff 100%)",
    border: "1px solid #dfe8f5",
    borderRadius: "17px",
    padding: "21px",
    marginBottom: "28px",
    boxShadow: "0 8px 25px rgba(15,23,42,0.045)",
  },

  workflowHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "18px",
    marginBottom: "20px",
  },

  workflowTitle: {
    margin: 0,
    fontSize: "19px",
    letterSpacing: "-0.2px",
  },

  workflowCaption: {
    color: "#64748b",
    fontSize: "10px",
    fontWeight: 800,
    letterSpacing: "0.6px",
    paddingTop: "4px",
    textAlign: "right",
  },

  workflowTrack: {
    display: "grid",
    gridTemplateColumns: "repeat(6, minmax(0, 1fr))",
    gap: "8px",
  },

  workflowItem: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: "9px",
    minWidth: 0,
    color: "#0f172a",
    fontSize: "12px",
  },

  workflowNumber: {
    width: "29px",
    height: "29px",
    flex: "0 0 auto",
    borderRadius: "9px",
    background: "#eff6ff",
    border: "1px solid #dbeafe",
    color: "#2563eb",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "10px",
    fontWeight: 900,
  },

  workflowArrow: {
    color: "#cbd5e1",
    marginLeft: "auto",
    fontSize: "14px",
  },

  sectionHeaderRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: "16px",
    marginBottom: "17px",
  },

  caseCount: {
    background: "#f1f5f9",
    color: "#475569",
    border: "1px solid #e2e8f0",
    padding: "7px 10px",
    borderRadius: "999px",
    fontSize: "11px",
    fontWeight: 800,
  },

  issueCardTitleRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: "15px",
    alignItems: "flex-start",
  },

  issuePriority: {
    flex: "0 0 auto",
    background: "#f8fafc",
    color: "#475569",
    border: "1px solid #e2e8f0",
    borderRadius: "8px",
    padding: "5px 7px",
    fontSize: "9px",
    fontWeight: 900,
    letterSpacing: "0.5px",
  },

  locationVerifiedHint: {
    color: "#94a3b8",
    fontSize: "10px",
  },

  detailHero: {
    display: "flex",
    justifyContent: "space-between",
    gap: "22px",
    alignItems: "flex-start",
  },

  detailHeroBadge: {
    minWidth: "105px",
    padding: "12px 14px",
    borderRadius: "12px",
    background: "#f8fafc",
    border: "1px solid #e2e8f0",
  },

  workflowStep: {
    color: "#2563eb",
    background: "#eff6ff",
    border: "1px solid #dbeafe",
    borderRadius: "999px",
    padding: "6px 9px",
    fontSize: "9px",
    fontWeight: 900,
    letterSpacing: "0.5px",
  },

  workflowMiniTrack: {
    display: "grid",
    gridTemplateColumns: "repeat(6, minmax(0, 1fr))",
    gap: "8px",
  },

  workflowMiniItem: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "6px",
    textAlign: "center",
    fontSize: "10px",
    fontWeight: 700,
  },

  workflowDot: {
    width: "27px",
    height: "27px",
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "10px",
    fontWeight: 900,
  },

  primaryLargeButton: {
    width: "100%",
    padding: "14px 16px",
    border: "none",
    borderRadius: "11px",
    background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
    color: "white",
    cursor: "pointer",
    fontWeight: 800,
    boxShadow: "0 8px 20px rgba(37,99,235,0.2)",
  },

  detailLocationText: {
    display: "block",
    color: "#64748b",
    marginTop: "3px",
    fontSize: "12px",
  },

  evidenceIcon: {
    width: "30px",
    height: "30px",
    borderRadius: "9px",
    background: "#eff6ff",
    color: "#2563eb",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flex: "0 0 auto",
    fontWeight: 900,
  },


  officer: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "8px 12px 8px 8px",
    border: "1px solid rgba(255,255,255,0.1)",
    background: "rgba(255,255,255,0.06)",
    borderRadius: "14px",
    backdropFilter: "blur(8px)",
  },

  avatar: {
    width: "42px",
    height: "42px",
    borderRadius: "12px",
    background: "linear-gradient(135deg, #3b82f6, #2563eb)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 800,
    boxShadow: "0 6px 18px rgba(37,99,235,0.3)",
  },

  citizenBadge: {
    background: "rgba(34,197,94,0.14)",
    color: "#86efac",
    padding: "8px 12px",
    borderRadius: "999px",
    border: "1px solid rgba(134,239,172,0.22)",
    fontSize: "11px",
    fontWeight: 800,
    letterSpacing: "0.8px",
  },

  adminBadge: {
    background: "rgba(167,139,250,0.14)",
    color: "#c4b5fd",
    padding: "8px 12px",
    borderRadius: "999px",
    border: "1px solid rgba(196,181,253,0.22)",
    fontSize: "11px",
    fontWeight: 800,
    letterSpacing: "0.8px",
  },

  small: {
    margin: "3px 0 0",
    color: "#9aa9bf",
    fontSize: "12px",
  },

  main: {
    padding: "36px clamp(20px, 5vw, 64px) 52px",
    maxWidth: "1280px",
    margin: "auto",
  },

  topRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: "24px",
    gap: "20px",
  },

  muted: {
    color: "#64748b",
    lineHeight: 1.6,
  },

  refresh: {
    padding: "10px 16px",
    border: "1px solid #dbe3ef",
    borderRadius: "10px",
    background: "white",
    color: "#1e293b",
    cursor: "pointer",
    fontWeight: 700,
    boxShadow: "0 2px 8px rgba(15,23,42,0.05)",
  },

  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
    gap: "18px",
  },

  adminGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(390px, 1fr))",
    gap: "20px",
  },

  card: {
    background: "rgba(255,255,255,0.96)",
    border: "1px solid #e5eaf1",
    borderRadius: "16px",
    padding: "22px",
    boxShadow: "0 8px 24px rgba(15,23,42,0.06)",
  },

  adminCard: {
    background: "rgba(255,255,255,0.98)",
    border: "1px solid #e5eaf1",
    borderRadius: "16px",
    padding: "24px",
    boxShadow: "0 8px 24px rgba(15,23,42,0.06)",
  },

  cardTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "16px",
    gap: "10px",
  },

  issueCode: {
    fontWeight: 800,
    color: "#2563eb",
    fontSize: "12px",
    letterSpacing: "0.4px",
    background: "#eff6ff",
    border: "1px solid #dbeafe",
    padding: "6px 9px",
    borderRadius: "8px",
  },

  status: {
    background: "#eff6ff",
    color: "#1d4ed8",
    padding: "6px 10px",
    borderRadius: "999px",
    fontSize: "10px",
    fontWeight: 800,
    letterSpacing: "0.5px",
    border: "1px solid #dbeafe",
  },

  flaggedStatus: {
    background: "#fff1f2",
    color: "#be123c",
    padding: "6px 10px",
    borderRadius: "999px",
    fontSize: "10px",
    fontWeight: 800,
    letterSpacing: "0.5px",
    border: "1px solid #fecdd3",
  },

  pendingStatus: {
    background: "#fffbeb",
    color: "#a16207",
    padding: "6px 10px",
    borderRadius: "999px",
    fontSize: "10px",
    fontWeight: 800,
    letterSpacing: "0.5px",
    border: "1px solid #fde68a",
  },

  description: {
    color: "#475569",
    lineHeight: 1.65,
    fontSize: "14px",
  },

  info: {
    display: "flex",
    gap: "28px",
    margin: "20px 0",
    flexWrap: "wrap",
  },

  label: {
    display: "block",
    color: "#94a3b8",
    fontSize: "10px",
    marginBottom: "5px",
    fontWeight: 800,
    letterSpacing: "0.7px",
    textTransform: "uppercase",
  },

  location: {
    background: "#f8fafc",
    padding: "11px 12px",
    border: "1px solid #e8edf3",
    borderRadius: "10px",
    fontSize: "12px",
    color: "#475569",
    marginBottom: "15px",
  },

  action: {
    width: "100%",
    padding: "11px 14px",
    border: "1px solid #dbe3ef",
    borderRadius: "10px",
    background: "#0f172a",
    color: "white",
    cursor: "pointer",
    fontWeight: 700,
  },

  empty: {
    background: "white",
    border: "1px dashed #d8e0ea",
    padding: "54px 30px",
    textAlign: "center",
    borderRadius: "16px",
    color: "#64748b",
  },

  backButton: {
    border: "none",
    background: "transparent",
    color: "#2563eb",
    fontSize: "13px",
    fontWeight: 700,
    cursor: "pointer",
    marginBottom: "18px",
    padding: "0",
  },

  detailsCard: {
    background: "white",
    border: "1px solid #e5eaf1",
    borderRadius: "18px",
    padding: "clamp(22px, 4vw, 34px)",
    boxShadow: "0 12px 32px rgba(15,23,42,0.07)",
  },

  detailsTitle: {
    marginTop: "12px",
    marginBottom: "10px",
    textTransform: "capitalize",
    fontSize: "26px",
    letterSpacing: "-0.5px",
  },

  detailsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: "18px",
    margin: "28px 0",
    padding: "20px",
    background: "#f8fafc",
    border: "1px solid #e8edf3",
    borderRadius: "14px",
  },

  detailLocation: {
    background: "#f8fafc",
    padding: "15px",
    border: "1px solid #e8edf3",
    borderRadius: "10px",
    color: "#475569",
    lineHeight: 1.7,
    marginBottom: "20px",
  },

  startButton: {
    width: "100%",
    padding: "13px",
    border: "none",
    borderRadius: "11px",
    background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
    color: "white",
    fontSize: "14px",
    fontWeight: 800,
    cursor: "pointer",
    boxShadow: "0 8px 18px rgba(37,99,235,0.2)",
  },

  resolveButton: {
    width: "100%",
    padding: "13px",
    border: "none",
    borderRadius: "11px",
    background: "linear-gradient(135deg, #16a34a, #15803d)",
    color: "white",
    fontSize: "14px",
    fontWeight: 800,
    cursor: "pointer",
    boxShadow: "0 8px 18px rgba(22,163,74,0.18)",
  },

  successBox: {
    background: "#f0fdf4",
    color: "#166534",
    padding: "15px 16px",
    borderRadius: "11px",
    border: "1px solid #bbf7d0",
    lineHeight: 1.55,
  },

  adminIssueTitle: {
    margin: "10px 0",
    textTransform: "capitalize",
    fontSize: "21px",
    letterSpacing: "-0.3px",
  },

  evidenceSection: {
    marginTop: "18px",
  },

  sectionTitle: {
    margin: "0 0 8px",
    fontSize: "11px",
    color: "#64748b",
    fontWeight: 800,
    letterSpacing: "0.6px",
    textTransform: "uppercase",
  },

  coordinateBox: {
    background: "#f8fafc",
    border: "1px solid #e8edf3",
    borderRadius: "10px",
    padding: "12px",
    fontSize: "12px",
    color: "#334155",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  },

  evidenceGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
    gap: "12px",
    marginTop: "20px",
  },

  warningBox: {
    marginTop: "20px",
    padding: "13px 14px",
    borderRadius: "11px",
    background: "#fff7ed",
    border: "1px solid #fed7aa",
    color: "#9a3412",
    fontSize: "12px",
    lineHeight: 1.55,
  },

  verifyButton: {
    width: "100%",
    padding: "13px",
    marginTop: "20px",
    border: "none",
    borderRadius: "11px",
    background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
    color: "white",
    fontSize: "14px",
    fontWeight: 800,
    cursor: "pointer",
    boxShadow: "0 8px 18px rgba(124,58,237,0.18)",
  },

  navigationBox: {
    marginTop: "26px",
    padding: "16px 18px",
    background: "white",
    border: "1px solid #e5eaf1",
    borderRadius: "13px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "15px",
    color: "#64748b",
    fontSize: "13px",
  },

  citizenCard: {
    background: "white",
    border: "1px solid #e5eaf1",
    borderRadius: "18px",
    padding: "clamp(22px, 4vw, 34px)",
    boxShadow: "0 12px 32px rgba(15,23,42,0.07)",
  },

  timelineSection: {
    margin: "30px 0",
  },

  sectionHeading: {
    margin: "0 0 14px",
    color: "#1e293b",
    fontSize: "16px",
    letterSpacing: "-0.2px",
  },

  timeline: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
    gap: "10px",
  },

  timelineItem: {
    display: "flex",
    alignItems: "center",
    gap: "9px",
    minHeight: "46px",
    padding: "8px 10px",
    background: "#f8fafc",
    border: "1px solid #e8edf3",
    borderRadius: "10px",
  },

  timelineDot: {
    width: "26px",
    height: "26px",
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "white",
    fontSize: "11px",
    fontWeight: 800,
    flexShrink: 0,
  },

  timelineLabel: {
    fontSize: "11px",
    lineHeight: 1.3,
    color: "#334155",
    fontWeight: 700,
  },

  resolutionPanel: {
    marginTop: "28px",
    padding: "20px",
    background: "#f8fafc",
    borderRadius: "13px",
    border: "1px solid #e2e8f0",
  },

  confirmPanel: {
    marginTop: "28px",
    padding: "22px",
    background: "#eff6ff",
    borderRadius: "13px",
    border: "1px solid #bfdbfe",
  },

  confirmButton: {
    width: "100%",
    padding: "13px",
    border: "none",
    borderRadius: "11px",
    background: "linear-gradient(135deg, #16a34a, #15803d)",
    color: "white",
    fontSize: "14px",
    fontWeight: 800,
    cursor: "pointer",
    boxShadow: "0 8px 18px rgba(22,163,74,0.18)",
  },

  closedBox: {
    marginTop: "28px",
    background: "#f0fdf4",
    color: "#166534",
    padding: "18px",
    borderRadius: "12px",
    border: "1px solid #bbf7d0",
    lineHeight: 1.6,
  },

  adminIdentity: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "8px 12px",
    borderRadius: "14px",
    background: "rgba(255,255,255,0.08)",
    border: "1px solid rgba(255,255,255,0.10)",
  },

  adminIdentityIcon: {
    width: "34px",
    height: "34px",
    borderRadius: "10px",
    background: "#2563eb",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 800,
  },

  adminHero: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: "24px",
    marginBottom: "20px",
  },

  adminHeroTitle: {
    margin: "7px 0 8px",
    fontSize: "clamp(28px, 4vw, 42px)",
    lineHeight: 1.05,
    letterSpacing: "-1.3px",
  },

  adminHeroCopy: {
    margin: 0,
    maxWidth: "720px",
    color: "#64748b",
    lineHeight: 1.65,
    fontSize: "15px",
  },

  verificationPrinciple: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    padding: "16px 18px",
    marginBottom: "18px",
    background: "#eff6ff",
    border: "1px solid #dbeafe",
    borderRadius: "18px",
  },

  principleIcon: {
    width: "36px",
    height: "36px",
    flex: "0 0 36px",
    borderRadius: "12px",
    background: "#2563eb",
    color: "white",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 800,
  },

  radiusBadge: {
    marginLeft: "auto",
    whiteSpace: "nowrap",
    fontSize: "11px",
    fontWeight: 700,
    color: "#1d4ed8",
    background: "white",
    border: "1px solid #bfdbfe",
    borderRadius: "999px",
    padding: "7px 10px",
  },

  adminKpiGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: "12px",
    marginBottom: "34px",
  },

  adminKpiCard: {
    background: "white",
    border: "1px solid #e2e8f0",
    borderRadius: "18px",
    padding: "17px 18px",
    boxShadow: "0 8px 24px rgba(15,23,42,0.05)",
  },

  adminKpiCardDanger: {
    background: "#fffafa",
    border: "1px solid #fecaca",
    borderRadius: "18px",
    padding: "17px 18px",
    boxShadow: "0 8px 24px rgba(127,29,29,0.04)",
  },

  adminKpiValue: {
    display: "block",
    marginTop: "5px",
    fontSize: "30px",
    lineHeight: 1,
    letterSpacing: "-1px",
  },

  adminCardPolished: {
    background: "white",
    border: "1px solid #e2e8f0",
    borderRadius: "22px",
    padding: "22px",
    boxShadow: "0 12px 30px rgba(15,23,42,0.06)",
  },

  adminCardTopLine: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "16px",
    marginBottom: "18px",
  },

  adminCategory: {
    display: "block",
    marginTop: "8px",
    color: "#64748b",
    fontSize: "12px",
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    fontWeight: 700,
  },

  adminIssueHeader: {
    display: "flex",
    justifyContent: "space-between",
    gap: "18px",
    marginBottom: "20px",
  },

  priorityBadge: {
    height: "fit-content",
    padding: "6px 9px",
    borderRadius: "8px",
    background: "#f8fafc",
    border: "1px solid #e2e8f0",
    fontSize: "10px",
    fontWeight: 800,
    color: "#475569",
  },

  locationComparison: {
    display: "grid",
    gridTemplateColumns: "1fr 150px 1fr",
    alignItems: "stretch",
    gap: "10px",
    padding: "12px",
    borderRadius: "18px",
    background: "#f8fafc",
    border: "1px solid #e2e8f0",
    marginBottom: "14px",
  },

  locationColumn: {
    minWidth: 0,
    padding: "13px",
    background: "white",
    border: "1px solid #e2e8f0",
    borderRadius: "14px",
  },

  locationEyebrow: {
    display: "block",
    color: "#64748b",
    fontSize: "9px",
    fontWeight: 800,
    letterSpacing: "0.08em",
    marginBottom: "8px",
  },

  coordinateStrong: {
    fontSize: "12px",
    fontWeight: 700,
    color: "#0f172a",
    lineHeight: 1.5,
    overflowWrap: "anywhere",
  },

  locationCaption: {
    display: "block",
    marginTop: "6px",
    color: "#94a3b8",
    fontSize: "10px",
  },

  distanceConnector: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    color: "#475569",
    textAlign: "center",
  },

  evidenceWarning: {
    display: "flex",
    gap: "10px",
    padding: "13px 14px",
    borderRadius: "14px",
    background: "#fff7ed",
    border: "1px solid #fed7aa",
    color: "#9a3412",
    marginBottom: "14px",
  },

  evidenceNeutral: {
    display: "flex",
    gap: "10px",
    padding: "13px 14px",
    borderRadius: "14px",
    background: "#f0fdf4",
    border: "1px solid #bbf7d0",
    color: "#166534",
    marginBottom: "14px",
  },

  evidenceSignal: {
    width: "24px",
    height: "24px",
    flex: "0 0 24px",
    borderRadius: "8px",
    background: "rgba(255,255,255,0.7)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 900,
  },

  adminMetaGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: "14px",
    padding: "4px 2px 16px",
  },

  loadingPulse: {
    color: "#64748b",
    fontWeight: 600,
  },

  emptyIcon: {
    width: "48px",
    height: "48px",
    margin: "0 auto 10px",
    borderRadius: "15px",
    background: "#dcfce7",
    color: "#15803d",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 900,
    fontSize: "20px",
  },

  navigationActions: {
    display: "flex",
    gap: "16px",
  },

  linkButton: {
    border: "none",
    background: "transparent",
    color: "#2563eb",
    cursor: "pointer",
    fontWeight: 800,
    fontSize: "12px",
  },
};

export default App;
