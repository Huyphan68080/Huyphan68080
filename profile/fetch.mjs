import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROFILE_DIR = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(PROFILE_DIR, 'config.json');
const OUTPUT_PATH = path.join(PROFILE_DIR, 'data', 'github.json');
const API_URL = 'https://api.github.com/graphql';

const token = process.env.GITHUB_TOKEN?.trim();

if (!token) {
  console.log(
    'GITHUB_TOKEN is not set. Skipping the GitHub fetch; the rendered cards will use profile/data/github.json if it exists, or clearly labelled sample data otherwise.'
  );
  process.exit(0);
}

const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));

const QUERY = `
  query ProfileCards($login: String!) {
    user(login: $login) {
      login
      name
      avatarUrl
      followers {
        totalCount
      }
      allRepos: repositories(first: 1, ownerAffiliations: OWNER, privacy: PUBLIC) {
        totalCount
      }
      repositories(
        first: 100
        ownerAffiliations: OWNER
        privacy: PUBLIC
        isFork: false
        orderBy: { field: PUSHED_AT, direction: DESC }
      ) {
        totalCount
        nodes {
          name
          nameWithOwner
          url
          description
          stargazerCount
          primaryLanguage {
            name
            color
          }
          languages(first: 20, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
            }
          }
        }
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        totalPullRequestReviewContributions
      }
    }
  }
`;

const FALLBACK_LANGUAGE_COLORS = {
  Astro: '#ff5a03',
  C: '#555555',
  'C#': '#178600',
  'C++': '#f34b7d',
  CSS: '#663399',
  Dart: '#00B4AB',
  Dockerfile: '#384d54',
  Go: '#00ADD8',
  HTML: '#e34c26',
  Java: '#b07219',
  JavaScript: '#f1e05a',
  Jupyter: '#DA5B0B',
  Kotlin: '#A97BFF',
  Lua: '#000080',
  PHP: '#4F5D95',
  Python: '#3572A5',
  Ruby: '#701516',
  Rust: '#dea584',
  SCSS: '#c6538c',
  Shell: '#89e051',
  Svelte: '#ff3e00',
  Swift: '#F05138',
  TypeScript: '#3178c6',
  'Vim Script': '#199f4b',
  Vue: '#41b883'
};

function fail(message) {
  console.error(`GitHub fetch failed: ${message}`);
  process.exitCode = 1;
}

function isoDay(date) {
  return date.toISOString().slice(0, 10);
}

function levelFor(count) {
  if (count <= 0) return 0;
  if (count <= 2) return 1;
  if (count <= 4) return 2;
  if (count <= 7) return 3;
  return 4;
}

function normalizeDays(calendar) {
  const byDate = new Map();

  for (const week of calendar.weeks ?? []) {
    for (const day of week.contributionDays ?? []) {
      byDate.set(day.date, day.contributionCount);
    }
  }

  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({
      date,
      count,
      level: levelFor(count),
      weekday: new Date(`${date}T00:00:00Z`).getUTCDay()
    }));
}

function longestStreak(days) {
  let best = { length: 0, start: null, end: null };
  let run = null;

  for (const day of days) {
    if (day.count > 0) {
      if (!run) run = { length: 0, start: day.date, end: day.date };
      run.length += 1;
      run.end = day.date;
      if (run.length > best.length) best = { ...run };
    } else {
      run = null;
    }
  }

  return best;
}

function currentStreak(days) {
  let index = days.length - 1;
  const today = isoDay(new Date());

  if (index >= 0 && days[index].date === today && days[index].count === 0) {
    index -= 1;
  }

  const streak = { length: 0, start: null, end: null };

  while (index >= 0 && days[index].count > 0) {
    if (!streak.end) streak.end = days[index].date;
    streak.start = days[index].date;
    streak.length += 1;
    index -= 1;
  }

  return streak;
}

function aggregateLanguages(repos) {
  const totals = new Map();

  for (const repo of repos) {
    for (const edge of repo.languages?.edges ?? []) {
      const name = edge.node?.name;
      const size = Number(edge.size) || 0;
      if (!name || size <= 0) continue;

      const current = totals.get(name) ?? {
        name,
        size: 0,
        color: edge.node.color || FALLBACK_LANGUAGE_COLORS[name] || '#E1141A'
      };
      current.size += size;
      if (!current.color && edge.node.color) current.color = edge.node.color;
      totals.set(name, current);
    }
  }

  return [...totals.values()]
    .map((language) => ({
      ...language,
      color: language.color || FALLBACK_LANGUAGE_COLORS[language.name] || '#E1141A'
    }))
    .sort((a, b) => b.size - a.size);
}

async function main() {
  let response;

  try {
    response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'profile-cards'
      },
      body: JSON.stringify({
        query: QUERY,
        variables: { login: config.username }
      }),
      signal: AbortSignal.timeout(45_000)
    });
  } catch (error) {
    fail(error.message);
    return;
  }

  const text = await response.text();
  let payload;

  try {
    payload = JSON.parse(text);
  } catch {
    fail(`GitHub returned HTTP ${response.status} with a non-JSON body.`);
    return;
  }

  if (!response.ok) {
    fail(`GitHub returned HTTP ${response.status}: ${payload.message ?? 'unknown error'}`);
    return;
  }

  if (payload.errors?.length) {
    fail(payload.errors.map((error) => error.message).join('; '));
    return;
  }

  const user = payload.data?.user;
  if (!user) {
    fail(`No public GitHub user found for "${config.username}".`);
    return;
  }

  const repos = user.repositories?.nodes ?? [];
  const calendar = user.contributionsCollection?.contributionCalendar ?? {};
  const days = normalizeDays(calendar);
  const languages = aggregateLanguages(repos);

  const data = {
    fetchedAt: new Date().toISOString(),
    sample: false,
    user: {
      login: user.login,
      name: user.name ?? config.name,
      avatarUrl: user.avatarUrl ?? null,
      followers: user.followers?.totalCount ?? 0,
      publicRepos: user.allRepos?.totalCount ?? repos.length
    },
    stats: {
      commits: user.contributionsCollection?.totalCommitContributions ?? 0,
      prs: user.contributionsCollection?.totalPullRequestContributions ?? 0,
      issues: user.contributionsCollection?.totalIssueContributions ?? 0,
      reviews: user.contributionsCollection?.totalPullRequestReviewContributions ?? 0,
      stars: repos.reduce((sum, repo) => sum + (repo.stargazerCount ?? 0), 0),
      repos: user.allRepos?.totalCount ?? repos.length,
      followers: user.followers?.totalCount ?? 0
    },
    languages,
    calendar: {
      totalContributions: calendar.totalContributions ?? 0,
      days
    },
    streaks: {
      current: currentStreak(days),
      longest: longestStreak(days)
    },
    repositories: repos.map((repo) => ({
      name: repo.name,
      nameWithOwner: repo.nameWithOwner,
      url: repo.url,
      description: repo.description,
      stars: repo.stargazerCount,
      language: repo.primaryLanguage?.name ?? null
    }))
  };

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, `${JSON.stringify(data, null, 2)}\n`, 'utf8');

  console.log(
    `Saved profile/data/github.json for ${user.login}: ${data.calendar.totalContributions} contributions, ${data.stats.commits} commits, ${data.stats.repos} repos, ${languages.length} languages.`
  );
}

await main();
