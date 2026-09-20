const express = require("express");
const cors = require("cors");
require("dotenv").config();

const supabase = require("./config/supabase");
const issuesRouter = require("./routes/issues");
const authRouter = require("./routes/auth");

const app = express();

const PORT = process.env.PORT || 5000;

const CLIENT_ORIGIN =
  process.env.CLIENT_ORIGIN ||
  "http://localhost:5173";

app.use(
  cors({
    origin: CLIENT_ORIGIN
  })
);

app.use(
  express.json({
    limit: "2mb"
  })
);

app.use("/api/issues", issuesRouter);

app.use("/api/auth", authRouter);

app.get("/", (req, res) => {
  res.json({
    message: "CivicPulse API is running"
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "CivicPulse API"
  });
});

app.get("/api/test-db", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("departments")
      .select("id, name")
      .order("name");

    if (error) {
      console.error(
        "Database test failed:",
        error
      );

      return res.status(500).json({
        status: "error",
        message: "Database connection failed"
      });
    }

    res.json({
      status: "ok",
      message:
        "Database connection successful",
      departments: data
    });
  } catch (error) {
    console.error(
      "Unexpected database error:",
      error
    );

    res.status(500).json({
      status: "error",
      message:
        "Unexpected database error"
    });
  }
});

app.use("/api", (req, res) => {
  res.status(404).json({
    status: "error",
    message: "API endpoint not found"
  });
});

app.use(
  (error, req, res, next) => {
    console.error(
      "Unhandled server error:",
      error
    );

    res.status(500).json({
      status: "error",
      message: "Internal server error"
    });
  }
);

app.listen(
  PORT,
  "0.0.0.0",
  () => {
    console.log(
      `CivicPulse API running on http://localhost:${PORT}`
    );
  }
);