import React from "react";
import Navbar from "../components/Navbar";
import "./Landing.css";

const Landing = () => {
  const scrollToHowItWorks = () => {
    document
      .getElementById("how-it-works")
      ?.scrollIntoView({ behavior: "smooth" });
  };

  const openMap = () => {
    document
      .getElementById("civic-map")
      ?.scrollIntoView({ behavior: "smooth" });
  };

  const openLogin = () => {
    // Authentication UI will be connected with Member 2's auth flow.
    window.location.href = "/login";
  };

  const reportIssue = () => {
    // Report UI will be connected later.
    window.location.href = "/citizen";
  };

  return (
    <div className="landing-page">

      <Navbar
        onReportClick={reportIssue}
        onLoginClick={openLogin}
        onMapClick={openMap}
        onHowItWorksClick={scrollToHowItWorks}
      />

      {/* =========================
          HERO
      ========================= */}

      <main>

        <section className="landing-hero">

          <div className="hero-content">

            <div className="hero-eyebrow">
              <span className="eyebrow-dot"></span>
              CIVIC TECHNOLOGY PLATFORM
            </div>

            <h1>
              Making civic issues
              <span> visible, traceable,</span>
              and accountable.
            </h1>

            <p className="hero-description">
              CivicPulse connects citizens, officers, and administrators
              through one transparent workflow to report, route, resolve,
              and verify civic issues.
            </p>

            <div className="hero-actions">

              <button
                className="hero-primary-btn"
                onClick={reportIssue}
              >
                Report an Issue
                <span>→</span>
              </button>

              <button
                className="hero-secondary-btn"
                onClick={openMap}
              >
                Explore Civic Map
              </button>

            </div>

            {/* Workflow */}
            <div className="hero-workflow">

              <div className="workflow-step active">
                <span>01</span>
                <strong>Report</strong>
              </div>

              <div className="workflow-line"></div>

              <div className="workflow-step">
                <span>02</span>
                <strong>Route</strong>
              </div>

              <div className="workflow-line"></div>

              <div className="workflow-step">
                <span>03</span>
                <strong>Resolve</strong>
              </div>

              <div className="workflow-line"></div>

              <div className="workflow-step">
                <span>04</span>
                <strong>Verify</strong>
              </div>

            </div>

          </div>


          {/* Hero visual */}
          <div className="hero-visual">

            <div className="hero-map-card">

              <div className="map-card-header">
                <div>
                  <span className="map-card-label">
                    CIVICPULSE MAP
                  </span>

                  <strong>
                    Civic Activity
                  </strong>
                </div>

                <span className="live-indicator">
                  <span></span>
                  LIVE
                </span>
              </div>


              <div className="fake-map">

                <div className="map-grid"></div>

                <div className="map-road road-one"></div>
                <div className="map-road road-two"></div>
                <div className="map-road road-three"></div>

                <div className="map-marker marker-one">
                  <span></span>
                </div>

                <div className="map-marker marker-two">
                  <span></span>
                </div>

                <div className="map-marker marker-three">
                  <span></span>
                </div>

                <div className="map-marker marker-four">
                  <span></span>
                </div>

                <div className="map-location-card">
                  <span className="location-dot"></span>

                  <div>
                    <strong>Streetlight Issue</strong>
                    <small>Ward 12 · In Progress</small>
                  </div>
                </div>

              </div>


              <div className="map-card-footer">

                <div>
                  <strong>Issue Map</strong>
                  <span>Location-based civic reporting</span>
                </div>

                <button onClick={openMap}>
                  Open Map →
                </button>

              </div>

            </div>


            {/* Floating status card */}
            <div className="hero-status-card">

              <div className="status-icon">
                ✓
              </div>

              <div>
                <span>VERIFICATION</span>
                <strong>Evidence checked</strong>
              </div>

            </div>

          </div>

        </section>


        {/* =========================
            HOW IT WORKS
        ========================= */}

        <section
          className="how-section"
          id="how-it-works"
        >

          <div className="section-heading">

            <div>
              <span className="section-eyebrow">
                HOW CIVICPULSE WORKS
              </span>

              <h2>
                From report to resolution.
              </h2>
            </div>

            <p>
              A traceable civic workflow designed to make every
              issue easier to follow and verify.
            </p>

          </div>


          <div className="steps-grid">

            <div className="process-card">
              <span className="process-number">01</span>

              <div className="process-icon">
                +
              </div>

              <h3>Report</h3>

              <p>
                Citizens report an issue with its category,
                description, and location.
              </p>

              <span className="process-tag">
                CITIZEN
              </span>
            </div>


            <div className="process-card">
              <span className="process-number">02</span>

              <div className="process-icon">
                →
              </div>

              <h3>Route</h3>

              <p>
                The issue is routed to the appropriate
                department and assigned for action.
              </p>

              <span className="process-tag">
                SYSTEM
              </span>
            </div>


            <div className="process-card">
              <span className="process-number">03</span>

              <div className="process-icon">
                ✓
              </div>

              <h3>Resolve</h3>

              <p>
                Officers work on the issue and submit
                resolution evidence from the field.
              </p>

              <span className="process-tag">
                OFFICER
              </span>
            </div>


            <div className="process-card">
              <span className="process-number">04</span>

              <div className="process-icon">
                ◉
              </div>

              <h3>Verify</h3>

              <p>
                Evidence is checked before the issue
                moves toward final citizen confirmation.
              </p>

              <span className="process-tag">
                VERIFICATION
              </span>
            </div>

          </div>

        </section>


        {/* =========================
            CIVIC ACTIVITY
        ========================= */}

        <section
          className="activity-section"
          id="civic-map"
        >

          <div className="activity-heading">

            <div>
              <span className="section-eyebrow">
                CIVICPULSE
              </span>

              <h2>
                Civic activity, made visible.
              </h2>

              <p>
                Explore reported issues and understand how
                CivicPulse connects location, status, and resolution.
              </p>
            </div>

            <button onClick={openMap}>
              Explore Map →
            </button>

          </div>


          <div className="activity-panel">

            <div className="activity-item">
              <span className="activity-icon orange">
                !
              </span>

              <div>
                <strong>Reported Issues</strong>
                <span>Location-based civic reports</span>
              </div>
            </div>


            <div className="activity-item">
              <span className="activity-icon blue">
                →
              </span>

              <div>
                <strong>In Progress</strong>
                <span>Issues currently being handled</span>
              </div>
            </div>


            <div className="activity-item">
              <span className="activity-icon green">
                ✓
              </span>

              <div>
                <strong>Verified Resolution</strong>
                <span>Evidence checked by the system</span>
              </div>
            </div>

          </div>

          <p className="demo-note">
            Demonstration interface · Data shown here is project/demo context,
            not official municipal statistics.
          </p>

        </section>


        {/* =========================
            FINAL CTA
        ========================= */}

        <section className="final-cta">

          <div>
            <span className="section-eyebrow">
              MAKE YOUR CITY HEARD
            </span>

            <h2>
              See an issue?
              <br />
              Help move it forward.
            </h2>
          </div>

          <button onClick={reportIssue}>
            Report an Issue →
          </button>

        </section>

      </main>

    </div>
  );
};

export default Landing;