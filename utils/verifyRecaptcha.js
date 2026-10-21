import axios from "axios";

export async function verifyRecaptcha(captchaToken) {
  if (!captchaToken) return false;

  const secretKey = process.env.RECAPTCHA_SECRET_KEY;

  if (!secretKey) {
    throw new Error("RECAPTCHA_SECRET_KEY is not configured.");
  }

  try {
    const { data } = await axios.post(
      "https://www.google.com/recaptcha/api/siteverify",
      null,
      {
        params: {
          secret: secretKey,
          response: captchaToken,
        },
        timeout: 10000,
      },
    );

    return data?.success === true;
  } catch (error) {
    console.error(
      "reCAPTCHA verification error:",
      error.response?.data || error.message,
    );

    return false;
  }
}
