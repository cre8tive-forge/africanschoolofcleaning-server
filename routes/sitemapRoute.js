import express from "express";
import { Blog } from "../models/Blog.js";
import { Course } from "../models/Course.js";

const router = express.Router();
const baseUrl = "https://www.africanschoolofcleaning.com";

const staticUrls = [
  "/",
  "/about",
  "/schools",
  "/schools/professional-cleaning",
  "/schools/cleaning-business",
  "/schools/environmental-sustainability",
  "/schools/professional-staff-development",
  "/courses",
  "/consultation",
  "/blog",
  "/faq",
  "/gallery",
  "/testimonials",
  "/events",
  "/events/africa-cleaning-summit",
  "/events/masterclass-lagos",
  "/events/masterclass-abuja",
  "/events/masterclass-ghana",
  "/waitlist",
  "/free-learning",
  "/contact",
  "/learning",
  "/terms",
  "/privacy",
];

const urlNode = (path, updatedAt) => `
  <url>
    <loc>${baseUrl}${path}</loc>
    ${updatedAt ? `<lastmod>${new Date(updatedAt).toISOString()}</lastmod>` : ""}
  </url>`;

router.get("/sitemap.xml", async (_req, res) => {
  try {
    const [posts, courses] = await Promise.all([
      Blog.find({ status: "published" }).select("slug updatedAt").lean(),
      Course.find({ published: true }).select("slug updatedAt").lean(),
    ]);

    const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${staticUrls.map((path) => urlNode(path)).join("")}
${posts
  .filter((post) => post.slug)
  .map((post) => urlNode(`/blog/${encodeURIComponent(post.slug)}`, post.updatedAt))
  .join("")}
${courses
  .filter((course) => course.slug)
  .map((course) => urlNode(`/courses/${encodeURIComponent(course.slug)}`, course.updatedAt))
  .join("")}
</urlset>`;

    res.status(200).type("application/xml").send(sitemap);
  } catch (error) {
    console.error("Sitemap error:", error.message);
    res.status(500).type("text/plain").send("Unable to generate sitemap");
  }
});

router.get("/robots.txt", (_req, res) => {
  res.type("text/plain").send(`User-agent: *
Allow: /
Disallow: /portal
Disallow: /account
Disallow: /admin
Disallow: /staff
Disallow: /super-admin
Disallow: /content

Sitemap: ${baseUrl}/sitemap.xml
`);
});

export default router;
