# brizz.uz split: portfolio at `/`, ROM site at `/ports`

## Intent

brizz.uz becomes brizz's personal site. The portfolio (the porcelain-pin
page in `Desktop/projs/brizz-portfolio`, v7) is the homepage. The BrizZ ROM
site (devices, builds, tweaks, blog, team) moves to `brizz.uz/ports` and
gets the new monochrome 3D design approved in round 9
(`variants/round9/site`: Free spin homepage plus one scene per page).

Why: one domain for everything brizz makes, with the ROM work as one
project inside it, and the ROM site finally wearing the design picked over
nine rounds of variants.

## Goals

- `brizz.uz/` serves the portfolio, unchanged from v7.
- `brizz.uz/ports/...` serves every ROM page from Django, with real data
  from the database.
- Every old address keeps working: `/devices/...`, `/blog/...`,
  `/tweaks/...`, `/about/` answer with a permanent (301) redirect to the
  same path under `/ports/`. Links already posted in Berloga do not break.
- The ROM pages look and move like the round 9 prototypes.
- The portfolio's `build.bat` / `update.bat` / `content.json` editing keeps
  working exactly as now.

## Non-goals

- No change to the database models, admin, or content.
- No new features on the ROM site (search, accounts, comments).
- The GitHub profile banner is a separate later job.

## Anti-goals

- Broken old links, or a redirect that drops the rest of the path.
- Invented data: build sizes, dates and download links come only from the
  database; a missing value shows nothing, never a made-up one.
- The ROM site going down taking the portfolio with it, or the reverse.

## Approaches

1. **nginx serves the portfolio, Django serves `/ports` (chosen).**
   nginx sends `/` to the portfolio folder and `/ports/`, `/admin/`,
   `/static/`, `/media/` to Django as today. The portfolio stays a plain
   folder, so its editing and sync scripts are untouched, and each site
   stays up if the other fails. Cost: one nginx config change on the
   server.
2. **Django serves both.** The portfolio becomes a Django template. No
   nginx change, but every portfolio text edit becomes a Django deploy and
   the GitHub sync needs rewiring.

brizz said "do the best way"; option 1 is the one recommended.

## Decided

- **Routing in Django:** `firmwaresite/urls.py` wraps `core`, `devices`,
  `blog`, `tweaks` under `ports/`. Templates already build every link with
  `{% url %}`, so links follow automatically. `/admin/`, `/static/`,
  `/media/` stay where they are (none collide with portfolio files).
- **Redirects in nginx:** `^/(devices|blog|tweaks|about)(/.*)?$` returns
  301 to `/ports/$1$2`, keeping the query string.
- **Portfolio on the server:** lives in its own folder (proposed
  `/srv/brizz/portfolio`), served by nginx as static files with
  `index.html` at `/`. Publishing means copying the built folder there.
  The portfolio's "brizz.uz" link changes to `/ports/`.
- **ROM templates:** `base.html` and each page template are rebuilt from
  the round 9 prototypes. Shared engine, CSS and per-page scene scripts
  move into `static/`. Each scene reads its items from the page through
  Django's `json_script`, so devices, builds and tweaks added in admin show
  up in the 3D on their own.
- **Pages:** Free spin home (`/ports/`), devices list, device detail
  (any codename, not only ziyi and renoir), tweaks, blog list, blog post
  (works for every post, not only the flashing guide), about.
- **Quality floor:** same as the prototypes: works at 375 px, visible
  keyboard focus, reduced motion gets a finished still frame, a still
  fallback when WebGL fails, no console errors.
- **Baseline:** the uncommitted edits now on `main` (what is live today)
  are committed first on this branch as a "live snapshot", so the redesign
  diff is clean and the old look is recoverable.

## Rollout

1. Build and test locally on `feat/ports-split`: Django at
   `localhost/ports/...` with the real local database, every page at
   1280×800 and 375×812, links, missing-data cases.
2. Write the nginx config change and a deploy script, not run.
3. Server deploy is a separate step brizz approves: copy the portfolio,
   deploy Django, apply nginx, `nginx -t`, reload, then check `/`,
   `/ports/`, an old `/devices/ziyi/` redirect, `/admin/`, and media.
   Keep the previous nginx config to roll back in one command.

## Left to the builder

- Exact template split and block names.
- How each scene degrades when a list is empty (no tweaks, no posts).
- Whether the Free spin home keeps a short device list or links straight
  to `/ports/devices/`.
- Automatic nightly portfolio publishing to the server (later; manual copy
  for now).
