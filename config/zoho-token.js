import axios from "axios";
import dotenv from "dotenv";
dotenv.config();


async function getRefreshToken() {
  const CLIENT_ID = '1000.ZG45HQT3JS7L0NTL5161DFFZRH2SKX';
  const CLIENT_SECRET = '46127afffd5e775ec101300906bdcda0b262575e97';
  const REDIRECT_URI = "http://localhost:5173/callback";
  const CODE =
    "1000.0076687a0bc6ba7589519da5226203f3.e3f559abc06953782f06d3f54a7c28c2";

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
