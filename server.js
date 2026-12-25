const express = require("express"),
  helmet = require("helmet"),
  { rateLimit } = require("express-rate-limit"),
  crypto = require("node:crypto"),
  fs = require("node:fs/promises"),
  path = require("node:path"),
  bcrypt = require("bcryptjs"),
  { z } = require("zod"),
  sharp = require("sharp"),
  multer = require("multer"),
  {
    db,
    defaults,
    init,
    config,
    now,
    timing,
    date,
    availability,
    audit,
    erase,
    purge,
    uploads,
    hash,
    statuses,
    houses,
    verify,
    fields,
    avatars,
    steps,
    consents,
    days,
    questions,
  } = require("./base");
const app = express(),
  origin = new URL(process.env.ORIGIN).origin,
  secure = origin.startsWith("https:"),
  cookie = { httpOnly: true, sameSite: "strict", secure, path: "/" };
if (process.env.NODE_ENV === "production" && !secure)
  throw Error("Set an HTTPS origin");
if (process.env.TRUST_LOOPBACK === "1") app.set("trust proxy", "loopback");
app.locals = {
  ...app.locals,
  origin,
  fields,
  avatars,
  steps,
  consents,
  days,
  questions,
  houses,
  statuses,
  verify,
};
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", "blob:"],
        styleSrc: ["'self'"],
        scriptSrc: ["'self'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: secure ? [] : null,
      },
    },
  }),
);
app.enable("case sensitive routing");
app.use(express.static("public"));
app.get("/gsap.min.js", (r,s)=>s.sendFile(path.resolve("node_modules/gsap/dist/gsap.min.js")));
for (const font of ["cinzel", "nunito", "cormorant-garamond"])
  app.use(
    "/fonts",
    express.static("node_modules/@fontsource/" + font + "/files"),
  );
function fail(message, status = 400) {
  throw Object.assign(new Error(message), { safe: true, status });
}
const limit = (limit) =>
  rateLimit({
    windowMs: 900000,
    limit,
    handler: () =>
      fail("Too many attempts. Please try again in 15 minutes.", 429),
  });
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (
    req.method !== "GET" &&
    req.method !== "HEAD" &&
    req.headers.origin !== origin
  )
    fail("Please reload the page and try again.", 403);
  req.cookies = Object.fromEntries(
    (req.headers.cookie || "").split(/; */).map((s) => s.split("=")),
  );
  if (/admin|success|api/.test(req.path))
    res.set("X-Robots-Tag", "noindex, nofollow");
  next();
});
app.use(express.json({ limit: "80kb" }));
app.get("/robots.txt", (r, s) =>
  s
    .type("text")
    .send(
      "User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /registration-success\nSitemap: " +
        origin +
        "/sitemap.xml",
    ),
);
app.get("/sitemap.xml", (r, s) =>
  s
    .type("xml")
    .send(
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        ["", "register", "terms", "privacy", "safety"]
          .map((p) => "<url><loc>" + origin + "/" + p + "</loc></url>")
          .join("") +
        "</urlset>",
    ),
);
const mentors = () =>
  db.mentor.findMany({
    where: { isPublished: true },
    orderBy: { displayOrder: "asc" },
  });
app.get("/api/event", async (r, s) => {
  let c = await config();
  s.json({ ...c, closed: await availability(c) });
});
app.get("/api/mentors", async (r, s) => s.json(await mentors()));
const clean = (n) =>
  z
    .string()
    .trim()
    .min(1)
    .max(n)
    .regex(/^[^\x00-\x08\x0b-\x1f]*$/);
const schema = {};
for (const f of fields) {
  let v =
    f.key === "age"
      ? z.number().int().min(8).max(16)
      : f.options.length
        ? z.enum(f.options)
        : f.key === "guardianEmail"
          ? z.email().max(254).toLowerCase()
          : f.key === "guardianPhone"
            ? z.string().regex(/^\+[1-9]\d{7,14}$/)
            : clean(f.key === "additionalMessage" ? 200 : 100);
  schema[f.key] = f.multi
    ? z
        .array(v)
        .min(1)
        .max(f.options.length)
        .refine((x) => new Set(x).size === x.length)
    : f.optional
      ? v.or(z.literal("")).optional()
      : v;
}
const application = z.strictObject({
  ...schema,
  avatar: z.enum(avatars).optional(),
  permissions: z.array(z.boolean()).length(8),
  revision: z.string(),
});
const upload = multer({
  limits: {
    files: 1,
    fileSize: 3145728,
    fields: 1,
    fieldSize: 20000,
    parts: 3,
  },
}).single("portrait");
app.post("/api/register", limit(25), upload, async (r, s) => {
  let raw;
  try {
    raw = JSON.parse(r.body.data);
  } catch {
    fail("Please check your application.");
  }
  const { permissions, revision, ...data } = application.parse(raw);
  if (!permissions.slice(0, 5).every(Boolean))
    fail("Please confirm the required permissions.");
  const id = crypto.randomUUID(),
    applicationNumber =
      "WC-" + crypto.randomBytes(7).toString("hex").toUpperCase();
  const fingerprint = hash(
    JSON.stringify([
      data.studentName.normalize("NFKC").toLowerCase().replace(/\s+/g, " "),
      data.guardianEmail,
    ]),
  );
  let file, buffer;
  if (r.file) {
    if (data.avatar) fail("Please choose one portrait.");
    try {
      const image = sharp(r.file.buffer, {
        limitInputPixels: 20000000,
        failOn: "warning",
      });
      const meta = await image.metadata();
      if (
        !["jpeg", "png", "webp"].includes(meta.format) ||
        meta.pages > 1 ||
        r.file.mimetype !== "image/" + meta.format
      )
        throw Error();
      buffer = await image
        .rotate()
        .resize(512, 512, { fit: "cover" })
        .webp()
        .toBuffer();
    } catch {
      fail("Please choose a valid JPEG, PNG or WebP under 3 MB.");
    }
    file = crypto.randomUUID() + ".webp";
    await fs.writeFile(uploads + "/" + file, buffer, { flag: "wx" });
  }
  try {
    await db.$transaction(async (d) => {
      const row = await d.eventSettings.findUniqueOrThrow({ where: { id: 1 } }),
        c = row.config;
      if (revision !== row.updatedAt.toISOString())
        fail("Camp details changed. Reload and review the current terms.", 409);
      const closed = await availability(c, d);
      if (closed) fail(closed, 409);
      await d.application.create({
        data: {
          ...data,
          id,
          applicationNumber,
          fingerprint,
          picture: file
            ? {
                create: {
                  storagePath: file,
                  mimeType: "image/webp",
                  fileSize: buffer.length,
                },
              }
            : undefined,
          consents: {
            create: permissions.map((granted, i) => ({
              granted,
              consentType: consents[i].replace("Winter Camp 2027", c.eventName),
              policyVersion: [
                c.privacyPolicyVersion,
                c.termsVersion,
                c.safetyVersion,
              ].join("/"),
            })),
          },
        },
      });
      await audit(d, null, "Submitted", id);
    });
  } catch (e) {
    if (file) await fs.rm(uploads + "/" + file, { force: true });
    if (e.code === "P2002")
      fail(
        "An application with these details may already exist. Please contact the organiser.",
        409,
      );
    throw e;
  }
  s.cookie("receipt", applicationNumber, { ...cookie, maxAge: 900000 })
    .status(201)
    .json({ applicationNumber });
});
const dummy = bcrypt.hashSync(crypto.randomUUID(), 12);
app.post("/api/admin/login", limit(10), async (r, s) => {
  const { email, password } = z
    .strictObject({
      email: z.email().toLowerCase(),
      password: z.string().min(1).max(72),
    })
    .parse(r.body);
  const u = await db.adminUser.findUnique({ where: { email } });
  if (
    Buffer.byteLength(password) > 72 ||
    !(await bcrypt.compare(password, u?.passwordHash || dummy)) ||
    !u
  )
    fail("Check your email and password.", 401);
  const token = crypto.randomBytes(32).toString("hex");
  await db.session.create({
    data: {
      hash: hash(token),
      adminId: u.id,
      expires: new Date(Date.now() + 14400000),
    },
  });
  await audit(db, u.id, "Signed in", u.id, "admin");
  s.cookie("camp", token, { ...cookie, maxAge: 14400000 }).json({ ok: true });
});
app.use(["/admin", "/api/admin"], async (r, s, next) => {
  if (r.originalUrl.split("?")[0] === "/admin/login") return next();
  const session = await db.session.findUnique({
    where: { hash: hash(r.cookies.camp || "") },
    include: { admin: true },
  });
  if (
    !session ||
    session.expires <= new Date() ||
    !["SUPER_ADMIN", "REVIEWER"].includes(session.admin.role)
  ) {
    if (r.baseUrl === "/admin") return s.redirect("/admin/login");
    fail("Sign in again to continue.", 401);
  }
  r.user = session.admin;
  s.locals.superuser = r.user.role === "SUPER_ADMIN";
  if (
    !s.locals.superuser &&
    (/^\/(settings|export|mentors)/i.test(r.path) || r.method === "DELETE")
  )
    fail("Administrator access required.", 403);
  next();
});
app.post("/api/admin/logout", async (r, s) => {
  await db.session.deleteMany({ where: { hash: hash(r.cookies.camp) } });
  s.clearCookie("camp", cookie).json({ ok: true });
});
const admin = "/api/admin",
  apps = admin + "/applications",
  pick = (keys) => Object.fromEntries(keys.map((k) => [k, true]));
const columns = [
  "applicationNumber",
  "studentName",
  "age",
  "classLevel",
  "city",
  "guardianName",
  "status",
  "guardianVerificationStatus",
  "createdAt",
  "house",
  "availability",
  "referralSource",
  "interests",
];
app.locals.columns = columns;
const filters = [
  "age",
  "classLevel",
  "city",
  "status",
  "guardianVerificationStatus",
  "availability",
  "referralSource",
  "interests",
  "house",
];
app.locals.filters = filters;
async function list(q) {
  const query = z.record(z.string(), z.string().max(30000)).parse(q);
  const rows = await db.application.findMany({
    select: pick(["id", ...columns]),
    orderBy: { createdAt: "desc" },
  });
  return rows.filter(
    (a) =>
      filters.every(
        (k) =>
          !query[k] ||
          (k === "interests"
            ? a[k].includes(query[k])
            : String(a[k] ?? "").toLowerCase() === query[k].toLowerCase()),
      ) &&
      (!query.q ||
        columns.some((k) =>
          String(a[k]).toLowerCase().includes(query.q.toLowerCase()),
        )),
  );
}
async function stats() {
  const c = await config(),
    rows = await db.application.findMany({
      select: pick([
        "createdAt",
        "age",
        "classLevel",
        "interests",
        "learningGoals",
        "deviceType",
        "referralSource",
        "availability",
        "status",
        "guardianVerificationStatus",
      ]),
      orderBy: { createdAt: "asc" },
    });
  let charts = {};
  for (const key of Object.keys(rows[0] || {})) {
    const counts = new Map();
    for (const row of rows)
      for (const value of [].concat(
        key === "createdAt"
          ? date(c, row.createdAt.toISOString()).toISODate()
          : row[key],
      ))
        counts.set(value, (counts.get(value) || 0) + 1);
    charts[key] = Object.fromEntries(counts);
  }
  const x = charts.status || {},
    accepted = x.ACCEPTED || 0;
  return {
    totals: {
      Applications: rows.length,
      Today: charts.createdAt?.[now(c).toISODate()] || 0,
      "Pending review": (x.SUBMITTED || 0) + (x.UNDER_REVIEW || 0),
      Accepted: accepted,
      Waitlisted: x.WAITLISTED || 0,
      Rejected: x.REJECTED || 0,
      "Available seats": Math.max(0, c.capacity - accepted),
      Verified: charts.guardianVerificationStatus?.VERIFIED || 0,
    },
    charts,
  };
}
async function detail(id, user) {
  const a = await db.application.findUnique({
    where: { id: z.uuid().parse(id) },
    include: {
      picture: { select: { id: true } },
      notes: { include: { admin: { select: { name: true } } } },
      consents: true,
    },
  });
  if (!a) fail("Application not found.", 404);
  delete a.fingerprint;
  await audit(db, user.id, "Viewed", id);
  return {
    ...a,
    history: await db.auditLog.findMany({
      where: { targetId: id },
      orderBy: { createdAt: "desc" },
    }),
  };
}
function root(r, s, next) {
  if (!s.locals.superuser) fail("Administrator access required.", 403);
  next();
}
app.get(admin + "/stats", async (r, s) => s.json(await stats()));
app.get(apps, async (r, s) => s.json(await list(r.query)));
app.get(apps + "/:id", async (r, s) =>
  s.json(await detail(r.params.id, r.user)),
);
app.get(admin + "/media/:id", async (r, s) => {
  const p = await db.profilePicture.findUniqueOrThrow({
    where: { id: z.uuid().parse(r.params.id) },
  });
  if (!/^[a-f0-9-]{36}\.webp$/.test(p.storagePath)) fail("Invalid file.", 404);
  await audit(db, r.user.id, "Viewed portrait", p.applicationId);
  s.sendFile(path.resolve(uploads, p.storagePath));
});
app.patch(apps + "/:id", async (r, s) => {
  const id = z.uuid().parse(r.params.id);
  const { note, withdraw, ...patch } = z
    .strictObject({
      status: z.enum(statuses).optional(),
      guardianVerificationStatus: z.enum(verify).optional(),
      house: z.enum(houses).nullable().optional(),
      note: clean(1500).optional(),
      withdraw: z.uuid().optional(),
    })
    .parse(r.body);
  await db.$transaction(async (d) => {
    const a = await d.application.findUniqueOrThrow({ where: { id } });
    const actions = [];
    if (
      patch.guardianVerificationStatus &&
      patch.guardianVerificationStatus !== a.guardianVerificationStatus
    ) {
      if (!s.locals.superuser)
        fail("Administrator verification required.", 403);
      patch.guardianVerifiedBy =
        patch.guardianVerificationStatus === "VERIFIED" ? r.user.id : null;
      patch.guardianVerifiedAt = patch.guardianVerifiedBy ? new Date() : null;
      actions.push("Guardian check " + patch.guardianVerificationStatus);
    }
    if (a.status === "WITHDRAWN" && patch.status && patch.status !== a.status)
      fail("Withdrawn applications cannot be reopened.");
    if (withdraw) {
      const record = await d.consentRecord.findFirstOrThrow({
        where: {
          id: withdraw,
          applicationId: id,
          granted: true,
          withdrawnAt: null,
        },
      });
      await d.consentRecord.update({
        where: { id: withdraw },
        data: { withdrawnAt: new Date() },
      });
      if (!consents.slice(5).includes(record.consentType))
        patch.status = "WITHDRAWN";
      actions.push("Consent withdrawn " + withdraw);
    }
    const status = patch.status || a.status;
    if (status === "ACCEPTED") {
      if (
        a.guardianVerificationStatus !== "VERIFIED" ||
        (patch.guardianVerificationStatus &&
          patch.guardianVerificationStatus !== "VERIFIED")
      )
        fail(
          "Verify guardian permission in a separate step before acceptance.",
        );
      if (
        a.status !== status &&
        (await d.application.count({ where: { status } })) >=
          (await config(d)).capacity
      )
        fail("All seats are filled.");
    } else {
      if (patch.house) fail("Assign a house after acceptance.");
      patch.house = null;
    }
    if (status === "WITHDRAWN")
      await d.consentRecord.updateMany({
        where: { applicationId: id, granted: true, withdrawnAt: null },
        data: { withdrawnAt: new Date() },
      });
    if (note) {
      patch.notes = { create: { adminId: r.user.id, note } };
      actions.push("Added note");
    }
    if (status !== a.status) actions.push(status);
    if ("house" in patch && patch.house !== a.house)
      actions.push("House " + (patch.house || "removed"));
    await d.application.update({ where: { id }, data: patch });
    await audit(d, r.user.id, actions.join(", ") || "Saved", id);
  });
  s.json({ ok: true });
});
app.delete(apps + "/:id", root, async (r, s) => {
  await erase(z.uuid().parse(r.params.id), r.user.id);
  s.json({ ok: true });
});
app.get(admin + "/export", root, async (r, s) => {
  const rows = await list(r.query),
    ids = r.query.ids?.split(","),
    keys = columns.filter(
      (k) =>
        !["guardianName", "city", "interests"].includes(k) &&
        (!r.query.fields || r.query.fields.split(",").includes(k)),
    );
  if (!keys.length) fail("Select export columns.");
  function cell(v) {
    let t = String(v ?? "");
    return (
      '"' +
      (/^[\s\uFEFF]*[=+@-]/.test(t) ? "'" : "") +
      t.replaceAll('"', '""') +
      '"'
    );
  }
  await audit(db, r.user.id, "Exported " + keys.join(", "), "csv", "export");
  s.attachment("camp.csv").send(
    [
      keys.join(","),
      ...rows
        .filter((a) => !ids || ids.includes(a.id))
        .map((a) => keys.map((k) => cell(a[k])).join(",")),
    ].join("\r\n"),
  );
});
const rules = Object.fromEntries(
  Object.entries(defaults).map(([k, v]) => [
    k,
    typeof v === "boolean" ? z.boolean() : clean(300),
  ]),
);
Object.assign(rules, {
  capacity: z.number().int().min(1).max(10000),
  retentionDays: z.number().int().min(1).max(3650),
  contactEmail: z.email().or(z.literal("")),
  contactPhone: z.string().regex(/^(\+[\d ()-]{7,25})?$/),
  announcementText: z.string().max(300),
  answers: z.array(clean(800)).length(13),
  privacy: clean(8000),
  terms: clean(8000),
  safety: clean(8000),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  dailyStartTime: z.iso.time({ precision: -1 }),
  dailyEndTime: z.iso.time({ precision: -1 }),
  registrationDeadline: z.string().regex(/^(\d{4}-\d\d-\d\dT\d\d:\d\d)?$/),
});
app.get(admin + "/settings", root, async (r, s) => s.json(await config()));
app.patch(admin + "/settings", root, async (r, s) => {
  const previous = await config(),
    c = z.strictObject(rules).parse({ ...previous, ...r.body });
  const { start, end, deadline } = timing(c);
  if (previous.platform !== c.platform && c.answers[5] === previous.answers[5])
    c.answers[5] = "Live sessions run on " + c.platform + ".";
  if (
    previous.contactEmail !== c.contactEmail &&
    c.answers[12] === previous.answers[12]
  )
    c.answers[12] = c.contactEmail
      ? "Email " + c.contactEmail + "."
      : defaults.answers[12];
  if (
    !start.isValid ||
    !end.isValid ||
    !deadline.isValid ||
    deadline > start ||
    c.dailyEndTime <= c.dailyStartTime ||
    start.plus({ days: 6 }).toISODate() !== c.endDate
  )
    fail(
      "Use seven consecutive days, valid hours, timezone and a deadline no later than opening class.",
    );
  if (c.reviewed && !c.contactEmail)
    fail("Provide an official email before approving the policies.");
  for (const [k, v] of Object.entries({
    privacy: "privacyPolicyVersion",
    terms: "termsVersion",
    safety: "safetyVersion",
  }))
    if (c[k] !== previous[k] && c[v] === previous[v])
      fail("Update the " + k + " version when editing its text.");
  if (
    c.capacity < (await db.application.count({ where: { status: "ACCEPTED" } }))
  )
    fail("Capacity is below the accepted count.");
  await db.$transaction([
    db.eventSettings.update({ where: { id: 1 }, data: { config: c } }),
    audit(db, r.user.id, "Updated settings", "1", "settings"),
  ]);
  s.json(c);
});
const mentor = z.strictObject({
  name: clean(100),
  designation: clean(100),
  organisation: clean(100),
  sessionTopic: clean(200),
  biography: clean(1000),
  profilePicture: z.string().regex(/^\/[a-zA-Z0-9_-]+\.(png|webp|jpg)$/),
  displayOrder: z.number().int().min(0),
  isPublished: z.boolean(),
});
app.get(admin + "/mentors", root, async (r, s) =>
  s.json(await db.mentor.findMany()),
);
for (const method of ["post", "patch", "delete"])
  app[method](
    admin + "/mentors" + (method === "post" ? "" : "/:id"),
    root,
    async (r, s) => {
      const id = r.params.id
          ? z.uuid().parse(r.params.id)
          : crypto.randomUUID(),
        where = { id };
      const data = method === "delete" ? null : mentor.parse(r.body);
      if (data)
        await fs
          .access("public" + data.profilePicture)
          .catch(() => fail("Add the approved image to public first."));
      await db.$transaction([
        !data
          ? db.mentor.delete({ where })
          : method === "post"
            ? db.mentor.create({ data: { ...data, id } })
            : db.mentor.update({ where, data }),
        audit(db, r.user.id, method, id, "mentor"),
      ]);
      s.json({ ok: true });
    },
  );
app.get(
  [
    "/",
    "/register",
    "/registration-success",
    "/privacy",
    "/terms",
    "/safety",
    "/admin",
    "/admin/login",
    "/admin/settings",
    "/admin/applications",
    "/admin/applications/:id",
  ],
  async (r, s) => {
    const route = r.path.replace(/\/$/, "") || "/",
      row = await db.eventSettings.findUniqueOrThrow({ where: { id: 1 } }),
      c = row.config;
    const receipt = r.cookies.receipt;
    if (
      route === "/registration-success" &&
      (!/^WC-[A-F0-9]{14}$/.test(receipt) ||
        !(await db.application.count({
          where: { applicationNumber: receipt },
        })))
    )
      return s.redirect("/");
    const management = route.startsWith("/admin");
    s.render("page.ejs", {
      route,
      c,
      ...timing(c),
      closed: await availability(c),
      revision: row.updatedAt.toISOString(),
      receipt,
      management,
      mentors:
        route === "/"
          ? await mentors()
          : route === "/admin/settings"
            ? await db.mentor.findMany()
            : [],
      summary: route === "/admin" ? await stats() : null,
      application: r.params.id ? await detail(r.params.id, r.user) : null,
      rows: route === "/admin/applications" ? await list(r.query) : [],
      query: r.query,
    });
  },
);
app.use((e, r, s, next) => {
  const status = e.safe
    ? e.status
    : e instanceof z.ZodError ||
        e instanceof multer.MulterError ||
        e.type === "entity.parse.failed"
      ? 400
      : e.code === "P2025"
        ? 404
        : 503;
  const message = e.safe
    ? e.message
    : e instanceof multer.MulterError
      ? "Upload one image up to 3 MB."
      : status === 400
        ? "Please check " +
          (e.issues?.[0]?.path.join(" ") || "the fields") +
          " and try again."
        : status === 404
          ? "Record not found."
          : "Unable to complete this request. Please try again later.";
  if (status === 503) console.error(e.code || e.name);
  s.status(status);
  if (r.path.startsWith("/api/")) s.json({ error: message });
  else s.type("text").send(message);
});
async function main() {
  await fs.mkdir(uploads, { recursive: true, mode: 0o700 });
  await init();
  await purge();
  setInterval(
    () => purge().catch(() => console.error("Retention task failed")),
    3600000,
  ).unref();
  app.listen(Number(process.env.PORT || 3000), "127.0.0.1", () =>
    console.log("Ready " + origin),
  );
}
main();
