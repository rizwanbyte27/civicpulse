const express = require("express");

const {
  requireAuth
} = require("../middleware/auth");

const router = express.Router();

router.get(
  "/me",
  requireAuth,
  (req, res) => {
    res.json({
      status: "ok",
      user: {
        id: req.auth.user.id,
        email: req.auth.user.email
      },
      profile: req.auth.profile
    });
  }
);

module.exports = router;