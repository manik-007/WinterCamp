(() => {
  const $ = (s) => document.querySelector(s);
  const motion = $("#motion"),
    canvas = $(".snow"),
    ctx = canvas.getContext("2d");
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  let flakes = [],
    wind = 0,
    active = false,
    inView = true,
    frame,
    previous = 0;
  const animate = (el, from) => {
    if (active && window.gsap)
      gsap.from(el, { duration: 0.45, ease: "back.out(1.5)", ...from });
  };
  function resize() {
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    flakes = Array.from(
      { length: Math.min(150, Math.ceil(canvas.width / 9)) },
      () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 2 + 0.5,
        phase: Math.random() * 6,
      }),
    );
  }
  function draw(t) {
    if (!active || !inView) return;
    const dt = Math.min(40, t - previous) / 1000;
    previous = t;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const f of flakes) {
      f.y += dt * (12 + f.r * 14);
      f.x += dt * (Math.sin(t / 1500 + f.phase) * 9 + wind * f.r);
      if (f.y > canvas.height) f.y = -3;
      if (f.x < 0) f.x = canvas.width;
      if (f.x > canvas.width) f.x = 0;
      ctx.globalAlpha = 0.5 + 0.28 * Math.sin(t / 800 + f.phase);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    frame = requestAnimationFrame(draw);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    if (active && inView) frame = requestAnimationFrame(draw);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  function toggle(enabled) {
    active = enabled;
    motion.setAttribute("aria-pressed", String(active));
    motion.textContent = active ? "❄ Snow on" : "❄ Snow off";
    document.body.classList.toggle("quiet", !active);
    refresh();
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([e]) => {
    inView = e.isIntersecting;
    refresh();
  }).observe(canvas);
  $(".hero").onpointermove = (e) => {
    wind = (e.clientX / innerWidth - 0.5) * 32;
  };
  $(".hero").onpointerleave = () => (wind = 0);
  motion.hidden = false;
  motion.onclick = () => toggle(!active);
  preference.onchange = () => toggle(!preference.matches);
  toggle(!preference.matches);
  const puzzles = [
    [
      "Your friend is nervous about introducing herself. Which superpower could help?",
      [
        "Speak for her without asking",
        "Listen and offer to practise together",
        "Ask her to go first",
      ],
      1,
      "Listening gives your friend room to choose how to join in.",
    ],
    [
      "Which opening makes you wonder what happens next?",
      [
        "The end.",
        "This story is about a book.",
        "At midnight, the book whispered my name.",
      ],
      2,
      "A surprising detail gives listeners a mystery to solve.",
    ],
    [
      "An AI tool asks for your home address to invent a robot. What should you do?",
      [
        "Keep it private and ask a trusted adult",
        "Share it just this once",
        "Use a friend’s address",
      ],
      0,
      "A robot design needs imagination. Keep personal details private.",
    ],
    [
      "Your team has three paper tower ideas and two minutes. What would a leader do?",
      [
        "Build alone",
        "Vote on a plan and share the jobs",
        "Wait for another team to finish",
      ],
      1,
      "A quick decision and clear roles give everyone a chance to help.",
    ],
    [
      "The final lock follows a pattern. Which number comes next? 1, 2, 4, 8, …",
      ["10", "12", "16"],
      2,
      "Each number is twice the one before it.",
    ],
  ];
  const dialog = $("#quest"),
    answers = $("#answers"),
    next = $("#forward"),
    hint = $("#hint");
  const buttons = [...document.querySelectorAll(".play")],
    stamps = [...document.querySelectorAll("#trail a")];
  const earned = new Set();
  let current = 0;
  $("#trail").hidden = false;
  function present(i) {
    current = i;
    const [title, options, correct, explanation] = puzzles[i];
    $("#chapter").textContent = "Challenge " + (i + 1) + " of 5";
    $("#badge").src = "/scene" + i + ".webp";
    $("#quest-title").textContent = title;
    answers.replaceChildren();
    next.hidden = true;
    hint.textContent = "";
    options.forEach((label, j) => {
      const b = document.createElement("button");
      b.textContent = label;
      b.onclick = () => {
        if (j !== correct) {
          hint.textContent = "Try another answer. " + explanation;
          b.setAttribute("aria-disabled", "true");
          return;
        }
        earned.add(i);
        stamps[i].classList.add("earned");
        stamps[i].setAttribute("aria-label", "Stop " + (i + 1) + " completed");
        buttons[i].textContent = "★ Play again";
        $("#score").textContent = earned.size + " of 5 stars collected";
        answers.replaceChildren();
        hint.textContent = "★ " + explanation;
        next.hidden = false;
        next.textContent =
          earned.size === 5 ? "Open explorer passport" : "Next challenge →";
        $("#passport").hidden = earned.size !== 5;
        next.focus();
        animate($("#badge"), { scale: 0.45, rotation: 30 });
      };
      answers.append(b);
    });
    if (!dialog.open) dialog.showModal();
    answers.firstChild.focus();
    animate(answers, { opacity: 0, y: 12 });
  }
  buttons.forEach((b, i) => {
    b.hidden = false;
    b.onclick = () => present(i);
  });
  $(".close").onclick = () => dialog.close();
  function award() {
    $("#chapter").textContent = "★ ★ ★ ★ ★";
    $("#quest-title").textContent = "Your explorer passport";
    $("#badge").src = "/rewards.webp";
    answers.replaceChildren();
    for (const day of document.querySelectorAll(".day h3")) {
      const line = document.createElement("div");
      line.textContent = "★ " + day.textContent;
      answers.append(line);
    }
    hint.textContent = "You solved all five preview challenges!";
    next.hidden = false;
    next.textContent = "Print or save as PDF";
    current = -1;
    if (!dialog.open) dialog.showModal();
    next.focus();
    animate($("#badge"), { scale: 0.3, rotation: -25 });
  }
  $("#passport").onclick = award;
  next.onclick = () => {
    if (current === -1) {
      window.print();
      return;
    }
    if (earned.size === 5) return award();
    let i = (current + 1) % 5;
    while (earned.has(i)) i = (i + 1) % 5;
    present(i);
  };
})();
