import mongoose from "mongoose";
import { SiteSetting } from "../models/SiteSetting.js";
const MONGO_URI = process.env.MONGO_URI;

const seedData = {
  name: "Nishwa Scents",
  email: "info@africanschoolofcleaning.com",
  website: "www.nishwascents.com",
  mapLink: "https://maps.app.goo.gl/cpgr8RY89u8rTU9C9",
  phones: ["+2348024653332", "+2349045862649"],
  address:
    "block B10, near express link, 2nd gate, Zuba spare parts market, FCT, Abuja.",
  socialLinks: {
    facebook: "",
    instagram: "",
    twitter: "",
    snapchat: "",
    tiktok: "",
    whatsapp: "",
  },
  navlinks: [
    { name: "Home", url: "/" },
    { name: "Shop", url: "/shop" },
    { name: "Blog", url: "/blog" },
    { name: "FAQs", url: "/frequently-asked-questions" },
  ],
  footerLinks: {
    about: [
      { name: "SHOP", url: "/shop" },
      { name: "BRANDS", url: "/brands" },
      { name: "SITEMAP", url: "/sitemap" },
      { name: "CONTACT", url: "/contact" },
    ],
    shop: [
      { name: "MY CART", url: "/cart" },
      { name: "CHECKOUT", url: "/checkout" },
      { name: "MY ACCOUNT", url: "account" },
      { name: "WISHLIST", url: "/account/wishlist" },
    ],
    help: [
      { name: "FAQS", url: "/frequently-asked-questions" },
      { name: "TERMS", url: "/terms-of-service" },
      { name: "PRIVACY", url: "/privacy-policy" },
      { name: "REFUNDS", url: "/refunds" },
    ],
  },
  categories: [
    {
      name: "Women",
      url: "/women",
      dropdown: [
        { name: "Perfumes", url: "/women/perfumes" },
        { name: "Body Care", url: "/women/body-care" },
        { name: "Deodorants", url: "/women/deodorants" },
        { name: "Best Sellers", url: "/women/best-sellers" },
        { name: "New Arrivals", url: "/women/new" },
      ],
    },
    {
      name: "Men",
      url: "/men",
      dropdown: [
        { name: "Perfumes", url: "/men/perfumes" },
        { name: "Body Care", url: "/men/body-care" },
        { name: "Deodorants", url: "/men/deodorants" },
        { name: "Best Sellers", url: "/men/best-sellers" },
        { name: "New Arrivals", url: "/men/new" },
      ],
    },
    {
      name: "Unisex",
      url: "/unisex",
      dropdown: [
        { name: "Perfumes", url: "/unisex/perfumes" },
        { name: "Perfume Oils", url: "/unisex/oils" },
        { name: "Best Sellers", url: "/unisex/best-sellers" },
        { name: "New Arrivals", url: "/unisex/new" },
      ],
    },
    { name: "Shop", url: "/shop", dropdown: [] },
    {
      name: "Perfumes",
      url: "/perfumes",
      dropdown: [
        { name: "All Perfumes", url: "/perfumes" },
        { name: "Niche", url: "/perfumes/niche" },
        { name: "Best Sellers", url: "/perfumes/best-sellers" },
        { name: "Trending", url: "/perfumes/trending" },
        { name: "New Arrivals", url: "/perfumes/new" },
      ],
    },
    {
      name: "Body Care",
      url: "/body-care",
      dropdown: [
        { name: "Body Care", url: "/body-care" },
        { name: "Deodorants", url: "/deodorants" },
        { name: "Perfume Oils", url: "/oils" },
      ],
    },
    {
      name: "Home Scents",
      url: "/home-scents",
      dropdown: [
        { name: "Diffusers", url: "/diffusers" },
        { name: "Scented Candles", url: "/candles" },
        { name: "Home Fragrance", url: "/home-scents" },
        { name: "Perfume Oils", url: "/oils" },
      ],
    },
    {
      name: "New",
      url: "/new",
      dropdown: [
        { name: "New Arrivals", url: "/new" },
        { name: "New Perfumes", url: "/new/perfumes" },
        { name: "New Home Scents", url: "/new/home-scents" },
      ],
    },
    {
      name: "Gifts",
      url: "/gifts",
      dropdown: [
        { name: "Gift Sets", url: "/gifts/sets" },
        { name: "Gifts for Her", url: "/gifts/for-her" },
        { name: "Gifts for Him", url: "/gifts/for-him" },
        { name: "Unisex Gifts", url: "/gifts/unisex" },
      ],
    },
    { name: "Sale", url: "/sale", dropdown: [] },
  ],
};

async function run() {
  await mongoose.connect(MONGO_URI);
  const existing = await SiteSetting.findOne();

  if (existing) {
    console.log(
      "SiteSetting document already exists — merging in navigation/footer data only, leaving branding/contact fields untouched.",
    );
    await SiteSetting.findByIdAndUpdate(existing._id, {
      navlinks: seedData.navlinks,
      footerLinks: seedData.footerLinks,
      categories: seedData.categories,
    });
  } else {
    await SiteSetting.create(seedData);
    console.log("Created new SiteSetting document with full seed data.");
  }

  console.log("Done.");
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
