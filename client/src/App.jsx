import CivicMap from "./components/CivicMap";
import ReportIssueForm from "./components/ReportIssueForm";
import AuthScreen, { NewPasswordScreen } from "./auth/AuthScreen";
import { useEffect, useState } from "react";
import { api, errorMessage } from "./lib/api";
import { supabase } from "./lib/supabase";
import { uploadPhoto } from "./lib/uploadPhoto";
import "./app-ui.css";

/* Finds the CivicPulse profile for the signed-in person, creating it on first login. */
async function loadProfile(user) {
  try {
    const response = await api.get("/auth/me");
    return response.data.profile;
  } catch (error) {
    if (error.response?.status !== 404 || !error.response?.data?.needs_profile) throw error;
    const fallbackName = (user.email || "").split("@")[0];
    const name = user.user_metadata?.name || (fallbackName.length >= 2 ? fallbackName : "Citizen");
    const response = await api.post("/auth/profile", { name });
    return response.data.profile;
  }
}

/* Decides what to show: login, account setup, or the dashboard for the person's role. */
function App() {
  const [session, setSession] = useState(undefined);
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState("");
  const [recovering, setRecovering] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      setSession(newSession);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const user = session?.user;
  const userId = user?.id;

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      return undefined;
    }
    let cancelled = false;
    setProfileError("");
    loadProfile(user)
      .then((loaded) => {
        if (!cancelled) setProfile(loaded);
      })
      .catch((error) => {
        if (!cancelled) setProfileError(errorMessage(error, "Your account couldn't be loaded."));
      });
    return () => {
      cancelled = true;
    };
    // Only reload when a different person signs in, not on every token refresh.
  }, [userId, attempt]);

  const signOut = async () => {
    await supabase.auth.signOut();
    setProfile(null);
  };

  if (session === undefined) {
    return <div className="cp-center-message">Loading CivicPulse…</div>;
  }

  if (recovering) {
    return <NewPasswordScreen onDone={() => setRecovering(false)} />;
  }

  if (!session) {
    return <AuthScreen />;
  }

  if (profileError) {
    return (
      <div className="cp-center-message">
        <div>
          <p>{profileError}</p>
          <button className="cp-button" onClick={() => setAttempt((count) => count + 1)}>Try again</button>{" "}
          <button className="cp-link" onClick={signOut}>Sign out</button>
        </div>
      </div>
    );
  }

  if (!profile) {
    return <div className="cp-center-message">Setting up your account…</div>;
  }

  return (
    <>
      <div className="cp-account-bar">
        <span>
          Signed in as <strong>{profile.name}</strong> · {profile.role}
        </span>
        <button onClick={signOut}>Sign out</button>
      </div>

      {profile.role === "officer" && (
        <>
          <CivicMap />
          <OfficerDashboard profile={profile} />
        </>
      )}

      {profile.role === "admin" && (
        <>
          <CivicMap />
          <AdminDashboard profile={profile} />
        </>
      )}

      {profile.role === "citizen" && <CitizenDashboard />}
    </>
  );
}

/* =========================================================
   OFFICER DASHBOARD
   ========================================================= */

function OfficerDashboard({ profile }) {
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [startingWork, setStartingWork] = useState(false);
  const [submittingResolution, setSubmittingResolution] = useState(false);
  const [resolutionPhoto, setResolutionPhoto] = useState(null);

  useEffect(() => {
    fetchIssues();
  }, []);

  const fetchIssues = async () => {
    try {
      setLoading(true);
      const response = await api.get("/issues/officer");
      setIssues(response.data.issues || []);
    } catch (error) {
      console.error("Failed to fetch issues:", error);
      alert(errorMessage(error, "Failed to load your assigned issues"));
    } finally {
      setLoading(false);
    }
  };

  const startWork = async () => {
    if (!selectedIssue || startingWork) return;

    try {
      setStartingWork(true);
      const response = await api.post(
        `/issues/${selectedIssue.id}/start-work`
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
    } catch (error) {
      console.error("Failed to start work:", error);
      alert(errorMessage(error, "Failed to start work"));
    } finally {
      setStartingWork(false);
    }
  };

  const submitResolution = async () => {
    if (!selectedIssue || submittingResolution) return;

    if (!resolutionPhoto) {
      alert("Please add a photo of the fixed issue first.");
      return;
    }

    if (!navigator.geolocation) {
      alert("Geolocation is not supported by this browser.");
      return;
    }

    let photoUrl;
    try {
      setSubmittingResolution(true);
      photoUrl = await uploadPhoto(resolutionPhoto);
    } catch (error) {
      alert(error.message || "Photo upload failed");
      setSubmittingResolution(false);
      return;
    }

    try {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          try {
            const latitude = position.coords.latitude;
            const longitude = position.coords.longitude;

            const response = await api.post(
              `/issues/${selectedIssue.id}/submit-resolution`,
              { latitude, longitude, photo_url: photoUrl }
            );

            if (response.data.status === "ok") {
              const updatedIssue = response.data.issue;
              setSelectedIssue(updatedIssue);
              setResolutionPhoto(null);
              setIssues((currentIssues) =>
                currentIssues.map((issue) =>
                  issue.id === updatedIssue.id ? updatedIssue : issue
                )
              );

              alert(
                `Resolution submitted successfully.\n\nDistance from reported location: ${response.data.distance_meters} m`
              );
            }
          } catch (error) {
            console.error("Failed to submit resolution:", error);
            alert(
              errorMessage(error, "Failed to submit resolution")
            );
          } finally {
            setSubmittingResolution(false);
          }
        },
        (error) => {
          console.error("Geolocation error:", error);
          let message = "Unable to get your current location.";

          if (error.code === 1) {
            message =
              "Location permission was denied. Please allow location access and try again.";
          } else if (error.code === 2) {
            message = "Your current location could not be determined.";
          } else if (error.code === 3) {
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
    } catch (error) {
      console.error("Unexpected resolution error:", error);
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

  const statusLabel = (status) =>
    status.replaceAll("_", " ").toLowerCase();

  return (
    <div style={styles.app}>
      <header style={styles.header}>
        <div>
          <div style={styles.brandRow}>
            <div style={styles.brandMark}>CP</div>
            <div>
              <h1 style={styles.title}>CivicPulse</h1>
              <p style={styles.subtitle}>Field Operations · Officer Dashboard</p>
            </div>
          </div>
        </div>

        <div style={styles.officer}>
          <div style={styles.avatar}>{initials(profile.name)}</div>
          <div>
            <strong>{profile.name}</strong>
            <p style={styles.small}>{profile.department ? `${profile.department} Department` : "No department set"}</p>
          </div>
        </div>
      </header>

      <main style={styles.main}>
        {selectedIssue ? (
          <div>
            <button
              onClick={() => setSelectedIssue(null)}
              style={styles.backButton}
            >
              ← Back to assigned issues
            </button>

            <div style={styles.detailsCard}>
              <div style={styles.cardTop}>
                <span style={styles.issueCode}>{selectedIssue.issue_code}</span>
                <span style={styles.status}>{statusLabel(selectedIssue.status)}</span>
              </div>

              <div style={styles.detailHero}>
                <div>
                  <span style={styles.eyebrow}>ACTIVE FIELD CASE</span>
                  <h2 style={styles.detailsTitle}>{selectedIssue.category}</h2>
                  <p style={styles.description}>{selectedIssue.description}</p>
                </div>
                <div style={styles.detailHeroBadge}>
                  <span>WARD</span>
                  <strong>{selectedIssue.ward || "Not assigned"}</strong>
                </div>
              </div>

              <div style={styles.detailsGrid}>
                <div>
                  <span style={styles.label}>Priority</span>
                  <strong>{selectedIssue.priority || "MEDIUM"}</strong>
                </div>
                <div>
                  <span style={styles.label}>Latitude</span>
                  <strong>{selectedIssue.latitude}</strong>
                </div>
                <div>
                  <span style={styles.label}>Longitude</span>
                  <strong>{selectedIssue.longitude}</strong>
                </div>
                <div>
                  <span style={styles.label}>SLA Deadline</span>
                  <strong>
                    {selectedIssue.sla_deadline
                      ? new Date(selectedIssue.sla_deadline).toLocaleString()
                      : "Not available"}
                  </strong>
                </div>
              </div>

              <div style={styles.detailLocation}>
                <span style={styles.evidenceIcon}>⌖</span>
                <div>
                  <strong>Reported issue location</strong>
                  <span style={styles.detailLocationText}>
                    {selectedIssue.latitude}, {selectedIssue.longitude}
                  </span>
                </div>
              </div>

              <div style={styles.workflowPanel}>
                <div style={styles.workflowHeader}>
                  <div>
                    <span style={styles.eyebrow}>TRACEABLE WORKFLOW</span>
                    <h3 style={styles.workflowTitle}>Resolve with evidence</h3>
                  </div>
                  <span style={styles.workflowStep}>STEP {Math.max(1, ["ASSIGNED", "IN_PROGRESS", "RESOLUTION_SUBMITTED", "LOCATION_VERIFIED", "CITIZEN_CONFIRMED", "CLOSED"].indexOf(selectedIssue.status) + 1)} / 6</span>
                </div>
                <div style={styles.workflowMiniTrack}>
                  {["Assigned", "Work", "Resolve", "Verify", "Confirm", "Close"].map((step, index) => {
                    const order = [
                      "ASSIGNED",
                      "IN_PROGRESS",
                      "RESOLUTION_SUBMITTED",
                      "LOCATION_VERIFIED",
                      "CITIZEN_CONFIRMED",
                      "CLOSED",
                    ];
                    const current = order.indexOf(selectedIssue.status);
                    const done = index <= current;
                    return (
                      <div key={step} style={styles.workflowMiniItem}>
                        <div style={{
                          ...styles.workflowDot,
                          background: done ? "#2563eb" : "#e2e8f0",
                          color: done ? "white" : "#94a3b8",
                        }}>
                          {done ? "✓" : index + 1}
                        </div>
                        <span style={{ color: done ? "#0f172a" : "#94a3b8" }}>{step}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {selectedIssue.status === "ASSIGNED" && (
                <button
                  onClick={startWork}
                  disabled={startingWork}
                  style={{
                    ...styles.primaryLargeButton,
                    opacity: startingWork ? 0.7 : 1,
                    cursor: startingWork ? "not-allowed" : "pointer",
                  }}
                >
                  {startingWork ? "Starting Work..." : "Start Work →"}
                </button>
              )}

              {selectedIssue.status === "IN_PROGRESS" && (
                <label className="cp-field" style={{ marginTop: 16 }}>
                  <span>Photo of the fixed issue (required)</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    onChange={(event) => setResolutionPhoto(event.target.files?.[0] || null)}
                  />
                </label>
              )}

              {selectedIssue.photo_url && (
                <img className="cp-evidence-photo" src={selectedIssue.photo_url} alt="Photo from the citizen's report" />
              )}

              {selectedIssue.status === "IN_PROGRESS" && (
                <button
                  onClick={submitResolution}
                  disabled={submittingResolution}
                  style={{
                    ...styles.primaryLargeButton,
                    opacity: submittingResolution ? 0.7 : 1,
                    cursor: submittingResolution ? "not-allowed" : "pointer",
                  }}
                >
                  {submittingResolution
                    ? "Uploading photo and getting GPS location..."
                    : "Submit GPS-Verified Resolution →"}
                </button>
              )}

              {selectedIssue.status === "RESOLUTION_SUBMITTED" && (
                <div style={styles.successBox}>
                  <strong>✓ Resolution submitted</strong>
                  <p>
                    Your field evidence is now waiting for location verification.
                  </p>
                </div>
              )}

              {selectedIssue.status === "LOCATION_VERIFIED" && (
                <div style={styles.successBox}>
                  <strong>✓ Location verified</strong>
                  <p>The resolution location has passed the configured verification check.</p>
                </div>
              )}

              {selectedIssue.status === "CITIZEN_CONFIRMED" && (
                <div style={styles.successBox}>
                  <strong>✓ Citizen confirmed</strong>
                  <p>The citizen has confirmed the resolution.</p>
                </div>
              )}

              {selectedIssue.status === "CLOSED" && (
                <div style={styles.successBox}>
                  <strong>✓ Issue closed</strong>
                  <p>This civic issue has completed the full resolution lifecycle.</p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div>
            <div style={styles.heroIntro}>
              <div>
                <span style={styles.eyebrow}>FIELD OPERATIONS</span>
                <h2 style={styles.dashboardHeading}>Resolve civic issues with proof.</h2>
                <p style={styles.heroCopy}>
                  Every assigned case moves through a traceable workflow — from routing to GPS-verified resolution.
                </p>
              </div>
              <button onClick={fetchIssues} style={styles.refresh}>↻ Refresh</button>
            </div>

<div style={styles.kpiGrid}>
  <div
    style={{
      ...styles.kpiCard,
      borderTop: "3px solid #2563eb"
    }}
  >
    <span style={styles.kpiLabel}>Assigned</span>
    <strong style={styles.kpiValue}>{counts.assigned}</strong>
    <span style={styles.kpiHint}>Ready to start</span>
  </div>

  <div
    style={{
      ...styles.kpiCard,
      borderTop: "3px solid #d97706"
    }}
  >
    <span style={styles.kpiLabel}>Active</span>
    <strong style={styles.kpiValue}>{counts.active}</strong>
    <span style={styles.kpiHint}>Work in progress</span>
  </div>

  <div
    style={{
      ...styles.kpiCard,
      borderTop: "3px solid #ea580c"
    }}
  >
    <span style={styles.kpiLabel}>Awaiting verification</span>
    <strong style={styles.kpiValue}>{counts.verification}</strong>
    <span style={styles.kpiHint}>Evidence submitted</span>
  </div>

  <div
    style={{
      ...styles.kpiCard,
      borderTop: "3px solid #16a34a"
    }}
  >
    <span style={styles.kpiLabel}>Closed</span>
    <strong style={styles.kpiValue}>{counts.closed}</strong>
    <span style={styles.kpiHint}>Completed cases</span>
  </div>
</div>

            <div style={styles.workflowPanel}>
              <div style={styles.workflowHeader}>
                <div>
                  <span style={styles.eyebrow}>CIVICPULSE WORKFLOW</span>
                  <h3 style={styles.workflowTitle}>One traceable journey</h3>
                </div>
                <span style={styles.workflowCaption}>REPORT → ROUTE → RESOLVE → VERIFY → CLOSE</span>
              </div>

              <div style={styles.workflowTrack}>
                {["Report", "Route", "Assign", "Resolve", "Verify", "Close"].map((step, index) => (
                  <div key={step} style={styles.workflowItem}>
                    <div style={styles.workflowNumber}>{String(index + 1).padStart(2, "0")}</div>
                    <strong>{step}</strong>
                    {index < 5 && <span style={styles.workflowArrow}>→</span>}
                  </div>
                ))}
              </div>
            </div>

            <div style={styles.sectionHeaderRow}>
              <div>
                <h2 style={{ margin: 0 }}>Assigned Issues</h2>
                <p style={styles.muted}>Cases currently assigned to your department workflow.</p>
              </div>
              <span style={styles.caseCount}>{issues.length} case{issues.length === 1 ? "" : "s"}</span>
            </div>

            {loading ? (
              <p>Loading issues...</p>
            ) : issues.length === 0 ? (
              <div style={styles.empty}>
                <h3>No assigned issues</h3>
                <p>New civic issues assigned to you will appear here.</p>
              </div>
            ) : (
              <div style={styles.grid}>
                {issues.map((issue) => (
                  <div key={issue.id} style={styles.card}>
                    <div style={styles.cardTop}>
                      <span style={styles.issueCode}>{issue.issue_code}</span>
                      <span style={styles.status}>{statusLabel(issue.status)}</span>
                    </div>

                    <div style={styles.issueCardTitleRow}>
                      <div>
                        <h3 style={{ margin: 0, textTransform: "capitalize" }}>{issue.category}</h3>
                        <p style={styles.description}>{issue.description}</p>
                      </div>
                      <div style={styles.issuePriority}>{issue.priority || "MEDIUM"}</div>
                    </div>

                    <div style={styles.info}>
                      <div>
                        <span style={styles.label}>Ward</span>
                        <strong>{issue.ward || "Not assigned"}</strong>
                      </div>
                      <div>
                        <span style={styles.label}>Workflow</span>
                        <strong>{statusLabel(issue.status)}</strong>
                      </div>
                    </div>

                    <div style={styles.location}>
                      <span>⌖</span> {issue.latitude}, {issue.longitude}
                      <span style={styles.locationVerifiedHint}> · GPS reference</span>
                    </div>

                    <button onClick={() => setSelectedIssue(issue)} style={styles.action}>
                      Open case →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

/* =========================================================
   CITIZEN DASHBOARD
   ========================================================= */

function CitizenDashboard() {
  const [issue, setIssue] = useState(null);
  const [resolution, setResolution] = useState(null);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [myIssues, setMyIssues] = useState([]);
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    fetchCitizenIssue();
  }, []);

  const fetchCitizenIssue = async (wantedId = selectedId) => {
    try {
      setLoading(true);
      const list = await api.get("/issues/mine");
      const issues = list.data.issues || [];
      setMyIssues(issues);

      const chosenId = issues.some((item) => item.id === wantedId) ? wantedId : issues[0]?.id;
      setSelectedId(chosenId || null);
      if (!chosenId) {
        setIssue(null);
        setResolution(null);
        return;
      }

      const response = await api.get(`/issues/citizen/${chosenId}`);
      setIssue(response.data.issue || null);
      setResolution(response.data.resolution || null);
    } catch (error) {
      console.error("Failed to load citizen issue:", error);
      alert(errorMessage(error, "Failed to load issue"));
    } finally {
      setLoading(false);
    }
  };

  const confirmResolution = async () => {
    if (!issue || confirming) return;

    try {
      setConfirming(true);
      const response = await api.post(
        `/issues/${issue.id}/confirm-resolution`,
        { comment: "The issue has been resolved successfully." }
      );

      if (response.data.status === "ok") {
        setIssue(response.data.issue);
        alert("Resolution confirmed successfully.");
      }
    } catch (error) {
      console.error("Failed to confirm resolution:", error);
      alert(errorMessage(error, "Failed to confirm resolution"));
    } finally {
      setConfirming(false);
    }
  };

  const closeIssue = async () => {
    if (!issue || issue.status !== "CITIZEN_CONFIRMED") return;

    try {
      setConfirming(true);
      const response = await api.post(`/issues/${issue.id}/close`);

      if (response.data.status === "ok") {
        setIssue(response.data.issue);
        alert("Issue closed successfully.");
      }
    } catch (error) {
      console.error("Failed to close issue:", error);
      alert(errorMessage(error, "Failed to close issue"));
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
    { key: "REPORTED", label: "Submitted", detail: "Issue received" },
    { key: "ROUTED", label: "Routed", detail: "Sent to department" },
    { key: "ASSIGNED", label: "Assigned", detail: "Officer assigned" },
    { key: "IN_PROGRESS", label: "In Progress", detail: "Field work started" },
    { key: "RESOLUTION_SUBMITTED", label: "Resolution Submitted", detail: "Evidence submitted" },
    { key: "LOCATION_VERIFIED", label: "Location Verified", detail: "GPS evidence checked" },
    { key: "CITIZEN_CONFIRMED", label: "Citizen Confirmed", detail: "You confirmed the fix" },
    { key: "CLOSED", label: "Closed", detail: "Case completed" },
  ];

  const currentStep = issue ? statusSteps.findIndex((step) => step.key === issue.status) : -1;
  const currentStatus = issue ? statusSteps[currentStep] : null;

  const statusColors = {
    REPORTED: { bg: "#fef2f2", border: "#fecaca", text: "#b91c1c" },
    ROUTED: { bg: "#eff6ff", border: "#bfdbfe", text: "#1d4ed8" },
    ASSIGNED: { bg: "#eff6ff", border: "#bfdbfe", text: "#1d4ed8" },
    IN_PROGRESS: { bg: "#fffbeb", border: "#fde68a", text: "#b45309" },
    RESOLUTION_SUBMITTED: { bg: "#f5f3ff", border: "#ddd6fe", text: "#6d28d9" },
    LOCATION_VERIFIED: { bg: "#f0fdf4", border: "#bbf7d0", text: "#15803d" },
    CITIZEN_CONFIRMED: { bg: "#f0fdf4", border: "#bbf7d0", text: "#15803d" },
    CLOSED: { bg: "#f0fdf4", border: "#bbf7d0", text: "#15803d" },
  };

  return (
    <div style={styles.app}>
      <header style={styles.header}>
        <div>
          <div style={styles.brandRow}>
            <div style={styles.brandMark}>CP</div>
            <div>
              <h1 style={styles.title}>CivicPulse</h1>
              <p style={styles.subtitle}>Citizen · Complaint Tracker</p>
            </div>
          </div>
        </div>

        <div style={styles.citizenBadge}>CITIZEN</div>
      </header>

      <main style={styles.main}>
        <div style={citizenStyles.pageIntro}>
          <div>
            <span style={citizenStyles.eyebrow}>YOUR CIVIC CASE</span>
            <h2 style={citizenStyles.pageTitle}>Track your issue from report to resolution.</h2>
            <p style={citizenStyles.pageSubtitle}>
              Follow every important step and see the evidence behind the final resolution.
            </p>
          </div>

          <button onClick={() => fetchCitizenIssue()} style={styles.refresh}>
            ↻ Refresh
          </button>
        </div>

        <ReportIssueForm onReported={(newIssue) => fetchCitizenIssue(newIssue.id)} />

        {myIssues.length > 1 && (
          <label className="cp-issue-picker">
            <span>Showing:</span>
            <select className="cp-select" value={selectedId || ""} onChange={(event) => fetchCitizenIssue(event.target.value)}>
              {myIssues.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.issue_code} · {item.category} · {item.status.replaceAll("_", " ").toLowerCase()}
                </option>
              ))}
            </select>
          </label>
        )}

        {loading ? (
          <div style={citizenStyles.loadingCard}>
            <div style={citizenStyles.loadingBar} />
            <div style={{ ...citizenStyles.loadingBar, width: "62%" }} />
            <div style={{ ...citizenStyles.loadingBar, width: "84%" }} />
          </div>
        ) : !issue ? (
          <div style={styles.empty}>
            <div style={styles.emptyIcon}>✓</div>
            <h3>No issues reported yet</h3>
            <p>Use "Report an issue" above. You can follow its progress here.</p>
          </div>
        ) : (
          <div style={citizenStyles.caseShell}>
            <div style={citizenStyles.caseHeader}>
              <div>
                <div style={citizenStyles.caseMetaRow}>
                  <span style={styles.issueCode}>{issue.issue_code}</span>
                  <span style={citizenStyles.categoryLabel}>{issue.category}</span>
                </div>
                <h2 style={citizenStyles.caseTitle}>{issue.description}</h2>
                <p style={citizenStyles.caseSubline}>
                  {issue.ward || "Ward not assigned"} · Priority {issue.priority || "MEDIUM"}
                </p>
              </div>

              <div
                style={{
                  ...citizenStyles.statusHero,
                  ...(statusColors[issue.status] || statusColors.ROUTED),
                }}
              >
                <span style={citizenStyles.statusHeroLabel}>CURRENT STATUS</span>
                <strong>{currentStatus?.label || issue.status}</strong>
                <span>{currentStatus?.detail || "Case in progress"}</span>
              </div>
            </div>

            <div style={citizenStyles.progressSummary}>
              <div>
                <span style={citizenStyles.summaryLabel}>CASE PROGRESS</span>
                <strong>{Math.max(currentStep + 1, 0)} / {statusSteps.length} milestones</strong>
              </div>
              <div style={citizenStyles.progressTrack}>
                <div
                  style={{
                    ...citizenStyles.progressFill,
                    width: `${Math.max(((currentStep + 1) / statusSteps.length) * 100, 4)}%`,
                  }}
                />
              </div>
            </div>

            <section style={citizenStyles.section}>
              <div style={citizenStyles.sectionHeader}>
                <div>
                  <span style={citizenStyles.eyebrow}>TRACEABLE JOURNEY</span>
                  <h3 style={citizenStyles.sectionTitle}>What happened to your report</h3>
                </div>
                <span style={citizenStyles.sectionHint}>Every milestone is recorded</span>
              </div>

              <div style={citizenStyles.verticalTimeline}>
                {statusSteps.map((step, index) => {
                  const completed = index <= currentStep;
                  const active = index === currentStep;

                  return (
                    <div key={step.key} style={citizenStyles.timelineRow}>
                      <div style={citizenStyles.timelineRail}>
                        <div
                          style={{
                            ...citizenStyles.timelineNode,
                            background: completed ? "#2563eb" : "#e2e8f0",
                            borderColor: completed ? "#bfdbfe" : "#e2e8f0",
                            color: completed ? "white" : "#94a3b8",
                            boxShadow: active ? "0 0 0 6px #dbeafe" : "none",
                          }}
                        >
                          {completed ? "✓" : index + 1}
                        </div>
                        {index < statusSteps.length - 1 && (
                          <div
                            style={{
                              ...citizenStyles.timelineLine,
                              background: index < currentStep ? "#93c5fd" : "#e2e8f0",
                            }}
                          />
                        )}
                      </div>

                      <div
                        style={{
                          ...citizenStyles.timelineContent,
                          background: active ? "#f8fbff" : "white",
                          borderColor: active ? "#bfdbfe" : "#e2e8f0",
                        }}
                      >
                        <div>
                          <strong style={{ color: completed ? "#0f172a" : "#94a3b8" }}>
                            {step.label}
                          </strong>
                          <p>{step.detail}</p>
                        </div>
                        {active && <span style={citizenStyles.nowBadge}>CURRENT</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section style={citizenStyles.evidenceGridSection}>
              <div style={citizenStyles.evidenceCard}>
                <span style={citizenStyles.eyebrow}>ORIGINAL REPORT</span>
                <h3 style={citizenStyles.evidenceTitle}>Where you reported it</h3>
                {issue.photo_url && <img className="cp-evidence-photo" src={issue.photo_url} alt="Your report photo" />}
                <div style={citizenStyles.coordinateLarge}>
                  <span>📍</span>
                  <strong>{issue.latitude}, {issue.longitude}</strong>
                </div>
                <div style={citizenStyles.evidenceMeta}>
                  <span>Reported</span>
                  <strong>{issue.created_at ? new Date(issue.created_at).toLocaleString() : "N/A"}</strong>
                </div>
              </div>

              {resolution ? (
                <div
                  style={{
                    ...citizenStyles.evidenceCard,
                    background: resolution.location_status === "VERIFIED" ? "#f0fdf4" : "#fff7ed",
                    borderColor: resolution.location_status === "VERIFIED" ? "#bbf7d0" : "#fed7aa",
                  }}
                >
                  <span style={citizenStyles.eyebrow}>RESOLUTION EVIDENCE</span>
                  <h3 style={citizenStyles.evidenceTitle}>Where the officer resolved it</h3>
                  {resolution.photo_url && (
                    <img className="cp-evidence-photo" src={resolution.photo_url} alt="Officer's photo of the fix" />
                  )}
                  <div style={citizenStyles.coordinateLarge}>
                    <span>📍</span>
                    <strong>{resolution.latitude}, {resolution.longitude}</strong>
                  </div>
                  <div style={citizenStyles.evidenceMetrics}>
                    <div>
                      <span>Distance</span>
                      <strong>{formatDistance(resolution.distance_from_report_meters)}</strong>
                    </div>
                    <div>
                      <span>Verification</span>
                      <strong>{resolution.location_status}</strong>
                    </div>
                  </div>
                </div>
              ) : (
                <div style={citizenStyles.evidenceCard}>
                  <span style={citizenStyles.eyebrow}>RESOLUTION EVIDENCE</span>
                  <h3 style={citizenStyles.evidenceTitle}>Waiting for field evidence</h3>
                  <p style={citizenStyles.evidenceCopy}>
                    Resolution GPS evidence will appear here once the assigned officer submits the fix.
                  </p>
                </div>
              )}
            </section>

            {resolution?.location_status === "VERIFIED" && (
              <div style={citizenStyles.verifiedBanner}>
                <div style={citizenStyles.verifiedIcon}>✓</div>
                <div>
                  <strong>Location verified by CivicPulse</strong>
                  <p>
                    The system checked the officer's submitted location against the original report.
                    GPS is supporting evidence in the resolution workflow.
                  </p>
                </div>
              </div>
            )}

            {issue.status === "LOCATION_VERIFIED" && (
              <div style={citizenStyles.actionPanel}>
                <div>
                  <span style={citizenStyles.eyebrow}>YOUR CONFIRMATION</span>
                  <h3>Is the issue actually resolved?</h3>
                  <p>Confirm the fix so the case can move to the final closure stage.</p>
                </div>
                <button
                  onClick={confirmResolution}
                  disabled={confirming}
                  style={{ ...styles.confirmButton, minWidth: "220px", opacity: confirming ? 0.7 : 1 }}
                >
                  {confirming ? "Confirming..." : "Confirm Resolution"}
                </button>
              </div>
            )}

            {issue.status === "CITIZEN_CONFIRMED" && (
              <div style={citizenStyles.actionPanel}>
                <div>
                  <span style={citizenStyles.eyebrow}>CONFIRMATION RECEIVED</span>
                  <h3>Your resolution confirmation is recorded.</h3>
                  <p>Close the case when you are ready to complete the civic issue lifecycle.</p>
                </div>
                <button
                  onClick={closeIssue}
                  disabled={confirming}
                  style={{ ...styles.confirmButton, minWidth: "180px", opacity: confirming ? 0.7 : 1 }}
                >
                  {confirming ? "Closing..." : "Close Issue"}
                </button>
              </div>
            )}

            {issue.status === "CLOSED" && (
              <div style={citizenStyles.closedHero}>
                <div style={citizenStyles.closedIcon}>✓</div>
                <div>
                  <span style={citizenStyles.eyebrow}>CASE COMPLETE</span>
                  <h3>Issue resolved and verified.</h3>
                  <p>
                    This civic issue completed the full CivicPulse journey from report to verified resolution and citizen confirmation.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

      </main>
    </div>
  );
}

/* =========================================================
   ADMIN DASHBOARD
   ========================================================= */

function AdminDashboard({ profile }) {
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checkingId, setCheckingId] = useState(null);
  const [unassigned, setUnassigned] = useState([]);
  const [assigningId, setAssigningId] = useState(null);

  useEffect(() => {
    fetchVerificationQueue();
  }, []);

  const fetchVerificationQueue = async () => {
    try {
      setLoading(true);
      const [response, waiting] = await Promise.all([
        api.get("/issues/admin/verification"),
        api.get("/issues/admin/unassigned"),
      ]);
      setQueue(response.data.resolutions || []);
      setUnassigned(waiting.data.issues || []);
    } catch (error) {
      console.error("Failed to load verification queue:", error);
      alert(errorMessage(error, "Failed to load verification queue"));
    } finally {
      setLoading(false);
    }
  };

  const verifyLocation = async (issueId) => {
    if (checkingId) return;

    try {
      setCheckingId(issueId);
      const response = await api.post(`/issues/${issueId}/verify-location`);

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
      alert(errorMessage(error, "Failed to verify location"));
    } finally {
      setCheckingId(null);
    }
  };

  const assignIssue = async (issueId) => {
    if (assigningId) return;
    try {
      setAssigningId(issueId);
      const response = await api.post(`/issues/${issueId}/assign`);
      alert(`Assigned to ${response.data.assignment.officer_name}.`);
      await fetchVerificationQueue();
    } catch (error) {
      alert(errorMessage(error, "Failed to assign an officer"));
    } finally {
      setAssigningId(null);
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
            <strong>{profile.name}</strong>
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
            <h2 style={{ margin: 0 }}>New issues to assign</h2>
            <p style={styles.muted}>Each issue goes to the least busy officer in its department.</p>
          </div>
          <span style={styles.caseCount}>{unassigned.length} waiting</span>
        </div>

        <div className="cp-assign-list">
          {unassigned.length === 0 ? (
            <div className="cp-card cp-muted">No new issues are waiting for an officer.</div>
          ) : (
            unassigned.map((item) => (
              <div key={item.id} className="cp-card cp-assign-row">
                <div>
                  <strong>{item.issue_code}</strong> · {item.category}
                  <p>{item.description}</p>
                  <small>
                    {item.ward || "No ward"} · reported {new Date(item.created_at).toLocaleString()}
                  </small>
                </div>
                <button className="cp-button" disabled={assigningId === item.id} onClick={() => assignIssue(item.id)}>
                  {assigningId === item.id ? "Assigning…" : "Assign officer"}
                </button>
              </div>
            ))
          )}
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

                  {(issue?.photo_url || resolution.photo_url) && (
                    <div className="cp-photo-row">
                      {issue?.photo_url && (
                        <figure>
                          <img className="cp-evidence-photo" src={issue.photo_url} alt="Citizen's report photo" />
                          <figcaption>Reported by citizen</figcaption>
                        </figure>
                      )}
                      {resolution.photo_url && (
                        <figure>
                          <img className="cp-evidence-photo" src={resolution.photo_url} alt="Officer's resolution photo" />
                          <figcaption>Submitted by officer</figcaption>
                        </figure>
                      )}
                    </div>
                  )}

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

      </main>
    </div>
  );
}

function initials(name) {
  return (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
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
