
import axios from "axios";

export async function verifyRecaptcha(captchaToken) {
  const secretKey = process.env.RECAPTCHA_SECRET_KEY;

  if (!captchaToken || !secretKey) {
    return false;
  }

  try {
    const response = await axios.post(
      "https://www.google.com/recaptcha/api/siteverify",
      new URLSearchParams({
        secret: secretKey,
        response: captchaToken,
      })
    );

    return response.data.success === true;
  } catch (error) {
    console.error(
      "reCAPTCHA verification error:",
      error.response?.data || error.message
    );

    return false;
  }
}
