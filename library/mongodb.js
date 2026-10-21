import mongoose from "mongoose";
import dotenv from "dotenv";
dotenv.config();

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
  }
};

export default connectToDatabase;
