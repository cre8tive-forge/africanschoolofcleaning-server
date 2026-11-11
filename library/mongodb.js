import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".env") });

const connectToDatabase = async () => {
  try {
    if (mongoose.connection.readyState === 1) return;
    console.log("Connecting to ASCES database....");
    await mongoose.connect(process.env.MONGO_URI, {
      dbName: "ASCES-database",
    });
    console.log("ASCES database connection successful ✅");
  } catch (error) {
    console.log("ASCES database connection failed ❌", error);
    throw error;
  }
};

export default connectToDatabase;
