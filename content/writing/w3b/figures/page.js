// Draw the figures of the W3B post from figures/data.json: the gallery of the six applications, the player of
// one run per application, the two charts that follow the threshold and the video.

const SECONDS_PER_FRAME = 1.6;

// A screenshot in a plain window frame.
function windowFrame(width) {
  const frame = document.createElement('div');
  frame.className = 'window';
  frame.innerHTML = `<img width="${width}" height="${width * 9 / 16}" alt="">`;
  return frame;
}

// One screen of each application, named and with what the application is used for. A click on a screen
// shows it large; a click anywhere or Escape closes it again.
function showGallery(container, screens, applications) {
  const viewer = document.createElement('dialog');
  viewer.className = 'screen-viewer';
  viewer.innerHTML = '<img alt=""><p></p>';
  viewer.addEventListener('click', () => viewer.close());
  container.after(viewer);
  applications.forEach((application) => {
    const screen = screens.find((item) => item.application === application.key);
    const tile = document.createElement('figure');
    tile.className = 'app';
    const frame = windowFrame(720);
    const image = frame.querySelector('img');
    image.src = `figures/${screen.image}`;
    image.alt = `${application.name}. ${screen.alt}`;
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'app-open';
    open.setAttribute('aria-label', `Show the ${application.name} screen large`);
    open.appendChild(frame);
    open.addEventListener('click', () => {
      viewer.firstChild.src = image.src;
      viewer.firstChild.alt = image.alt;
      viewer.lastChild.textContent = `${application.name}, ${screen.use}`;
      viewer.showModal();
    });
    const caption = document.createElement('figcaption');
    caption.innerHTML = '<strong></strong>';
    caption.firstChild.textContent = application.name;
    caption.append(screen.use);
    tile.append(open, caption);
    container.appendChild(tile);
  });
}

// The player of one run per application: the request the agent received, then its screenshots one at a time,
// each with the last action the agent took on the page before it and the time into the run.
function showPlayer(player, runs, applications) {
  const part = (name) => player.querySelector(`.player-${name}`);
  const image = player.querySelector('.window img');
  const last = () => run.frames.length - 1;
  let run = null;
  let index = 0;
  let timer = null;

  const show = (next) => {
    index = next;
    const frame = run.frames[index];
    image.src = `figures/${frame.image}`;
    image.alt = `${applications.find((item) => item.key === run.application).name}, screenshot ${index + 1} of ${run.frames.length}`;
    part('did').textContent = frame.action ? `The agent ${frame.action}` : '';
    part('time').textContent = `${Math.floor(frame.seconds / 60)}:${String(frame.seconds % 60).padStart(2, '0')}`;
    part('count').textContent = `Screenshot ${index + 1} of ${run.frames.length}`;
    part('steps').childNodes.forEach((step, position) => step.classList.toggle('shown', position <= index));
    part('previous').disabled = index === 0;
    part('next').disabled = index === last();
  };
  const stop = () => {
    clearInterval(timer);
    timer = null;
    part('play').classList.remove('playing');
    part('play').setAttribute('aria-label', 'Play');
  };
  const play = () => {
    if (index === last()) show(0);
    part('play').classList.add('playing');
    part('play').setAttribute('aria-label', 'Pause');
    timer = setInterval(() => {
      show(index + 1);
      if (index === last()) stop();
    }, SECONDS_PER_FRAME * 1000);
  };
  const step = (next) => {
    stop();
    show(Math.max(0, Math.min(last(), next)));
  };
  const choose = (key) => {
    stop();
    run = runs.find((item) => item.application === key);
    part('tabs').childNodes.forEach((tab) => tab.setAttribute('aria-pressed', String(tab.dataset.key === key)));
    part('text').textContent = run.request;
    part('steps').textContent = '';
    run.frames.forEach((frame, position) => {
      const jump = document.createElement('button');
      jump.type = 'button';
      jump.setAttribute('aria-label', `Screenshot ${position + 1}`);
      jump.addEventListener('click', () => step(position));
      part('steps').appendChild(jump);
      // Only the frames of the application shown are loaded.
      new Image().src = `figures/${frame.image}`;
    });
    show(0);
  };

  applications.filter((application) => runs.some((item) => item.application === application.key)).forEach((application) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.dataset.key = application.key;
    tab.textContent = application.name;
    tab.addEventListener('click', () => choose(application.key));
    part('tabs').appendChild(tab);
  });
  part('previous').addEventListener('click', () => step(index - 1));
  part('next').addEventListener('click', () => step(index + 1));
  part('play').addEventListener('click', () => (timer ? stop() : play()));
  part('controls').addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') step(index - 1);
    if (event.key === 'ArrowRight') step(index + 1);
  });
  choose(part('tabs').firstChild.dataset.key);
}

// The video of a failed and a passed rollout of one task, which says in its own frames what the agents do.
function showFailure(figure, demo) {
  const video = figure.querySelector('video');
  video.src = `figures/${demo.video}`;
  video.poster = `figures/${demo.poster}`;
  // The video plays while it is in view, unless the reader has asked for less motion.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  new IntersectionObserver(([entry]) => (entry.isIntersecting ? video.play().catch(() => {}) : video.pause()), { threshold: 0.6 }).observe(video);
}

fetch('figures/data.json').then((response) => response.json()).then((data) => {
  showGallery(document.getElementById('apps'), data.screens, data.applications);
  showPlayer(document.getElementById('player'), data.runs, data.applications);

  showBenchmarkCharts(data.models, [0.95, 0.98, 1]);

  showFailure(document.getElementById('failure'), data.failure);
});
