// Render the public routes without starting Express or opening a database.
const fs = require("node:fs"),
  ejs = require("ejs"),
  event = require("./event");
const origin = "https://wintercamp.girlsleadingtech.com";
const c = {
  ...event.defaults,
  externalForm: "https://airtable.com/appHv5TOgjkFlK6ed/pagjyXjwgopxYkfW7/form",
  privacy:
    "A parent or guardian should complete registration on Airtable. Airtable hosts the form and processes the information submitted there for the organiser. The camp website does not receive a copy of the answers. Please review the form and Airtable’s privacy policy before entering personal information. The interactive challenges do not send or store your answers.",
};
c.answers = [...c.answers];
c.answers[10] =
  "A real photo is optional. You do not need to provide a photo to participate.";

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
      mentors: require("./visiting-professors.json").filter(
        (m) => m.isPublished,
      ),
      closed: "",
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
