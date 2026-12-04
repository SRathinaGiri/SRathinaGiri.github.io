(() => {
  "use strict";

  const config = window.PORTFOLIO_CONFIG;
  const state = {
    projects: [],
    category: "All",
    search: "",
    sort: "featured",
  };

  const elements = {
    grid: document.querySelector("#project-grid"),
    filters: document.querySelector("#filter-list"),
    count: document.querySelector("#project-count"),
    status: document.querySelector("#status"),
    empty: document.querySelector("#empty-state"),
    search: document.querySelector("#search-input"),
    sort: document.querySelector("#sort-select"),
    template: document.querySelector("#project-template"),
    themeToggle: document.querySelector(".theme-toggle"),
  };

  const categoryRules = [
    ["Data & BI", /power.?bi|\bdax\b|chart|data|filter.?context|infograph|analytics|theme|knime|etl|matrix/i],
    ["Games", /game|rummy|thayam|dice|paddle|carrom|tris|fortris|chain.?breaker|color.?match|tubes|jigsaw|2048|65536|donkey|bhabhi|tunnel|labyrinth|maze/i],
    ["3D & Graphics", /\b3d\b|three\.?js|cube|spiro|kaleido|stereo|vr|firework|circle.?magic|hypercube|animation|word.?cloud|fractal|mandelbulb|stereopi/i],
    ["Tamil & Culture", /tamil|thirukkural|thiruppugazh|thayam|be.?indian|murphy/i],
    ["Business Tools", /finance|financial|account|audit|loan|calculator|business|productivity|tally|costing|excel|smart.?split|sampling|calendar|organizer|pdf|redact/i],
    ["Automation", /automation|selenium|rpa|ocr|connector/i],
    ["AI & Learning", /\bai\b|machine.?learning|transformer|learning|neural|\bml\b/i],
  ];

  const languageColors = {
    JavaScript: "#f1c40f",
    TypeScript: "#3178c6",
    HTML: "#e34c26",
    CSS: "#563d7c",
    Python: "#3572a5",
    "C#": "#178600",
    "C++": "#f34b7d",
    Kotlin: "#a97bff",
    Pascal: "#e3b341",
    Rust: "#dea584",
    xBase: "#00508f",
    VBA: "#867db1",
    DAX: "#e0ac00",
    PowerShell: "#012456",
  };

  const categoryPriority = [
    "Data & BI",
    "Visualization",
    "Business Tools",
    "Automation",
    "AI & Learning",
    "Learning",
    "Desktop Apps",
    "Android Apps",
    "3D & Graphics",
    "Tamil & Culture",
    "Web Apps",
  ];

  function setTheme(theme) {
    const isDark = theme === "dark";
    document.documentElement.dataset.theme = isDark ? "dark" : "light";
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", isDark ? "#101313" : "#ffffff");
    elements.themeToggle.setAttribute("aria-pressed", String(isDark));
    elements.themeToggle.setAttribute(
      "aria-label",
      isDark ? "Switch to light mode" : "Switch to dark mode",
    );
  }

  function currentTheme() {
    return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  }

  setTheme(currentTheme());

  elements.themeToggle.addEventListener("click", () => {
    const nextTheme = currentTheme() === "dark" ? "light" : "dark";
    localStorage.setItem("portfolio-theme", nextTheme);
    setTheme(nextTheme);
  });

  function portfolioPriority(project) {
    // Games always form the final section, even when they also have another category.
    if (project.categories.includes("Games")) return categoryPriority.length + 1;

    const priorities = project.categories
      .map((category) => categoryPriority.indexOf(category))
      .filter((priority) => priority >= 0);
    return priorities.length ? Math.min(...priorities) : categoryPriority.length;
  }

  function normalizeRepository(repository) {
    const override = config.overrides[repository.name] || {};
    const searchable = [
      repository.name,
      override.title,
      repository.description,
      override.description,
      repository.language,
      ...(repository.topics || []),
    ]
      .filter(Boolean)
      .join(" ");

    const categories = new Set(override.categories || []);
    categoryRules.forEach(([category, pattern]) => {
      if (pattern.test(searchable)) categories.add(category);
    });

    if (!categories.size) categories.add("Web Apps");

    return {
      ...repository,
      description:
        override.description ||
        repository.description ||
        `A ${repository.language || "software"} project from the public GitHub archive.`,
      displayName: override.title || repository.name.replaceAll("-", " "),
      categories: [...categories],
      featured: config.featured.includes(repository.name),
      demoUrl: override.homepage || repository.homepage || inferPagesUrl(repository),
    };
  }

  function normalizeSite(site) {
    return {
      ...site,
      displayName: site.title || site.name,
      categories: site.categories || ["Web Apps"],
      featured: Boolean(site.featured),
      demoUrl: site.homepage || "",
      html_url: site.html_url || "",
      language: site.language || "",
      topics: site.topics || [],
      stargazers_count: site.stargazers_count || 0,
      updated_at: site.updated_at || "2026-09-01T00:00:00Z",
      isSite: true,
    };
  }

  function inferPagesUrl(repository) {
    if (!repository.has_pages) return "";
    return `https://${config.username.toLowerCase()}.github.io/${repository.name}/`;
  }

  function applyRepositories(repositories) {
    const repoProjects = repositories
      .filter((repo) => !repo.fork && !repo.archived && !config.hidden.includes(repo.name))
      .map(normalizeRepository);

    const siteProjects = (config.sites || []).map(normalizeSite);

    state.projects = [...siteProjects, ...repoProjects];
    elements.status.hidden = true;
    renderFilters();
    renderProjects();
  }

  async function loadProjects() {
    const endpoint = `https://api.github.com/users/${config.username}/repos?per_page=100&sort=updated`;
    const cacheKey = `portfolio-repositories:${config.username}`;

    // 1. Instant load from localStorage or bundled repository snapshot
    let initialRepos = null;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) initialRepos = JSON.parse(cached);
    } catch (e) {}

    if (!initialRepos || !initialRepos.length) {
      initialRepos = config.repositories || [];
    }

    if (initialRepos && initialRepos.length) {
      applyRepositories(initialRepos);
    }

    // 2. Asynchronous background revalidation from GitHub API
    try {
      const response = await fetch(endpoint, {
        headers: { Accept: "application/vnd.github+json" },
      });
      if (response.ok) {
        const liveRepos = await response.json();
        if (Array.isArray(liveRepos) && liveRepos.length > 0) {
          try {
            localStorage.setItem(cacheKey, JSON.stringify(liveRepos));
          } catch (e) {}
          applyRepositories(liveRepos);
        }
      } else {
        console.warn(`GitHub API returned ${response.status} (rate-limited or unavailable). Preserving bundled projects.`);
      }
    } catch (error) {
      console.warn("GitHub live sync unavailable; running in offline/cached mode.", error);
    }

    if (!state.projects || state.projects.length === 0) {
      showError(new Error("No projects could be loaded"));
    }
  }

  function renderFilters() {
    const counts = new Map([["All", state.projects.length]]);
    state.projects.forEach((project) => {
      project.categories.forEach((category) => {
        counts.set(category, (counts.get(category) || 0) + 1);
      });
    });

    elements.filters.replaceChildren(
      ...[...counts.entries()].map(([category, count]) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `filter-chip${category === state.category ? " active" : ""}`;
        button.textContent = `${category} · ${count}`;
        button.setAttribute("aria-pressed", String(category === state.category));
        button.addEventListener("click", () => {
          state.category = category;
          renderFilters();
          renderProjects();
        });
        return button;
      }),
    );
  }

  function visibleProjects() {
    const query = state.search.trim().toLowerCase();
    const projects = state.projects.filter((project) => {
      const inCategory = state.category === "All" || project.categories.includes(state.category);
      const haystack = [
        project.displayName,
        project.name,
        project.description,
        project.language,
        ...project.categories,
        ...(project.topics || []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return inCategory && (!query || haystack.includes(query));
    });

    return projects.sort((a, b) => {
      if (state.sort === "name") return a.displayName.localeCompare(b.displayName);
      if (state.sort === "stars") return (b.stargazers_count || 0) - (a.stargazers_count || 0);
      if (state.sort === "updated") return new Date(b.updated_at) - new Date(a.updated_at);
      return (
        portfolioPriority(a) - portfolioPriority(b) ||
        Number(b.featured) - Number(a.featured) ||
        new Date(b.updated_at) - new Date(a.updated_at)
      );
    });
  }

  function projectCard(project) {
    const card = elements.template.content.firstElementChild.cloneNode(true);
    card.classList.toggle("featured", project.featured);
    card.querySelector(".category-badge").textContent = project.categories[0];
    card.querySelector(".featured-badge").hidden = !project.featured;
    card.querySelector("h3").textContent = project.displayName;
    card.querySelector(".description").textContent = project.description;

    const seenTopics = new Set();
    const topics = [project.language, ...(project.topics || [])]
      .filter(Boolean)
      .filter((topic) => {
        const key = topic.toLowerCase();
        if (seenTopics.has(key)) return false;
        seenTopics.add(key);
        return true;
      })
      .slice(0, 3);
    card.querySelector(".topic-list").replaceChildren(
      ...topics.map((topic) => {
        const span = document.createElement("span");
        span.className = "topic";
        span.textContent = topic;
        return span;
      }),
    );

    const meta = card.querySelector(".repo-meta");
    if (project.language) {
      const language = document.createElement("span");
      language.className = "language";
      language.textContent = project.language;
      language.style.setProperty("--language-color", languageColors[project.language] || "#176b67");
      meta.append(language);
    }
    if (project.stargazers_count) {
      const stars = document.createElement("span");
      stars.textContent = `★ ${project.stargazers_count}`;
      meta.append(stars);
    }

    const demoLink = card.querySelector(".demo-link");
    if (project.demoUrl) {
      demoLink.href = project.demoUrl;
      demoLink.setAttribute("aria-label", `Open ${project.displayName}`);
    } else {
      demoLink.remove();
    }

    const repoLink = card.querySelector(".repo-link");
    if (project.html_url) {
      repoLink.href = project.html_url;
      repoLink.setAttribute("aria-label", `View source for ${project.displayName} on GitHub`);
    } else {
      repoLink.remove();
    }
    return card;
  }

  function renderProjects() {
    const projects = visibleProjects();
    elements.grid.replaceChildren(...projects.map(projectCard));
    elements.count.textContent = `${projects.length} of ${state.projects.length} projects`;
    elements.empty.hidden = projects.length > 0;
  }

  function showError(error) {
    console.error(error);
    elements.status.innerHTML =
      "<strong>Projects could not be loaded.</strong> Please refresh the page or visit GitHub directly.";
    elements.status.classList.add("error");
    elements.count.textContent = "GitHub data unavailable";
  }

  elements.search.addEventListener("input", (event) => {
    state.search = event.target.value;
    renderProjects();
  });

  elements.sort.addEventListener("change", (event) => {
    state.sort = event.target.value;
    renderProjects();
  });

  loadProjects();
})();