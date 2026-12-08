(() => {
  const CACHE_TTL_MS = 30 * 60 * 1000;

  function formatCount(value) {
    if (typeof value !== "number" || Number.isNaN(value)) {
      return "\u2014";
    }
    if (value >= 1000) {
      return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
    }
    return value.toLocaleString();
  }

  function readCache(key) {
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.timestamp !== "number" || Date.now() - parsed.timestamp > CACHE_TTL_MS) {
        return null;
      }
      return parsed.data;
    } catch {
      return null;
    }
  }

  function writeCache(key, data) {
    try {
      sessionStorage.setItem(key, JSON.stringify({ timestamp: Date.now(), data }));
    } catch {
      // Ignore storage quota or privacy-mode errors.
    }
  }

  function applyStats(section, stats) {
    const fields = ["stars", "repos", "forks", "followers"];
    fields.forEach((field) => {
      const el = section.querySelector(`[data-stat="${field}"]`);
      if (el) {
        el.textContent = formatCount(stats[field]);
      }
    });
    section.dataset.state = "loaded";
  }

  async function fetchStats(username) {
    const headers = { Accept: "application/vnd.github+json" };
    const [userRes, reposRes] = await Promise.all([
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers }),
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&type=owner`, { headers }),
    ]);

    if (!userRes.ok || !reposRes.ok) {
      throw new Error(`GitHub API error: ${userRes.status}/${reposRes.status}`);
    }

    const [user, repos] = await Promise.all([userRes.json(), reposRes.json()]);
    const repoList = Array.isArray(repos) ? repos : [];

    const stars = repoList.reduce((sum, repo) => sum + (repo.stargazers_count || 0), 0);
    const forks = repoList.reduce((sum, repo) => sum + (repo.forks_count || 0), 0);

    return {
      stars,
      repos: typeof user.public_repos === "number" ? user.public_repos : repoList.length,
      forks,
      followers: typeof user.followers === "number" ? user.followers : 0,
    };
  }

  function init() {
    const sections = document.querySelectorAll(".github-stats[data-github-user]");
    sections.forEach(async (section) => {
      const username = section.dataset.githubUser;
      if (!username) return;

      const cacheKey = `github_stats_v1_${username}`;
      const cached = readCache(cacheKey);
      if (cached) {
        applyStats(section, cached);
        return;
      }

      section.dataset.state = "loading";
      try {
        const stats = await fetchStats(username);
        writeCache(cacheKey, stats);
        applyStats(section, stats);
      } catch {
        section.dataset.state = "error";
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
