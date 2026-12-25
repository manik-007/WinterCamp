// Render the public routes without starting Express or opening a database.
const fs = require("node:fs"),
  ejs = require("ejs"),
  event = require("./event");
const origin = "https://wintercamp.girlsleadingtech.com";
const c = { ...event.defaults, registrationOpen: false };
const pages = ["/", "/register", "/privacy", "/terms", "/safety"];
async function build() {
  fs.rmSync("dist", { recursive: true, force: true });
  fs.cpSync("public", "dist", { recursive: true });
  fs.mkdirSync("dist/fonts", { recursive: true });
  for (const [, name] of fs
    .readFileSync("public/camp.css", "utf8")
    .matchAll(/\/fonts\/([\w-]+\.woff2)/g)) {
    const font = name.split("-latin-")[0];
    fs.copyFileSync(
      "node_modules/@fontsource/" + font + "/files/" + name,
      "dist/fonts/" + name,
    );
  }
  fs.copyFileSync("node_modules/gsap/dist/gsap.min.js", "dist/gsap.min.js");
  for (const route of pages) {
    const html = await ejs.renderFile("views/page.ejs", {
      ...event,
      ...event.timing(c),
      c,
      route,
      origin,
      management: false,
      mentors: [],
      closed: "Registration is not open yet.",
    });
    fs.writeFileSync(
      "dist/" + (route === "/" ? "index" : route.slice(1)) + ".html",
      html,
    );
  }
  fs.writeFileSync(
    "dist/robots.txt",
    "User-agent: *\nAllow: /\nSitemap: " + origin + "/sitemap.xml",
  );
  fs.writeFileSync(
    "dist/sitemap.xml",
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      pages.map((p) => "<url><loc>" + origin + p + "</loc></url>").join("") +
      "</urlset>",
  );
}
build().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
