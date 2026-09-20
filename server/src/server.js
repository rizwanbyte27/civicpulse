const express = require("express");
const cors = require("cors");
require("dotenv").config();
const supabase = require("./config/supabase");
const issuesRouter = require("./routes/issues");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

app.use("/api/issues", issuesRouter);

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
      console.error("Database test failed:", error);
      return res.status(500).json({
        status: "error",
        message: "Database connection failed"
      });
    }

    res.json({
      status: "ok",
      message: "Database connection successful",
      departments: data
    });
  } catch (error) {
    console.error("Unexpected database error:", error);

    res.status(500).json({
      status: "error",
      message: "Unexpected database error"
    });
  }
});

app.listen(PORT, () => {
  console.log(`CivicPulse API running on http://localhost:${PORT}`);
});