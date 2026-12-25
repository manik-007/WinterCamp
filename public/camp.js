const $ = (s) => document.querySelector(s),
  all = (s) => Array.from(document.querySelectorAll(s)),
  error = $("#error");
function warn(message, input) {
  error.textContent = message;
  error.hidden = false;
  if (input) {
    input.setAttribute("aria-describedby", "error");
    input.focus();
  }
}
document.addEventListener("input", () => (error.hidden = true));
error.onclick = () => (error.hidden = true);
async function request(url, method = "POST", data = {}) {
  const isForm = data instanceof FormData;
  const response = await fetch(url, {
    method,
    headers: isForm ? {} : { "Content-Type": "application/json" },
    body: isForm ? data : JSON.stringify(data),
  });
  if (!response.ok) {
    if (response.status === 401 && !url.endsWith("login"))
      location.assign("/admin/login");
    throw Error((await response.json()).error || "Try again later.");
  }
  return response.json();
}
const menu = $("#menu");
if (menu) {
  menu.onclick = () =>
    menu.setAttribute("aria-expanded", $("#nav").classList.toggle("open"));
  $("#nav").onclick = () => {
    $("#nav").classList.remove("open");
    menu.setAttribute("aria-expanded", false);
  };
  document.onkeydown = (e) => {
    if (e.key === "Escape") $("#nav").onclick();
  };
}
const clock = $("#clock");
if (clock) {
  function tick() {
    const n = Math.ceil((clock.dataset.time - Date.now()) / 1000);
    if (n <= 0) {
      clock.textContent =
        Date.now() > Number(clock.dataset.end)
          ? "Camp has ended"
          : "Camp is underway";
      return;
    }
    clock.innerHTML = [
      Math.floor(n / 86400),
      Math.floor(n / 3600) % 24,
      Math.floor(n / 60) % 60,
      n % 60,
    ]
      .map(
        (v, i) =>
          "<div><b>" +
          String(v).padStart(2, "0") +
          "</b>" +
          ["Days", "Hours", "Minutes", "Seconds"][i] +
          "</div>",
      )
      .join("");
    setTimeout(tick, 1000);
  }
  tick();
  const io = new IntersectionObserver((list) =>
    list.forEach((a) => a.target.classList.toggle("visible", a.isIntersecting)),
  );
  all(".day,.letter,.grid article").forEach((a) => io.observe(a));
}
const wizard = $("#wizard");
if (wizard) {
  let step = 0,
    objectURL,
    busy = false;
  const stages = all(".stage"),
    photo = $("#photo"),
    preview = $("#preview"),
    remove = $("#remove");
  function clearPhoto() {
    photo.value = "";
    URL.revokeObjectURL(objectURL);
    preview.hidden = remove.hidden = true;
    preview.removeAttribute("src");
  }
  remove.onclick = clearPhoto;
  photo.onchange = () => {
    const file = photo.files[0];
    if (!file) return clearPhoto();
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 3145728
    ) {
      clearPhoto();
      return warn("Choose a JPEG, PNG or WebP up to 3 MB.", photo);
    }
    URL.revokeObjectURL(objectURL);
    objectURL = URL.createObjectURL(file);
    preview.onerror = () => {
      clearPhoto();
      warn("Choose a readable image.", photo);
    };
    preview.src = objectURL;
    preview.hidden = remove.hidden = false;
    all("[name=avatar]").forEach((a) => (a.checked = false));
  };
  all("[name=avatar]").forEach((a) => (a.onchange = clearPhoto));
  all(".clear").forEach(
    (b) =>
      (b.onclick = () =>
        b
          .closest("fieldset")
          .querySelectorAll("input")
          .forEach((x) => (x.checked = false))),
  );
  function values(review = false) {
    const data = {
        revision: wizard.dataset.revision,
        permissions: all("[name=consent]").map((x) => x.checked),
      },
      entries = new FormData(wizard);
    if (review) $("#review").replaceChildren();
    for (const set of all("fieldset")) {
      const key = set.dataset.key,
        v = entries.getAll(key);
      if (v.length)
        data[key] =
          key === "age"
            ? Number(v[0])
            : set.querySelector("[type=checkbox]")
              ? v
              : v[0].trim();
      if (review) {
        let dt = document.createElement("dt"),
          dd = document.createElement("dd");
        dt.textContent = set.querySelector("legend").textContent;
        dd.textContent =
          key === "avatar" && photo.files.length
            ? "Private photo"
            : v.join(", ") || "—";
        $("#review").append(dt, dd);
      }
    }
    data.guardianPhone = data.guardianPhone?.replace(/[ ()-]/g, "");
    return data;
  }
  function move(dir) {
    error.hidden = true;
    stages[step].hidden = true;
    step += dir;
    stages[step].hidden = false;
    $("progress").value = step + 1;
    all(".milestones span").forEach((a, i) =>
      a.classList.toggle("lit", i <= step),
    );
    $("#speech").textContent = [
      "Complete your application to become a Winter Camp Explorer!",
      "A little magic for your passport!",
      "Every great adventure begins with curiosity!",
      "How do you like to explore?",
      "A parent or guardian must complete this part.",
      "One last look before sending your letter!",
    ][step];
    $("#back").hidden = !step;
    $("#next").textContent =
      step === 5 ? "Send My Magical Application" : "Next";
    if (step === 5) values(true);
    stages[step].querySelector("h2").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  $("#back").onclick = () => move(-1);
  wizard.onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    for (const a of stages[step].querySelectorAll("input")) {
      if (!a.validity.valid || (a.required && !a.value.trim()))
        return warn("Please complete this answer. " + a.validationMessage, a);
      if (
        a.type === "checkbox" &&
        a.name !== "consent" &&
        !a.closest("fieldset").querySelector(":checked")
      )
        return warn("Choose at least one option.", a);
      if (a.type === "tel" && !/^\+[1-9]\d{7,14}$/.test(values().guardianPhone))
        return warn(
          "Use + and a country code, followed by the phone number.",
          a,
        );
    }
    if (step < 5) return move(1);
    busy = true;
    $("#next").disabled = $("#back").disabled = true;
    const body = new FormData();
    body.append("data", JSON.stringify(values()));
    if (photo.files.length) body.append("portrait", photo.files[0]);
    try {
      await request("/api/register", "POST", body);
      wizard.reset();
      location.replace("/registration-success");
    } catch (e) {
      warn(e.message);
      busy = false;
      $("#next").disabled = $("#back").disabled = false;
    }
  };
}
const base = "/api/admin/";
for (const form of all("form[data-url]"))
  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    for (const a of form.elements) {
      if (a.type === "checkbox") data[a.name] = a.checked;
      if (a.type === "number") data[a.name] = Number(a.value);
    }
    if (data.answers !== undefined)
      data.answers = new FormData(form).getAll("answers");
    if (data.status && data.status !== "ACCEPTED") data.house = null;
    if (data.house === "") data.house = null;
    if (
      (form.dataset.confirm ||
        ["WITHDRAWN", "REJECTED"].includes(data.status)) &&
      !confirm(form.dataset.confirm || "Confirm this decision?")
    )
      return;
    try {
      await request(base + form.dataset.url, form.dataset.method, data);
      if (form.dataset.url === "login") location.replace("/admin");
      else location.reload();
    } catch (e) {
      warn(e.message);
    }
  };
for (const b of all("[data-delete]"))
  b.onclick = async () => {
    if (!confirm("Permanently delete this record? This cannot be undone."))
      return;
    try {
      await request(base + b.dataset.delete, "DELETE");
      if (b.dataset.delete.startsWith("applications"))
        location.assign("/admin/applications");
      else location.reload();
    } catch (e) {
      warn(e.message);
    }
  };
if ($("#logout"))
  $("#logout").onclick = async () => {
    await request(base + "logout");
    location.replace("/admin/login");
  };
if ($("#export"))
  $("#export").onclick = () => {
    const q = new URLSearchParams(location.search);
    const cols = all(".column:checked").map((a) => a.value);
    if (!cols.length) return warn("Choose at least one column.");
    q.set("fields", cols.join(","));
    q.set(
      "ids",
      all(".row:checked")
        .map((a) => a.value)
        .join(","),
    );
    location.assign(base + "export?" + q);
  };

// Airtable owns submissions. Retire the public links after the last eligible minute.
if (document.body.dataset.form) {
  const cutoff = Number(document.body.dataset.close);
  function updateRegistration() {
    if (!Number.isFinite(cutoff)) return;
    if (Date.now() < cutoff) {
      setTimeout(updateRegistration, Math.min(60000, cutoff - Date.now()));
      return;
    }
    for (const a of document.links) {
      if (a.href !== document.body.dataset.form) continue;
      a.href = "/#adventure";
      a.textContent = "View schedule";
    }
    for (const node of all(".announcement,.final p,.enrolment,#speech")) {
      node.textContent = "Applications are closed.";
    }
  }
  updateRegistration();
}
