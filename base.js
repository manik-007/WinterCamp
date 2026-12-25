process.umask(0o077);
const { PrismaClient } = require("@prisma/client"),
  db = new PrismaClient(),
  { DateTime: D } = require("luxon"),
  { z } = require("zod"),
  content = require("./content"),
  fs = require("node:fs/promises"),
  crypto = require("node:crypto");
const {defaults,houses,statuses,verify,date,now,timing}=require("./event");
const init = () =>
  db.eventSettings.upsert({
    where: { id: 1 },
    create: { config: defaults },
    update: {},
  });
const config = async (d = db) =>
  (await d.eventSettings.findUniqueOrThrow({ where: { id: 1 } })).config;
async function availability(c, d = db) {
  let { deadline, start } = timing(c);
  if (process.env.NODE_ENV === "production" && (!c.reviewed || !c.contactEmail))
    return "Registration will open after organiser review.";
  if (!c.registrationOpen || now(c) > deadline.endOf("minute") || now(c) >= start)
    return "Registration is closed.";
  if (
    (await d.application.count({ where: { status: "ACCEPTED" } })) >= c.capacity
  )
    return "All seats are filled.";
  return "";
}
const uploads = process.env.UPLOAD_DIR || "private/uploads";
const audit = (d, adminId, action, targetId, targetType = "application") =>
  d.auditLog.create({ data: { adminId, action, targetId, targetType } });
async function erase(id, adminId) {
  const a = await db.$transaction(async (d) => {
    const row = await d.application.delete({
      where: { id },
      include: { picture: true },
    });
    await audit(d, adminId, "Deleted", id);
    return row;
  });
  if (a.picture)
    await fs.rm(uploads + "/" + a.picture.storagePath, { force: true });
}
async function purge() {
  const c = await config();
  if (now(c) > timing(c).end.plus({ days: c.retentionDays }))
    for (const a of await db.application.findMany({ select: { id: true } }))
      await erase(a.id, null);
  await db.session.deleteMany({ where: { expires: { lt: new Date() } } });
}
const hash = (v) => crypto.createHash("sha256").update(v).digest("hex");
module.exports = {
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
  ...content,
};
