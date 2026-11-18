import { createClient } from "redis";

const redisUrl = process.env.REDIS_URL?.trim();
export const redisClient = redisUrl
  ? createClient({
      url: redisUrl,
      socket: {
        reconnectStrategy(retries) {
          return Math.min(retries * 500, 5000);
        },
      },
    })
  : null;
if (redisClient) {
  redisClient.on("error", (error) => {
    console.error("Redis connection error:", error.message);
  });
}

export const connectRedis = async () => {
  console.log("Connecting to Redis....");
  if (!redisClient) {
    throw new Error(
      "REDIS_URL is missing. Configure Redis before starting the server ❌.",
    );
  }

  if (!redisClient.isOpen) {
    await redisClient.connect();
  }

  if (!redisClient.isReady) {
    throw new Error("Redis is not ready ❌.");
  }

  console.log("Redis connected successfully ✅.");
};
