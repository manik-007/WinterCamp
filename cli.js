const { db, init, purge } = require("./base"),
  bcrypt = require("bcryptjs"),
  { z } = require("zod");
async function run() {
  await init();
  if (process.argv[2] === "purge") return purge();
  if (process.argv[2] !== "admin") return;
  const { input, password, select } = await import("@inquirer/prompts");
  const name = z
    .string()
    .trim()
    .min(1)
    .max(100)
    .parse(await input({ message: "Name" }));
  const email = z
    .email()
    .parse((await input({ message: "Email" })).trim().toLowerCase());
  const role = await select({
    message: "Access",
    choices: ["SUPER_ADMIN", "REVIEWER"],
  });
  const p = await password({ message: "Password (14–72 bytes)", mask: true });
  if (
    p.length < 14 ||
    Buffer.byteLength(p) > 72 ||
    p !== (await password({ message: "Repeat password", mask: true }))
  )
    throw Error("Check password length and match");
  await db.adminUser.create({
    data: { name, email, role, passwordHash: await bcrypt.hash(p, 12) },
  });
  console.log("Administrator created");
}
run().finally(() => db.$disconnect());
