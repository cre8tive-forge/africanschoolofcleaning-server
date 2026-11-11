import { RateLimiterRedis } from "rate-limiter-flexible";
import { redisClient } from "../config/redis.js";

const limiter = new RateLimiterRedis({
  storeClient: redisClient,
  useRedisPackage: true,
  keyPrefix: "asces_portal_write",
  points: 20,
  duration: 60,
  blockDuration: 60,
});

export const portalWriteLimiter = async (req, res, next) => {
  try {
    if (!redisClient?.isReady) {
      return res.status(503).json({
        error: true,
        message: "This action is temporarily unavailable. Please try again shortly.",
      });
    }
    await limiter.consume(`${req.ip}:${req.user?.sub || "guest"}`);
    return next();
  } catch (error) {
    if (typeof error?.msBeforeNext !== "number") {
      return res.status(503).json({
        error: true,
        message: "This action is temporarily unavailable. Please try again shortly.",
      });
    }
    const retryAfter = Math.ceil(error.msBeforeNext / 1000);
    res.setHeader("Retry-After", String(retryAfter));
    return res.status(429).json({
      error: true,
      message: `Too many requests. Please wait ${retryAfter} seconds.`,
    });
  }
};
