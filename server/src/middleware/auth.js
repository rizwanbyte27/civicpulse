const supabase = require("../config/supabase");

async function requireAuth(req, res, next) {
  try {
    const authorization =
      req.headers.authorization;

    if (!authorization) {
      return res.status(401).json({
        status: "error",
        message: "Authentication required"
      });
    }

    const parts =
      authorization.split(" ");

    if (
      parts.length !== 2 ||
      parts[0].toLowerCase() !== "bearer"
    ) {
      return res.status(401).json({
        status: "error",
        message: "Invalid authorization header"
      });
    }

    const accessToken = parts[1];

    const {
      data: authData,
      error: authError
    } = await supabase.auth.getUser(accessToken);

    if (
      authError ||
      !authData?.user
    ) {
      return res.status(401).json({
        status: "error",
        message: "Invalid or expired authentication token"
      });
    }

    const authUser =
      authData.user;

    const {
      data: profile,
      error: profileError
    } = await supabase
      .from("users")
      .select(
        `
        id,
        name,
        email,
        role,
        department_id,
        auth_user_id
        `
      )
      .eq(
        "auth_user_id",
        authUser.id
      )
      .single();

    if (
      profileError ||
      !profile
    ) {
      console.error(
        "CivicPulse profile lookup failed:",
        profileError
      );

      return res.status(403).json({
        status: "error",
        message:
          "Authenticated user does not have a CivicPulse profile"
      });
    }

    req.auth = {
      user: authUser,
      profile
    };

    next();
  } catch (error) {
    console.error(
      "Authentication middleware error:",
      error
    );

    return res.status(500).json({
      status: "error",
      message:
        "Authentication service error"
    });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.auth?.profile) {
      return res.status(401).json({
        status: "error",
        message: "Authentication required"
      });
    }

    const userRole =
      req.auth.profile.role;

    if (
      !allowedRoles.includes(userRole)
    ) {
      return res.status(403).json({
        status: "error",
        message: "Access denied"
      });
    }

    next();
  };
}

module.exports = {
  requireAuth,
  requireRole
};