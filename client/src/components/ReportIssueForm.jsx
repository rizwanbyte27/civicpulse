import { useEffect, useState } from "react";
import { api, errorMessage } from "../lib/api";
import { checkPhoto, uploadPhoto } from "../lib/uploadPhoto";

// Must match CATEGORY_TO_DEPARTMENT in backend/issues/services.py
const CATEGORIES = [
  { value: "pothole", label: "Pothole or damaged road" },
  { value: "streetlight", label: "Streetlight not working" },
  { value: "garbage", label: "Garbage not collected" },
  { value: "drainage", label: "Blocked drain or sewage" },
  { value: "water_leakage", label: "Water pipe leakage" },
];

const EMPTY_FORM = { category: "", description: "", latitude: "", longitude: "", ward: "" };

function checkForm(form) {
  if (!CATEGORIES.some((c) => c.value === form.category)) return "Please choose what kind of issue it is.";
  const description = form.description.trim();
  if (description.length < 10) return "Please describe the issue in at least 10 characters.";
  if (description.length > 1000) return "Please keep the description under 1000 characters.";
  const lat = Number(form.latitude);
  const lng = Number(form.longitude);
  if (form.latitude === "" || !Number.isFinite(lat) || lat < -90 || lat > 90) return "Please add a valid location (latitude).";
  if (form.longitude === "" || !Number.isFinite(lng) || lng < -180 || lng > 180) return "Please add a valid location (longitude).";
  if (form.ward.trim().length > 50) return "Ward name must be under 50 characters.";
  return null;
}

/* Lets a citizen report a new civic issue, with location and an optional photo. */
export default function ReportIssueForm({ onReported }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState("");
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!photo) {
      setPreview("");
      return undefined;
    }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const update = (field) => (event) => setForm({ ...form, [field]: event.target.value });

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setError("Your browser can't share its location. Please type the coordinates.");
      return;
    }
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setForm((current) => ({
          ...current,
          latitude: position.coords.latitude.toFixed(6),
          longitude: position.coords.longitude.toFixed(6),
        }));
        setLocating(false);
      },
      (geoError) => {
        setError(
          geoError.code === 1
            ? "Location permission was denied. Allow location access, or type the coordinates."
            : "Your location couldn't be found. Please try again or type the coordinates."
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const choosePhoto = (event) => {
    const file = event.target.files?.[0] || null;
    const problem = file ? checkPhoto(file) : null;
    setError(problem || "");
    setPhoto(problem ? null : file);
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    const problem = checkForm(form);
    if (problem) {
      setError(problem);
      return;
    }

    setBusy(true);
    try {
      const photoUrl = photo ? await uploadPhoto(photo) : "";
      const response = await api.post("/issues", {
        category: form.category,
        description: form.description.trim(),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        ward: form.ward.trim(),
        photo_url: photoUrl,
      });
      const issue = response.data.issue;
      setSuccess(`Reported as ${issue.issue_code}. It has been sent to the ${issue.department} department.`);
      setForm(EMPTY_FORM);
      setPhoto(null);
      setOpen(false);
      onReported?.(issue);
    } catch (submitError) {
      setError(errorMessage(submitError, "Your report couldn't be sent. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <div className="cp-card cp-report-cta">
        <div>
          <strong>See a problem in your area?</strong>
          <p>Report a pothole, broken streetlight, garbage, drainage or water leak.</p>
          {success && <p className="cp-alert cp-alert-ok" role="status">{success}</p>}
        </div>
        <button type="button" className="cp-button" onClick={() => { setOpen(true); setSuccess(""); }}>
          + Report an issue
        </button>
      </div>
    );
  }

  return (
    <form className="cp-card cp-report-form" onSubmit={submit} noValidate>
      <div className="cp-report-head">
        <h2>Report a civic issue</h2>
        <button type="button" className="cp-link" onClick={() => setOpen(false)}>Cancel</button>
      </div>

      <label className="cp-field">
        <span>What kind of issue is it?</span>
        <select value={form.category} onChange={update("category")} required>
          <option value="">Choose one</option>
          {CATEGORIES.map((category) => (
            <option key={category.value} value={category.value}>{category.label}</option>
          ))}
        </select>
      </label>

      <label className="cp-field">
        <span>Describe it</span>
        <textarea
          value={form.description}
          onChange={update("description")}
          rows={4}
          maxLength={1000}
          placeholder="For example: Large pothole outside the bus stop on Sector 19 road"
          required
        />
        <small>{form.description.trim().length} / 1000</small>
      </label>

      <div className="cp-field">
        <span>Where is it?</span>
        <button type="button" className="cp-button cp-button-light" onClick={useMyLocation} disabled={locating}>
          {locating ? "Finding your location…" : "📍 Use my current location"}
        </button>
        <div className="cp-two-columns">
          <input inputMode="decimal" placeholder="Latitude" value={form.latitude} onChange={update("latitude")} aria-label="Latitude" />
          <input inputMode="decimal" placeholder="Longitude" value={form.longitude} onChange={update("longitude")} aria-label="Longitude" />
        </div>
      </div>

      <label className="cp-field">
        <span>Ward (optional)</span>
        <input value={form.ward} onChange={update("ward")} maxLength={50} placeholder="For example: Ward 12" />
      </label>

      <label className="cp-field">
        <span>Photo (optional, helps the department find it)</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={choosePhoto} />
      </label>
      {preview && <img className="cp-photo-preview" src={preview} alt="Selected issue" />}

      {error && <p className="cp-alert cp-alert-error" role="alert">{error}</p>}

      <button type="submit" className="cp-button cp-button-wide" disabled={busy}>
        {busy ? "Sending your report…" : "Submit report"}
      </button>
    </form>
  );
}
