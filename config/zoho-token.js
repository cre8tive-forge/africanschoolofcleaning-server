import axios from "axios";
import dotenv from "dotenv";
dotenv.config();


async function getRefreshToken() {
  const CLIENT_ID = '1000.0X19Q5AH3GCQ9O3DZA7ATKHHYOLTVX';
  const CLIENT_SECRET = 'f95c1fdd4deba835c5559861d6988e83d8ba4a2cd5';
  const REDIRECT_URI = "http://localhost:5173/callback";
  const CODE =
    "1000.c5e57dd15bf760d726222e04bf9b8120.58bb21a1b71b4aa87f47e5271f8f300f";

  try {
    const response = await axios.post(
      "https://accounts.zoho.com/oauth/v2/token",
      null,
      {
        params: {
          grant_type: "authorization_code",
          client_id: CLIENT_ID,
          client_secret: CLIENT_SECRET,
          redirect_uri: REDIRECT_URI,
          code: CODE,
        },
      },
    );

    console.log("✅ SUCCESS:");
    console.log(response.data);
  } catch (error) {
    console.error("❌ ERROR:");
    console.error(error.response?.data || error.message);
  }
}

getRefreshToken();
