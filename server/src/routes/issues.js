const express = require("express");
const supabase = require("../config/supabase");
const multer = require("multer");
const path = require("path");

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    const allowedExtensions = [".jpg", ".jpeg", ".png", ".webp"];
    const extension = path.extname(file.originalname).toLowerCase();

    if (
      !file.mimetype.startsWith("image/") &&
      !allowedExtensions.includes(extension)
    ) {
      return cb(
        new Error(
          "Only JPG, JPEG, PNG and WEBP images are allowed"
        )
      );
    }

    cb(null, true);
  }
});

router.get("/officer/:officerId", async (req, res) => {
  try {
    const { officerId } = req.params;

    const { data: assignments, error: assignmentError } =
      await supabase
        .from("assignments")
        .select("issue_id, officer_id, assigned_at")
        .eq("officer_id", officerId)
        .is("unassigned_at", null)
        .order("assigned_at", { ascending: false });

    if (assignmentError) {
      console.error("Assignment fetch error:", assignmentError);

      return res.status(500).json({
        status: "error",
        message: assignmentError.message
      });
    }

    if (!assignments || assignments.length === 0) {
      return res.json({
        status: "ok",
        issues: []
      });
    }

    const issueIds = assignments.map(
      (assignment) => assignment.issue_id
    );

    const { data: issues, error: issueError } =
      await supabase
        .from("issues")
        .select(`
          id,
          issue_code,
          category,
          description,
          latitude,
          longitude,
          ward,
          priority,
          status,
          sla_deadline,
          created_at
        `)
        .in("id", issueIds)
        .order("created_at", { ascending: false });

    if (issueError) {
      console.error("Issue fetch error:", issueError);

      return res.status(500).json({
        status: "error",
        message: issueError.message
      });
    }

    return res.json({
      status: "ok",
      issues: issues || []
    });

  } catch (error) {
    console.error("Officer issues error:", error);

    return res.status(500).json({
      status: "error",
      message: "Unexpected server error"
    });
  }
});


const CATEGORY_TO_DEPARTMENT = {
  streetlight: "Electrical",
  pothole: "Roads",
  garbage: "Sanitation",
  drainage: "Sanitation",
  water_leakage: "Water"
};

router.post("/", async (req, res) => {
  try {
    const {
      category,
      description,
      latitude,
      longitude,
      ward
    } = req.body;

    const normalizedCategory =
      typeof category === "string"
        ? category.trim().toLowerCase()
        : "";

    const normalizedDescription =
      typeof description === "string"
        ? description.trim()
        : "";

    const numericLatitude = Number(latitude);
    const numericLongitude = Number(longitude);

    if (
      !normalizedCategory ||
      !normalizedDescription ||
      latitude === undefined ||
      longitude === undefined
    ) {
      return res.status(400).json({
        status: "error",
        message:
          "category, description, latitude and longitude are required"
      });
    }

    if (
      !Number.isFinite(numericLatitude) ||
      numericLatitude < -90 ||
      numericLatitude > 90
    ) {
      return res.status(400).json({
        status: "error",
        message:
          "latitude must be a valid number between -90 and 90"
      });
    }

    if (
      !Number.isFinite(numericLongitude) ||
      numericLongitude < -180 ||
      numericLongitude > 180
    ) {
      return res.status(400).json({
        status: "error",
        message:
          "longitude must be a valid number between -180 and 180"
      });
    }

    if (
      normalizedDescription.length < 5 ||
      normalizedDescription.length > 1000
    ) {
      return res.status(400).json({
        status: "error",
        message:
          "description must be between 5 and 1000 characters"
      });
    }

    const departmentName =
      CATEGORY_TO_DEPARTMENT[normalizedCategory];

    if (!departmentName) {
      return res.status(400).json({
        status: "error",
        message: "Unsupported issue category"
      });
    }

    // Get our demo citizen
    const { data: citizen, error: citizenError } =
      await supabase
        .from("users")
        .select("id")
        .eq("email", "citizen@civicpulse.demo")
        .single();

    if (citizenError || !citizen) {
      console.error(
        "Citizen lookup failed:",
        citizenError
      );

      return res.status(500).json({
        status: "error",
        message: "Demo citizen account not found"
      });
    }

    // Find the department
    const {
      data: department,
      error: departmentError
    } = await supabase
      .from("departments")
      .select("id, name")
      .eq("name", departmentName)
      .single();

    if (departmentError || !department) {
      console.error(
        "Department lookup failed:",
        departmentError
      );

      return res.status(500).json({
        status: "error",
        message: "Department not found"
      });
    }

    // Generate a readable CivicPulse issue ID
    const issueCode =
      `CIV-${Date.now().toString().slice(-6)}`;

    // Set a simple prototype SLA of 48 hours
    const slaDeadline = new Date(
      Date.now() + 48 * 60 * 60 * 1000
    ).toISOString();

    // Create the issue
    const {
      data: issue,
      error: issueError
    } = await supabase
      .from("issues")
      .insert({
        issue_code: issueCode,
        citizen_id: citizen.id,
        category,
        description,
        latitude: numericLatitude,
        longitude: numericLongitude,
        ward: ward || "Ward 12",
        department_id: department.id,
        priority: "MEDIUM",
        status: "ROUTED",
        sla_deadline: slaDeadline
      })
      .select()
      .single();

    if (issueError) {
      console.error(
        "Issue creation failed:",
        issueError
      );

      return res.status(500).json({
        status: "error",
        message: "Could not create issue"
      });
    }

    // Record the first lifecycle event
    const { error: historyError } =
      await supabase
        .from("status_history")
        .insert({
          issue_id: issue.id,
          old_status: "REPORTED",
          new_status: "ROUTED",
          changed_by: citizen.id,
          remarks:
            `Automatically routed to ${department.name}`
        });

    if (historyError) {
      console.error(
        "Status history creation failed:",
        historyError
      );

      return res.status(500).json({
        status: "error",
        message:
          "Issue created but status history could not be recorded",
        issue
      });
    }

    return res.status(201).json({
      status: "ok",
      message: "Issue created successfully",
      issue: {
        id: issue.id,
        issue_code: issue.issue_code,
        category: issue.category,
        department: department.name,
        status: issue.status,
        sla_deadline: issue.sla_deadline
      }
    });

  } catch (error) {
    console.error(
      "Unexpected issue creation error:",
      error
    );

    return res.status(500).json({
      status: "error",
      message: "Unexpected server error"
    });
  }
});


// Assign a routed issue to an officer
router.post("/:issueId/assign", async (req, res) => {
  try {
    const { issueId } = req.params;

    // 1. Find the issue
    const {
      data: issue,
      error: issueError
    } = await supabase
      .from("issues")
      .select("id, status, department_id")
      .eq("id", issueId)
      .single();

    if (issueError || !issue) {
      return res.status(404).json({
        status: "error",
        message: "Issue not found"
      });
    }

    // 2. Find an officer belonging to the routed department
    const {
      data: officer,
      error: officerError
    } = await supabase
      .from("users")
      .select("id, name, department_id")
      .eq("role", "officer")
      .eq("department_id", issue.department_id)
      .limit(1)
      .single();

    if (officerError || !officer) {
      return res.status(404).json({
        status: "error",
        message:
          "No officer available for this department"
      });
    }

    // 3. Create assignment
    const {
      data: assignment,
      error: assignmentError
    } = await supabase
      .from("assignments")
      .insert({
        issue_id: issue.id,
        officer_id: officer.id
      })
      .select()
      .single();

    if (assignmentError) {
      console.error(
        "Assignment creation failed:",
        assignmentError
      );

      return res.status(500).json({
        status: "error",
        message: "Could not create assignment"
      });
    }

    // 4. Update current issue status
    const { error: updateError } =
      await supabase
        .from("issues")
        .update({
          status: "ASSIGNED",
          officer_id: officer.id
        })
        .eq("id", issue.id);

    if (updateError) {
      console.error(
        "Issue status update failed:",
        updateError
      );

      return res.status(500).json({
        status: "error",
        message:
          "Assignment created but issue status update failed"
      });
    }

    // 5. Add audit-history entry
    const { error: historyError } =
      await supabase
        .from("status_history")
        .insert({
          issue_id: issue.id,
          old_status: issue.status,
          new_status: "ASSIGNED",
          changed_by: officer.id,
          remarks:
            `Assigned to ${officer.name}`
        });

    if (historyError) {
      console.error(
        "Status history creation failed:",
        historyError
      );

      return res.status(500).json({
        status: "error",
        message:
          "Issue assigned but status history creation failed"
      });
    }

    // 6. Return clean response
    return res.status(200).json({
      status: "ok",
      message: "Officer assigned successfully",
      assignment: {
        id: assignment.id,
        issue_id: issue.id,
        officer_id: officer.id,
        officer_name: officer.name,
        status: "ASSIGNED",
        assigned_at: assignment.assigned_at
      }
    });

  } catch (error) {
    console.error(
      "Unexpected assignment error:",
      error
    );

    return res.status(500).json({
      status: "error",
      message: "Unexpected server error"
    });
  }
});


// Start work on an assigned issue
router.post("/:issueId/start-work", async (req, res) => {
  try {
    const { issueId } = req.params;

    // Get the issue
    const {
      data: issue,
      error: issueError
    } = await supabase
      .from("issues")
      .select("*")
      .eq("id", issueId)
      .single();

    if (issueError || !issue) {
      return res.status(404).json({
        status: "error",
        message: "Issue not found"
      });
    }

    // Make sure the issue is currently assigned
    if (issue.status !== "ASSIGNED") {
      return res.status(400).json({
        status: "error",
        message:
          `Issue cannot be started because its current status is ${issue.status}`
      });
    }

    // Update issue status
    const {
      data: updatedIssue,
      error: updateError
    } = await supabase
      .from("issues")
      .update({
        status: "IN_PROGRESS",
        updated_at: new Date().toISOString()
      })
      .eq("id", issueId)
      .select()
      .single();

    if (updateError) {
      console.error(
        "Issue update error:",
        updateError
      );

      return res.status(500).json({
        status: "error",
        message:
          "Failed to update issue status"
      });
    }

    // Add audit trail entry
    const { error: historyError } =
      await supabase
        .from("status_history")
        .insert({
          issue_id: issueId,
          old_status: "ASSIGNED",
          new_status: "IN_PROGRESS",
          changed_by: null,
          remarks:
            "Officer started work on the issue"
        });

    if (historyError) {
      console.error(
        "Status history error:",
        historyError
      );

      return res.status(500).json({
        status: "error",
        message:
          "Issue updated but audit trail failed",
        issue: updatedIssue
      });
    }

    return res.json({
      status: "ok",
      message: "Work started successfully",
      issue: updatedIssue
    });

  } catch (error) {
    console.error(
      "Unexpected start-work error:",
      error
    );

    return res.status(500).json({
      status: "error",
      message: "Unexpected server error"
    });
  }
});


// SUBMIT RESOLUTION
router.post("/:issueId/submit-resolution", async (req, res) => {
  try {
    const { issueId } = req.params;

    const {
      latitude,
      longitude,
      photo_url
    } = req.body;

    // Validate GPS
    if (
      latitude === undefined ||
      longitude === undefined
    ) {
      return res.status(400).json({
        status: "error",
        message:
          "Resolution GPS coordinates are required"
      });
    }

    // Get issue
    const {
      data: issue,
      error: issueError
    } = await supabase
      .from("issues")
      .select("*")
      .eq("id", issueId)
      .single();

    if (issueError || !issue) {
      return res.status(404).json({
        status: "error",
        message: "Issue not found"
      });
    }

    // Resolution can only be submitted while work is in progress
    if (issue.status !== "IN_PROGRESS") {
      return res.status(400).json({
        status: "error",
        message:
          `Resolution cannot be submitted because current status is ${issue.status}`
      });
    }

    // Calculate distance between report and resolution locations
    const toRadians = (degrees) =>
      (degrees * Math.PI) / 180;

    const earthRadius = 6371000;

    const lat1 = toRadians(issue.latitude);
    const lat2 = toRadians(Number(latitude));

    const deltaLat = toRadians(
      Number(latitude) - issue.latitude
    );

    const deltaLon = toRadians(
      Number(longitude) - issue.longitude
    );

    const a =
      Math.sin(deltaLat / 2) *
        Math.sin(deltaLat / 2) +
      Math.cos(lat1) *
        Math.cos(lat2) *
        Math.sin(deltaLon / 2) *
        Math.sin(deltaLon / 2);

    const c =
      2 *
      Math.atan2(
        Math.sqrt(a),
        Math.sqrt(1 - a)
      );

    const distance =
      earthRadius * c;

    // Store resolution
    const {
      data: resolution,
      error: resolutionError
    } = await supabase
      .from("resolutions")
      .insert({
        issue_id: issueId,
        officer_id: issue.officer_id,
        latitude: Number(latitude),
        longitude: Number(longitude),
        photo_url: photo_url || null,
        distance_from_report_meters:
          Number(distance.toFixed(2)),
        location_status: "PENDING"
      })
      .select()
      .single();

    if (resolutionError) {
      console.error(
        "Resolution insert error:",
        resolutionError
      );

      return res.status(500).json({
        status: "error",
        message: "Failed to save resolution"
      });
    }

    // Update issue status
    const {
      data: updatedIssue,
      error: updateError
    } = await supabase
      .from("issues")
      .update({
        status: "RESOLUTION_SUBMITTED",
        updated_at: new Date().toISOString()
      })
      .eq("id", issueId)
      .select()
      .single();

    if (updateError) {
      console.error(
        "Issue status update error:",
        updateError
      );

      return res.status(500).json({
        status: "error",
        message:
          "Resolution saved but issue status update failed"
      });
    }

    // Add audit trail
    const { error: historyError } =
      await supabase
        .from("status_history")
        .insert({
          issue_id: issueId,
          old_status: "IN_PROGRESS",
          new_status: "RESOLUTION_SUBMITTED",
          changed_by: issue.officer_id,
          remarks:
            "Officer submitted resolution with location evidence"
        });

    if (historyError) {
      console.error(
        "Status history error:",
        historyError
      );
    }

    return res.json({
      status: "ok",
      message:
        "Resolution submitted successfully",
      distance_meters:
        Number(distance.toFixed(2)),
      resolution,
      issue: updatedIssue
    });

  } catch (error) {
    console.error(
      "Unexpected resolution error:",
      error
    );

    return res.status(500).json({
      status: "error",
      message:
        "Unexpected server error"
    });
  }
});


// VERIFY RESOLUTION LOCATION
router.post("/:issueId/verify-location", async (req, res) => {
  try {
    const { issueId } = req.params;

    // Maximum allowed distance for automatic verification
    const VERIFICATION_RADIUS_METERS = 50;

    // Get issue
    const {
      data: issue,
      error: issueError
    } = await supabase
      .from("issues")
      .select("*")
      .eq("id", issueId)
      .single();

    if (issueError || !issue) {
      return res.status(404).json({
        status: "error",
        message: "Issue not found"
      });
    }

    // Verification is only possible after resolution submission
    if (issue.status !== "RESOLUTION_SUBMITTED") {
      return res.status(400).json({
        status: "error",
        message:
          `Location cannot be verified because current status is ${issue.status}`
      });
    }

    // Get latest resolution
    const {
      data: resolutions,
      error: resolutionError
    } = await supabase
      .from("resolutions")
      .select("*")
      .eq("issue_id", issueId)
      .order("submitted_at", {
        ascending: false
      })
      .limit(1);

    if (resolutionError) {
      console.error(
        "Resolution lookup error:",
        resolutionError
      );

      return res.status(500).json({
        status: "error",
        message:
          "Failed to retrieve resolution"
      });
    }

    if (
      !resolutions ||
      resolutions.length === 0
    ) {
      return res.status(404).json({
        status: "error",
        message:
          "No resolution found for this issue"
      });
    }

    const resolution = resolutions[0];

    const distance =
      Number(
        resolution.distance_from_report_meters
      );

    // Decide verification status
    const isVerified =
      distance <= VERIFICATION_RADIUS_METERS;

    const locationStatus = isVerified
      ? "VERIFIED"
      : "FLAGGED";

    // Update resolution verification status
    const {
      data: updatedResolution,
      error: resolutionUpdateError
    } = await supabase
      .from("resolutions")
      .update({
        location_status: locationStatus
      })
      .eq("id", resolution.id)
      .select()
      .single();

    if (resolutionUpdateError) {
      console.error(
        "Resolution verification update error:",
        resolutionUpdateError
      );

      return res.status(500).json({
        status: "error",
        message:
          "Failed to update resolution verification"
      });
    }

    // If location is verified, move issue forward
    if (isVerified) {
      const {
        data: updatedIssue,
        error: issueUpdateError
      } = await supabase
        .from("issues")
        .update({
          status: "LOCATION_VERIFIED",
          updated_at: new Date().toISOString()
        })
        .eq("id", issueId)
        .select()
        .single();

      if (issueUpdateError) {
        console.error(
          "Issue verification update error:",
          issueUpdateError
        );

        return res.status(500).json({
          status: "error",
          message:
            "Location verified but issue status update failed"
        });
      }

      // Audit trail
      const { error: historyError } =
        await supabase
          .from("status_history")
          .insert({
            issue_id: issueId,
            old_status:
              "RESOLUTION_SUBMITTED",
            new_status:
              "LOCATION_VERIFIED",
            changed_by: null,
            remarks:
              `Resolution location verified. Distance: ${distance} meters`
          });

      if (historyError) {
        console.error(
          "Status history error:",
          historyError
        );
      }

      return res.json({
        status: "ok",
        message:
          "Resolution location verified",
        verified: true,
        distance_meters: distance,
        verification_radius_meters:
          VERIFICATION_RADIUS_METERS,
        resolution: updatedResolution,
        issue: updatedIssue
      });
    }

    // If location is too far away, keep issue pending
    return res.json({
      status: "ok",
      message:
        "Resolution location flagged for review",
      verified: false,
      distance_meters: distance,
      verification_radius_meters:
        VERIFICATION_RADIUS_METERS,
      resolution: updatedResolution,
      issue
    });

  } catch (error) {
    console.error(
      "Unexpected location verification error:",
      error
    );

    return res.status(500).json({
      status: "error",
      message:
        "Unexpected location verification error"
    });
  }
});


// ADMIN - GET RESOLUTIONS REQUIRING REVIEW
router.get("/admin/verification", async (req, res) => {
  try {
    const {
      data: resolutions,
      error
    } = await supabase
      .from("resolutions")
      .select("*")
      .in("location_status", [
        "PENDING",
        "FLAGGED"
      ])
      .order("submitted_at", {
        ascending: false
      });

    if (error) {
      console.error(
        "Verification queue error:",
        error
      );

      return res.status(500).json({
        status: "error",
        message:
          "Failed to load verification queue"
      });
    }

    if (
      !resolutions ||
      resolutions.length === 0
    ) {
      return res.json({
        status: "ok",
        resolutions: []
      });
    }

    // Get related issues
    const issueIds = [
      ...new Set(
        resolutions.map(
          (resolution) =>
            resolution.issue_id
        )
      )
    ];

    const {
      data: issues,
      error: issuesError
    } = await supabase
      .from("issues")
      .select(
        "id, issue_code, category, description, latitude, longitude, ward, priority, status, officer_id, created_at"
      )
      .in("id", issueIds);

    if (issuesError) {
      console.error(
        "Verification issue lookup error:",
        issuesError
      );

      return res.status(500).json({
        status: "error",
        message:
          "Failed to load related issues"
      });
    }

    const issueMap = new Map(
      (issues || []).map(
        (issue) => [
          issue.id,
          issue
        ]
      )
    );

    const verificationQueue =
      resolutions.map(
        (resolution) => ({
          resolution,
          issue:
            issueMap.get(
              resolution.issue_id
            ) || null
        })
      );

    return res.json({
      status: "ok",
      resolutions:
        verificationQueue
    });

  } catch (error) {
    console.error(
      "Unexpected verification queue error:",
      error
    );

    return res.status(500).json({
      status: "error",
      message:
        "Unexpected server error"
    });
  }
});


// CITIZEN - CONFIRM RESOLUTION
router.post(
  "/:issueId/confirm-resolution",
  async (req, res) => {
    try {
      const { issueId } = req.params;
      const { comment } = req.body;

      // Get issue
      const {
        data: issue,
        error: issueError
      } = await supabase
        .from("issues")
        .select("*")
        .eq("id", issueId)
        .single();

      if (issueError || !issue) {
        return res.status(404).json({
          status: "error",
          message: "Issue not found"
        });
      }

      // Citizen can confirm only after location verification
      if (
        issue.status !==
        "LOCATION_VERIFIED"
      ) {
        return res.status(400).json({
          status: "error",
          message:
            `Resolution cannot be confirmed because current status is ${issue.status}`
        });
      }

      // Save citizen feedback
      const {
        error: feedbackError
      } = await supabase
        .from("feedback")
        .insert({
          issue_id: issueId,
          citizen_id:
            issue.citizen_id,
          verified: true,
          comment:
            comment ||
            "Resolution confirmed by citizen"
        });

      if (feedbackError) {
        console.error(
          "Feedback insert error:",
          feedbackError
        );

        return res.status(500).json({
          status: "error",
          message:
            "Failed to save citizen confirmation"
        });
      }

      // Update issue status
      const {
        data: updatedIssue,
        error: updateError
      } = await supabase
        .from("issues")
        .update({
          status:
            "CITIZEN_CONFIRMED",
          updated_at:
            new Date().toISOString()
        })
        .eq("id", issueId)
        .select()
        .single();

      if (updateError) {
        console.error(
          "Citizen confirmation update error:",
          updateError
        );

        return res.status(500).json({
          status: "error",
          message:
            "Confirmation saved but issue status update failed"
        });
      }

      // Audit trail
      const {
        error: historyError
      } = await supabase
        .from("status_history")
        .insert({
          issue_id: issueId,
          old_status:
            "LOCATION_VERIFIED",
          new_status:
            "CITIZEN_CONFIRMED",
          changed_by:
            issue.citizen_id,
          remarks:
            "Citizen confirmed that the reported issue was resolved"
        });

      if (historyError) {
        console.error(
          "Status history error:",
          historyError
        );
      }

      return res.json({
        status: "ok",
        message:
          "Resolution confirmed by citizen",
        issue: updatedIssue
      });

    } catch (error) {
      console.error(
        "Unexpected citizen confirmation error:",
        error
      );

      return res.status(500).json({
        status: "error",
        message:
          "Unexpected citizen confirmation error"
      });
    }
  }
);


// CLOSE ISSUE AFTER CITIZEN CONFIRMATION
router.post("/:issueId/close", async (req, res) => {
  try {
    const { issueId } = req.params;

    // Get issue
    const {
      data: issue,
      error: issueError
    } = await supabase
      .from("issues")
      .select("*")
      .eq("id", issueId)
      .single();

    if (issueError || !issue) {
      return res.status(404).json({
        status: "error",
        message: "Issue not found"
      });
    }

    // Issue can only be closed after citizen confirmation
    if (
      issue.status !==
      "CITIZEN_CONFIRMED"
    ) {
      return res.status(400).json({
        status: "error",
        message:
          `Issue cannot be closed because current status is ${issue.status}`
      });
    }

    // Update issue
    const {
      data: updatedIssue,
      error: updateError
    } = await supabase
      .from("issues")
      .update({
        status: "CLOSED",
        updated_at:
          new Date().toISOString()
      })
      .eq("id", issueId)
      .select()
      .single();

    if (updateError) {
      console.error(
        "Issue close update error:",
        updateError
      );

      return res.status(500).json({
        status: "error",
        message:
          "Failed to close issue"
      });
    }

    // Audit trail
    const {
      error: historyError
    } = await supabase
      .from("status_history")
      .insert({
        issue_id: issueId,
        old_status:
          "CITIZEN_CONFIRMED",
        new_status:
          "CLOSED",
        changed_by:
          issue.citizen_id,
        remarks:
          "Issue closed after citizen confirmation"
      });

    if (historyError) {
      console.error(
        "Status history error:",
        historyError
      );
    }

    return res.json({
      status: "ok",
      message:
        "Issue closed successfully",
      issue: updatedIssue
    });

  } catch (error) {
    console.error(
      "Unexpected issue close error:",
      error
    );

    return res.status(500).json({
      status: "error",
      message:
        "Unexpected issue close error"
    });
  }
});


router.get("/map", async (req, res) => {
  try {
    const {
      data,
      error
    } = await supabase
      .from("issues")
      .select(`
        id,
        issue_code,
        category,
        description,
        latitude,
        longitude,
        ward,
        priority,
        status,
        created_at,
        updated_at
      `)
      .not(
        "latitude",
        "is",
        null
      )
      .not(
        "longitude",
        "is",
        null
      )
      .order(
        "created_at",
        {
          ascending: false
        }
      );

    if (error) {
      console.error(
        "Failed to fetch map issues:",
        error
      );

      return res.status(500).json({
        status: "error",
        message:
          "Failed to fetch map issues"
      });
    }

    res.json({
      status: "ok",
      issues: data
    });

  } catch (error) {
    console.error(
      "Unexpected map error:",
      error
    );

    res.status(500).json({
      status: "error",
      message:
        "Unexpected map error"
    });
  }
});


// CITIZEN - GET ISSUE DETAILS
router.get(
  "/citizen/:issueId",
  async (req, res) => {
    try {
      const { issueId } =
        req.params;

      const {
        data: issue,
        error: issueError
      } = await supabase
        .from("issues")
        .select(
          "id, issue_code, category, description, latitude, longitude, ward, priority, status, photo_url, created_at, updated_at"
        )
        .eq("id", issueId)
        .single();

      if (issueError || !issue) {
        return res.status(404).json({
          status: "error",
          message:
            "Issue not found"
        });
      }

      // Get latest resolution if one exists
      const {
        data: resolutions,
        error: resolutionError
      } = await supabase
        .from("resolutions")
        .select(
          "id, latitude, longitude, photo_url, distance_from_report_meters, location_status, submitted_at"
        )
        .eq("issue_id", issueId)
        .order(
          "submitted_at",
          {
            ascending: false
          }
        )
        .limit(1);

      if (resolutionError) {
        console.error(
          "Citizen resolution lookup error:",
          resolutionError
        );

        return res.status(500).json({
          status: "error",
          message:
            "Failed to load resolution details"
        });
      }

      return res.json({
        status: "ok",
        issue,
        resolution:
          resolutions &&
          resolutions.length > 0
            ? resolutions[0]
            : null
      });

    } catch (error) {
      console.error(
        "Unexpected citizen issue error:",
        error
      );

      return res.status(500).json({
        status: "error",
        message:
          "Unexpected citizen issue error"
      });
    }
  }
);


// Upload evidence photo for an issue
router.post(
  "/:issueId/evidence",
  upload.single("evidence"),
  async (req, res) => {
    try {
      const { issueId } =
        req.params;

      if (!req.file) {
        return res.status(400).json({
          status: "error",
          message:
            "Evidence image is required"
        });
      }

      // Check that the issue exists
      const {
        data: issue,
        error: issueError
      } = await supabase
        .from("issues")
        .select(
          "id, issue_code"
        )
        .eq("id", issueId)
        .single();

      if (issueError || !issue) {
        return res.status(404).json({
          status: "error",
          message:
            "Issue not found"
        });
      }

      const fileExtension =
        path.extname(
          req.file.originalname
        ).toLowerCase() ||
        ".jpg";

      const mimeTypes = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp"
      };

      const contentType =
        mimeTypes[fileExtension] ||
        req.file.mimetype;

      const filePath =
        `issues/${issueId}/${Date.now()}${fileExtension}`;

      const {
        error: uploadError
      } = await supabase.storage
        .from(
          "civicpulse-evidence"
        )
        .upload(
          filePath,
          req.file.buffer,
          {
            contentType,
            upsert: false
          }
        );

      if (uploadError) {
        console.error(
          "Evidence upload failed:",
          uploadError
        );

        return res.status(500).json({
          status: "error",
          message:
            "Evidence upload failed"
        });
      }

      return res.status(201).json({
        status: "ok",
        message:
          "Evidence uploaded successfully",
        evidence: {
          issue_id: issue.id,
          issue_code:
            issue.issue_code,
          storage_path:
            filePath,
          file_name:
            req.file.originalname,
          content_type:
            contentType,
          size_bytes:
            req.file.size
        }
      });

    } catch (error) {
      console.error(
        "Unexpected evidence upload error:",
        error
      );

      return res.status(500).json({
        status: "error",
        message:
          "Unexpected server error"
      });
    }
  }
);

module.exports = router;