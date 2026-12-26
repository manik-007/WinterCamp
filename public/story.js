(() => {
  const scenes = [...document.querySelectorAll(".tale")];
  const speaker = {
 paused:true, ended:false, src:'',
 pause(){speechSynthesis.cancel();this.paused=true},
 play(){
 const chapter=Number(this.src.match(/story(\d+)/)[1]);
 const text=scenes[chapter].querySelector('p').textContent;
 const utterance=new SpeechSynthesisUtterance(text);
 utterance.rate=.95;utterance.pitch=1.25;
 this.paused=false;this.ended=false;
 utterance.onend=()=>{this.ended=true;this.paused=true;this.onended?.()};
 speechSynthesis.speak(utterance);
 return Promise.resolve();
 }
 };
 const silence = document.querySelector("#silence");
  silence.onclick = stop;
  speaker.preload = "none";
  let enabled = false,
    current = null,
    timer,
    latest = null;
  function stop() {
    enabled = false;
    speaker.pause();
    silence.hidden = true;
    if (current) current.querySelector("button").textContent = "▶︎ Hear Penguin";
    current = null;
  }
  function play(scene) {
    stop();
    current = scene;
    enabled = true;
    silence.hidden = false;
    speaker.src = "/story" + scene.dataset.chapter + ".mp3";
    scene.querySelector("button").textContent = "Ⅱ Stop narration";
    speaker.play().catch(() => {
      if (current === scene && speaker.paused) stop();
    });
  }
  speaker.onended = () => {
    if (current) current.querySelector("button").textContent = "↻ Replay";
  };
  for (const scene of scenes) {
    const button = scene.querySelector("button");
    button.hidden = !("speechSynthesis" in window);
    button.onclick = () => {
      if (enabled && current === scene && !speaker.ended) stop();
      else play(scene);
    };
  }
  function update() {
    let best = null,
      nearest = Infinity;
    for (const el of scenes) {
      const box = el.getBoundingClientRect(),
        mid = box.top + box.height / 2;
      if (mid < 0 || mid > innerHeight) continue;
      const dist = Math.abs(mid - innerHeight * 0.48);
      if (dist < nearest) {
        nearest = dist;
        best = el;
      }
    }
    if (latest === best) return;
    latest = best;
    clearTimeout(timer);
    if (!best) {
      const last = scenes.at(-1).getBoundingClientRect();
      if (
        last.bottom < 0 ||
        scenes[0].getBoundingClientRect().top > innerHeight
      )
        stop();
      return;
    }
    for (const [i, a] of [...document.querySelectorAll("#trail a")].entries())
      a.classList.toggle("current", i + 1 === Number(best.dataset.chapter));
    timer = setTimeout(() => {
      if (!document.body.classList.contains("quiet") && window.gsap) {
        gsap.fromTo(
          best.querySelector(".guide-pic"),
          { rotation: -12, scale: 0.88 },
          {
            rotation: 0,
            scale: 1,
            duration: 0.6,
            ease: "back.out(2)",
            overwrite: true,
          },
        );
        gsap.fromTo(
          best.querySelector("p"),
          { y: 6, opacity: 0.7 },
          { y: 0, opacity: 1, duration: 0.4, overwrite: true },
        );
      }
      if (enabled && current !== best) play(best);
    }, 260);
  }
  let pending = false;
  function scroll() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      update();
    });
  }
  addEventListener("scroll", scroll, { passive: true });
  addEventListener("resize", scroll);
  scroll();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest(".play,#passport")) stop();
  });
  addEventListener("pagehide", stop);
})();
