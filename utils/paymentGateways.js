import axios from "axios";

const isLive = process.env.NODE_ENV === "production";

const PAYSTACK_SECRET_KEY = () =>
  isLive
    ? process.env.PAYSTACK_SECRET_KEY_LIVE
    : process.env.PAYSTACK_SECRET_KEY_TEST;

const FLUTTERWAVE_SECRET_KEY = () =>
  isLive
    ? process.env.FLUTTERWAVE_SECRET_KEY_LIVE
    : process.env.FLUTTERWAVE_SECRET_KEY_TEST;

const KORAPAY_SECRET_KEY = () =>
  isLive
    ? process.env.KORAPAY_SECRET_KEY_LIVE
    : process.env.KORAPAY_SECRET_KEY_TEST;

export const GATEWAY_MAP = {
  paystack: "Paystack",
  flutterwave: "Flutterwave",
  korapay: "Korapay",
  storeCredit: "Store Credit",
};

export const verifyPaystack = async (reference) => {
  const { data } = await axios.get(
    `https://api.paystack.co/transaction/verify/${reference}`,
    { headers: { Authorization: `Bearer ${PAYSTACK_SECRET_KEY()}` } },
  );

  if (!data.status || data.data?.status !== "success") {
    console.log(`${data.status} ${reference}`);
    // throw new Error("Paystack payment could not be verified.");
  }

  return {
    amount: data.data.amount / 100,
    currency: data.data.currency,
    method: data.data.channel,
    paidAt: data.data.paid_at,
  };
};

export const verifyFlutterwave = async (transactionId) => {
  const { data } = await axios.get(
    `https://api.flutterwave.com/v3/transactions/${transactionId}/verify`,
    { headers: { Authorization: `Bearer ${FLUTTERWAVE_SECRET_KEY()}` } },
  );

  if (!data.status || data.data?.status?.toLowerCase() !== "successful") {
    throw new Error("Flutterwave payment could not be verified.");
  }

  return {
    amount: data.data.amount,
    currency: data.data.currency,
    method: data.data.payment_type,
    paidAt: new Date(),
  };
};

export const verifyKorapay = async (reference) => {
  const { data } = await axios.get(
    `https://api.korapay.com/merchant/api/v1/charges/${reference}`,
    { headers: { Authorization: `Bearer ${KORAPAY_SECRET_KEY()}` } },
  );

  const charge = data?.data;

  if (!data.status || charge?.status !== "success") {
    throw new Error("Korapay payment could not be verified.");
  }

  return {
    amount: charge.amount,
    currency: charge.currency || "NGN",
    method: charge.payment_method || "Korapay",
    paidAt: charge.paid_at || new Date(),
  };
};
