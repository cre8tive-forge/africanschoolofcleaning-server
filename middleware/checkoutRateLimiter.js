import { RateLimiterRedis } from "rate-limiter-flexible";
import { redisClient } from "../config/redis.js";

const checkoutLimiter = new RateLimiterRedis({
  storeClient: redisClient,
  useRedisPackage: true,
  keyPrefix: "asces_checkout",
  points: 8,
  duration: 10 * 60,
  blockDuration: 10 * 60,
});

export const checkoutRateLimiter = async (req, res, next) => {
  try {
    if (!redisClient?.isReady) {
      return res.status(503).json({
        error: true,
        message: "Checkout is temporarily unavailable. Please try again shortly.",
      });
    }

    await checkoutLimiter.consume(req.ip);
    return next();
  } catch (error) {
    if (typeof error?.msBeforeNext !== "number") {
      console.error("Checkout limiter error:", error.message);
      return res.status(503).json({
        error: true,
        message: "Checkout is temporarily unavailable. Please try again shortly.",
      });
    }

    const retryAfter = Math.ceil(error.msBeforeNext / 1000);
    res.setHeader("Retry-After", String(retryAfter));
    return res.status(429).json({
      error: true,
      retryAfter,
      message: `Too many checkout attempts. Please wait ${retryAfter} seconds.`,
    });
  }
};
