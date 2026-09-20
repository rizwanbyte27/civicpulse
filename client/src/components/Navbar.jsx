import React, { useState } from "react";
import { Menu, X, Map, Info, LogIn, Plus } from "lucide-react";
import "./Navbar.css";

const Navbar = ({
  onReportClick,
  onLoginClick,
  onMapClick,
  onHowItWorksClick,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  const handleNavigation = (callback) => {
    setMenuOpen(false);

    if (callback) {
      callback();
    }
  };

  return (
    <header className="navbar">
      <div className="navbar-container">

        {/* Logo */}
        <button
          className="navbar-brand"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          <span className="brand-mark">CP</span>

          <span className="brand-name">
            Civic<span>Pulse</span>
          </span>
        </button>


        {/* Desktop Navigation */}
        <nav className="desktop-nav">

          <button onClick={() => handleNavigation(onMapClick)}>
            <Map size={17} />
            Map
          </button>

          <button onClick={() => handleNavigation(onHowItWorksClick)}>
            <Info size={17} />
            How It Works
          </button>

        </nav>


        {/* Desktop Actions */}
        <div className="navbar-actions">

          <button
            className="login-btn"
            onClick={() => handleNavigation(onLoginClick)}
          >
            <LogIn size={17} />
            Login
          </button>

          <button
            className="report-btn"
            onClick={() => handleNavigation(onReportClick)}
          >
            <Plus size={17} />
            Report Issue
          </button>

        </div>


        {/* Mobile Menu Button */}
        <button
          className="mobile-menu-btn"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle navigation"
        >
          {menuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>

      </div>


      {/* Mobile Navigation */}
      {menuOpen && (
        <div className="mobile-nav">

          <button onClick={() => handleNavigation(onMapClick)}>
            <Map size={18} />
            Map
          </button>

          <button onClick={() => handleNavigation(onHowItWorksClick)}>
            <Info size={18} />
            How It Works
          </button>

          <button onClick={() => handleNavigation(onLoginClick)}>
            <LogIn size={18} />
            Login
          </button>

          <button
            className="mobile-report-btn"
            onClick={() => handleNavigation(onReportClick)}
          >
            <Plus size={18} />
            Report Issue
          </button>

        </div>
      )}

    </header>
  );
};

export default Navbar;