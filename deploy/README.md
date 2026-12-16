# Deploying the brizz.uz split

`brizz.uz/` serves the portfolio (plain files). `brizz.uz/ports/` serves
this Django site. Old addresses (`/devices/…`, `/blog/…`, `/tweaks/…`,
`/about/`) redirect permanently to `/ports/…`.

Nothing here has been run on the server yet.

## First deploy

1. Build the portfolio on your PC (`build.bat`) and copy `index.html`, `boards.js` and `motion.js` to
   `/srv/brizz/portfolio-new/` on the server (the page loads Three.js from its CDN).
2. Merge into `main`, then on the server run
   `bash /srv/brizz/app/deploy/deploy.sh`. It swaps in the portfolio,
   updates the ROM site and checks every page through gunicorn.
3. nginx, once:
   - back up the site file: `cp /etc/nginx/sites-available/brizz /etc/nginx/sites-available/brizz.bak`
     (use the real file name from `ls /etc/nginx/sites-enabled`)
   - in the brizz.uz `server { … }` block that has the SSL lines, replace the
     `location` blocks with the contents of `nginx-brizz-locations.conf`
   - `nginx -t && systemctl reload nginx`
4. Check in a browser: `https://brizz.uz/` (portfolio),
   `https://brizz.uz/ports/`, `https://brizz.uz/devices/ziyi/` (should land
   on `/ports/devices/ziyi/`), `/admin/`, and a blog image under `/media/`.

## Roll back

nginx: `cp /etc/nginx/sites-available/brizz.bak /etc/nginx/sites-available/brizz && nginx -t && systemctl reload nginx`

ROM site: `sudo -u brizz git -C /srv/brizz/app checkout main && systemctl restart brizz.service`

## Later updates

- Portfolio: rebuild, copy to `/srv/brizz/portfolio-new/`, run `deploy.sh`.
- ROM site: push the branch, run `deploy.sh`.

## Deploying an update

On the server, as root:

```bash
curl -fsSL https://raw.githubusercontent.com/brizzzzuy/brizz-roms/main/deploy/live/go-live.sh | bash
```

It backs up the site and nginx config, pulls `main`, copies `portfolio/`, collects static files,
restarts the site and prints a status line per page. The last line names the rollback script.
