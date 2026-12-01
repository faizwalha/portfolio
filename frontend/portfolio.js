
// Menu burger
const burger = document.getElementById("burger");
const menu = document.getElementById("menu");

function setMenu(open) {
  menu.classList.toggle("open", open);
  burger.setAttribute("aria-expanded", open);
  burger.textContent = open ? "✕" : "☰";
}
burger.onclick = () => setMenu(!menu.classList.contains("open"));
menu.querySelectorAll("a").forEach((a) => (a.onclick = () => setMenu(false)));// Crée un élément HTML avec classe et texte (textContent = sans risque d'injection)

const navLinks = [...menu.querySelectorAll("a[href^='#']")];
const navSections = navLinks
  .map((link) => document.querySelector(link.getAttribute("href")))
  .filter(Boolean);

function setActiveNav(id) {
  navLinks.forEach((link) => {
    const active = link.getAttribute("href") === "#" + id;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

const navObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) setActiveNav(entry.target.id);
  });
}, { rootMargin: "-30% 0px -60% 0px", threshold: 0 });

navSections.forEach((section) => navObserver.observe(section));

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function link(label, url) {
  const a = el("a", "", label);
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener";
  return a;
}

function renderProjects(projects) {
  const grid = document.getElementById("projects-grid");
  projects.forEach((p) => {
    const card = el("article", "card");
    card.tabIndex = 0;                       // accessible au clavier
    card.setAttribute("role", "button");
    card.onclick = () => openProject(p);
    card.onkeydown = (e) => { if (e.key === "Enter") openProject(p); };

    const img = document.createElement("img");
    img.src = p.image;
    img.alt = p.title;
    img.loading = "lazy";
    img.onerror = () => img.replaceWith(el("div", "noimg", "📁"));
    card.appendChild(img);

    const body = el("div", "card-body");
    body.append(el("h3", "", p.title), el("div", "period", p.period), el("p", "", p.description));

    const tags = el("div", "tags");
    (p.tags || []).forEach((t) => tags.appendChild(el("span", "tag", t)));
    body.appendChild(tags);

    card.appendChild(body);
    grid.appendChild(card);
  });
}
function renderSkills(skills) {
  const grid = document.getElementById("skills-grid");
  skills.forEach((s) => {
    const box = el("div", "skill-group");
    box.appendChild(el("h3", "", s.category));
    const tags = el("div", "tags");
    s.items.forEach((i) => tags.appendChild(el("span", "tag", i)));
    box.appendChild(tags);
    grid.appendChild(box);
  });
}

function renderAchievements(items) {
  const wrap = document.getElementById("achievements");
  items.forEach((a) => {
    const b = el("div", "badge");
    b.append(el("b", "", a.title), el("small", "", a.issuer));
    wrap.appendChild(b);
  });
}
// Fenêtre de détail
const modal = document.getElementById("modal");

function openProject(p) {
  const img = document.getElementById("modal-img");
  img.style.display = "block";
  img.src = p.image;
  img.alt = p.title;
  img.onerror = () => (img.style.display = "none");

  document.getElementById("modal-title").textContent = p.title;
  document.getElementById("modal-period").textContent = p.period;
  document.getElementById("modal-desc").textContent = p.description;

  const points = document.getElementById("modal-points");
  points.replaceChildren();
  (p.points || []).forEach((t) => points.appendChild(el("li", "", t)));
  points.previousElementSibling.style.display = p.points?.length ? "block" : "none"; // titre "Ce que j'ai réalisé"

  const tags = document.getElementById("modal-tags");
  tags.replaceChildren();
  (p.tags || []).forEach((t) => tags.appendChild(el("span", "tag", t)));

  const links = document.getElementById("modal-links");
  links.replaceChildren();
  if (p.links?.github?.startsWith("http")) links.appendChild(link("GitHub", p.links.github));
  if (p.links?.demo?.startsWith("http")) links.appendChild(link("Démo", p.links.demo));

  modal.showModal();
}

document.getElementById("modal-close").onclick = () => modal.close();
modal.addEventListener("click", (e) => { if (e.target === modal) modal.close(); }); // clic sur le fond

async function loadPortfolio() {
  let data;
  try {
    const r = await fetch("/api/portfolio");
    if (!r.ok) throw new Error("HTTP " + r.status);
    data = await r.json();
  } catch (e) {
    console.error("Chargement impossible :", e);
    return;
  }

  const steps = [
    ["experiences", () => renderExperiences(data.experiences || [])],
    ["projets",     () => { renderProjects(data.projects || []); setupCarousel((data.projects || []).length); }],
    ["formation",   () => renderEducation(data.education || [])],
    ["compétences", () => renderSkills(data.skills || [])],
    ["distinctions",() => renderAchievements(data.achievements || [])],
  ];

  steps.forEach(([name, fn]) => {
    try { fn(); } catch (e) { console.error("Section « " + name + " » en erreur :", e); }
  });
}

""
function renderEducation(items) {
  const wrap = document.getElementById("education");
  items.forEach((e) => {
    const s = el("div", "step");
    s.append(el("h3", "", e.title), el("div", "school", e.school), el("div", "period", e.period));
    wrap.appendChild(s);
  });
}
function renderExperiences(items) {
  const wrap = document.getElementById("experiences");
  items.forEach((x) => {
    const s = el("div", "step");
    s.append(
      el("h3", "", x.title),
      el("div", "school", x.company),
      el("div", "period", x.period),
      el("p", "exp-desc", x.description)
    );
    const tags = el("div", "tags");
    (x.tags || []).forEach((t) => tags.appendChild(el("span", "tag", t)));
    s.appendChild(tags);
    wrap.appendChild(s);
  });
}

// Carrousel : actif seulement s'il y a plus de 3 projets
function setupCarousel(count) {
  if (count <= 3) return;
  const grid = document.getElementById("projects-grid");
  const prev = document.getElementById("prev");
  const next = document.getElementById("next");
  grid.classList.add("carousel");
  prev.hidden = next.hidden = false;

  const step = () => grid.querySelector(".card").offsetWidth + 24;   // largeur carte + espace
  prev.onclick = () => grid.scrollBy({ left: -step() });
  next.onclick = () => grid.scrollBy({ left: step() });

  const update = () => {
    prev.disabled = grid.scrollLeft < 5;
    next.disabled = grid.scrollLeft + grid.clientWidth >= grid.scrollWidth - 5;
  };
  grid.addEventListener("scroll", update);
  update();
}

const backToTop = document.getElementById("back-to-top");
window.addEventListener("scroll", () => {
  backToTop.classList.toggle("visible", window.scrollY > 100);
}, { passive: true });
backToTop.onclick = () => window.scrollTo({ top: 0, behavior: "smooth" });

loadPortfolio();