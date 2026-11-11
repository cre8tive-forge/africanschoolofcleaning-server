
import jwt from "jsonwebtoken";

const verifyToken = (req, res, next) => {
  const token = req.cookies?.auth_token;

  if (!token) {
    return res.status(401).json({
      error: true,
      code: "AUTH_TOKEN_MISSING",
      message: "Please sign in to continue.",
    });
  }

  if (
    !process.env.JWT_SECRET ||
    process.env.JWT_SECRET.length < 32
  ) {
    console.error("JWT_SECRET is missing or invalid.");

    return res.status(500).json({
      error: true,
      message: "Internal server error.",
    });
  }

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET,
      {
        algorithms: ["HS256"],
        issuer: "asces-africa",
        audience: "asces-africa-users",
      }
    );

    if (!decoded.sub) {
      return res.status(401).json({
        error: true,
        message: "Invalid authentication token.",
      });
    }

    req.user = decoded;

    return next();

  } catch (error) {
    return res.status(401).json({
      error: true,
      code: "AUTH_TOKEN_INVALID",
      message: "Your session has expired. Please sign in again.",
    });
  }
};

export default verifyToken;
