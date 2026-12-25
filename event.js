const { DateTime: D } = require("luxon");
const defaults = {
  eventName: "Winter Camp 2027",
  eventDescription:
    "Three live classes, three days of challenges on Hogwarts and a family graduation showcase.",
  startDate: "2026-12-28",
  endDate: "2027-01-03",
  dailyStartTime: "11:00",
  dailyEndTime: "13:00",
  timezone: "Asia/Kolkata",
  platform: "Google Meet",
  organiserName: "Girls Leading Tech",
  capacity: 30,
  registrationOpen: true,
  registrationDeadline: "2026-12-27T23:59",
  announcementText: "Apply by 27 December 2026 at 11:59 PM IST",
  contactEmail: "girlsleadingtech@gmail.com",
  contactPhone: "",
  retentionDays: 90,
  privacyPolicyVersion: "1.0",
  termsVersion: "1.0",
  safetyVersion: "1.0",
  reviewed: false,
  privacy:
    "We use application details to review eligibility, contact guardians and run camp. Authorised reviewers can see responses and optional portraits. Portraits are private. With separate permission, we may use one for an internal camp passport. We do not publish registration portraits or use advertising trackers. Optional permissions do not affect selection. Guardians may request access, correction, withdrawal or deletion using the reference from their application.",
  safety:
    "Approved adults supervise age-appropriate sessions. Cameras are optional. No child needs to message a mentor privately. Keep meeting links private and tell a trusted adult immediately about any uncomfortable encounter. Guardians can report concerns to the organiser. Never share passwords, identity documents or home addresses.",
  terms:
    "A parent or legal guardian must apply. An application does not guarantee a seat. Admission requires a separate guardian check. Be kind, follow facilitator instructions and respect other children’s privacy. Do not record, photograph or share sessions. Participation is free.",
  answers: [
    "A virtual camp for exploring interests beyond the classroom through creative challenges, technology and teamwork.",
    "School students aged 8 to 16, including girls and boys.",
    "Yes, Winter Camp is completely free.",
    "Activities start with introductions. Bring your curiosity.",
    "No. You can join from your phone. A laptop is optional.",
    "Join the three live classes on Google Meet. Use Hogwarts, our camp communication platform, to talk with your house and complete assignments.",
    "Tell us your preferred language when you apply. Session languages will be confirmed with guardians.",
    "Yes. Every student who participates will receive a participation certificate.",
    "Yes. Talk to your parent or guardian and get their permission before applying. Ask them to complete the registration form with you.",
    "The team reviews applications and contacts guardians. Seats are limited. Optional permissions do not influence selection.",
    "No. Choose an illustrated avatar or leave the portrait blank.",
    "Yes! Parents can attend the final showcase and graduation ceremony alongside their children.",
    "Email the organising team at girlsleadingtech@gmail.com.",
  ],
};
const statuses =
    "SUBMITTED UNDER_REVIEW SHORTLISTED ACCEPTED WAITLISTED REJECTED WITHDRAWN".split(
      " ",
    ),
  houses = ["Phoenix", "Aurora", "Polaris", "Evergreen"],
  verify = ["PENDING", "VERIFIED", "FAILED"];
const now = (c) => D.now().setZone(c.timezone),
  date = (c, s) => D.fromISO(s, { zone: c.timezone });
function timing(c) {
  const start = date(c, c.startDate + "T" + c.dailyStartTime),
    end = date(c, c.endDate + "T" + c.dailyEndTime);
  return {
    start,
    end,
    dates:
      start.toFormat(
        start.year !== end.year
          ? "d LLL yyyy"
          : start.month !== end.month
            ? "d LLL"
            : "d",
      ) +
      "–" +
      end.toFormat("d LLLL yyyy"),
    hours:
      start.toFormat("h:mm a") +
      " – " +
      end.toFormat("h:mm a") +
      " " +
      (c.timezone === "Asia/Kolkata" ? "IST" : c.timezone),
    deadline: c.registrationDeadline ? date(c, c.registrationDeadline) : start,
  };
}
module.exports = {
  defaults,
  houses,
  statuses,
  verify,
  date,
  now,
  timing,
  ...require("./content.json"),
};
