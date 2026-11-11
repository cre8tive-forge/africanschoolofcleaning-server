
import { RateLimiterRedis } from "rate-limiter-flexible";
import { redisClient } from "../config/redis.js";

if (!redisClient) {
  throw new Error("Redis client is not configured.");
}

export const loginLimiter = new RateLimiterRedis({
  storeClient: redisClient,
  useRedisPackage: true,
  keyPrefix: "asces_login_protection",
  points: 3,
  duration: 60,
  blockDuration: 90,
});

export const loginRateLimiter = async (req, res, next) => {
  try {
    if (!redisClient.isReady) {
      return res.status(503).json({
        error: true,
        code: "SECURITY_SERVICE_UNAVAILABLE",
        field: null,
        message: "Login is temporarily unavailable. Please try again shortly.",
      });
    }

    await loginLimiter.consume(req.ip);

    return next();
  } catch (error) {
    if (typeof error?.msBeforeNext !== "number") {
      console.error("Login limiter error:", error.message);

      return res.status(503).json({
        error: true,
        code: "SECURITY_SERVICE_UNAVAILABLE",
        field: null,
        message: "Login is temporarily unavailable. Please try again shortly.",
      });
    }

    const retryAfter = Math.ceil(error.msBeforeNext / 1000);

    res.setHeader("Retry-After", String(retryAfter));

    return res.status(429).json({
      error: true,
      code: "LOGIN_RATE_LIMITED",
      field: null,
      retryAfter,
      message: `Too many login attempts. Please wait ${retryAfter} seconds before trying again.`,
    });
  }
};
