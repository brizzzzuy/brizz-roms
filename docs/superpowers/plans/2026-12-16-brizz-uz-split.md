# brizz.uz split Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the BrizZ ROM site under `/ports/` in the round 9 design, fed by real database data, and prepare nginx so the portfolio serves `/`.

**Architecture:** Django keeps all ROM pages; `firmwaresite/urls.py` mounts every app under `ports/`. Each view adds a `page_data` dict (built by small per-app serializer functions) that templates emit with `{{ page_data|json_script:"page-data" }}`, the exact element the round 9 scene scripts already read. Prototype JS/CSS/fonts move into `static/ports/`. nginx serves the portfolio folder at `/` and 301-redirects the old paths.

**Tech Stack:** Django 4.2.25, Python 3.13, whitenoise 6.8.2, Three.js 0.170 (bundled `three-170.min.js`), nginx.

**Spec:** `docs/superpowers/specs/2026-12-16-brizz-uz-split-design.md`

**Prototype source (read-only):** `C:/Users/bzz/AppData/Roaming/Claude/scratch-workspaces/94ed5b91-7208-4b95-89d6-283d41a511ed/65d9391d-667a-47d0-b31a-c16b941b1ba5/scratch-2026-12-15-05ae8c/variants/round9/site/` (below: `PROTO/`).

## Global Constraints

- No model, migration, admin or content changes.
- Never invent data: a missing value is `null` in page data and renders nothing; no `#` links, no placeholder downloads.
- `/admin/`, `/static/`, `/media/` stay at their current paths.
- Palette, type and motion exactly as `PROTO/site.css` and `PROTO/engine.js`; no new colors.
- Quality floor: 375 px works with no sideways scroll, visible keyboard focus, `prefers-reduced-motion` shows a finished still frame, still fallback when WebGL fails, zero console errors.
- Old paths `/devices/…`, `/blog/…`, `/tweaks/…`, `/about/` → 301 to `/ports/<same path>?<same query>`.

## Review Focus

- Device with zero builds: detail page renders, scene shows the device alone, no empty table chrome. (Task 4 test)
- Build with blank `changelog_link` / `install_guide_link`: those buttons are absent, not dead. (Task 4 test)
- A codename with no prototype (any new device added in admin): detail page works with the generic device scene. (Task 4 test)
- Post `content` containing `<script>` or line breaks: shown escaped, paragraphs kept (`linebreaks`). (Task 5 test)
- Names with quotes, `<` or non-Latin letters inside page data: `json_script` escapes them, the page still parses. (Task 2 test)

---

### Task 1: Local environment and live snapshot

**Files:** none created; commits the existing uncommitted edits.

- [ ] **Step 1:** Install Python 3.13 (`winget install -e --id Python.Python.3.13`), create `venv` in the app folder, `venv/Scripts/pip install -r requirements.txt`.
- [ ] **Step 2:** Run `venv/Scripts/python manage.py check` → `System check identified no issues`.
- [ ] **Step 3:** Commit the current uncommitted files as-is: message `Live snapshot before /ports redesign`. Confirm `venv/` and `db.sqlite3` are ignored, not committed.

### Task 2: Routing under /ports and page-data serializers

**Files:**
- Modify: `firmwaresite/urls.py`, `core/views.py`, `devices/views.py`, `tweaks/views.py`, `blog/views.py`
- Create: `devices/serializers.py`, `tweaks/serializers.py`, `blog/serializers.py`, `core/serializers.py`
- Test: `core/tests.py`, `devices/tests.py`

**Interfaces (Produces):**
- `devices.serializers.device_dict(d: Device) -> dict` keys: `brand, name, codename, maintainer, latest_version, released_date, size, image` (`'N/A'` and `''` become `None`; dates ISO strings; image = `.url` or `None`).
- `devices.serializers.build_dict(b: Build) -> dict` keys: `build_version, android_version, build_type, size, release_date, is_maintained, download_link, changelog_link, install_guide_link, notes` (`notes` always `None`; blank URLs → `None`).
- `tweaks.serializers.tweak_dict(t) -> dict` keys: `name, description, icon, download_link`.
- `blog.serializers.post_dict(p) -> dict` keys: `title, slug, featured_image, author, date`.
- `core.serializers.member_dict(m) -> dict` keys: `name, role, codename, avatar` (`codename` always `None`).
- Every view adds `page_data` to its context, shaped exactly as `PROTO/<page>/index.html`'s `#page-data`: home `{"devices": [...]}`, list `{"devices": [...]}`, detail `{"device": {...}, "builds": [...]}`, tweaks `{"tweaks": [...]}`, blog `{"posts": [...]}`, post `{"post": {...}}`, about `{"members": [...]}`.

- [ ] **Step 1: Failing tests**

```python
# core/tests.py
def test_ports_urls(self):
    self.assertEqual(reverse('core:home'), '/ports/')
    self.assertEqual(reverse('devices:device_detail', args=['ziyi']), '/ports/devices/ziyi/')
    for path in ['/ports/', '/ports/devices/', '/ports/tweaks/', '/ports/blog/', '/ports/about/']:
        self.assertEqual(self.client.get(path).status_code, 200)
    self.assertEqual(self.client.get('/devices/').status_code, 404)  # nginx redirects, Django never sees it
    self.assertEqual(self.client.get('/admin/login/').status_code, 200)

# devices/tests.py
def test_device_dict_nulls(self):   # Device(latest_version='N/A', size='', image=None)
    self.assertIsNone(device_dict(d)['latest_version']); self.assertIsNone(device_dict(d)['size']); self.assertIsNone(device_dict(d)['image'])
def test_page_data_escapes(self):   # Device name 'Mi "13" </script> Лайт'
    html = self.client.get('/ports/devices/').content.decode()
    self.assertNotIn('</script> Лайт', html.split('id="page-data"')[1].split('</script>')[0] + '</script>')
    self.assertEqual(json.loads(<page-data text>)['devices'][0]['name'], 'Mi "13" </script> Лайт')
```

- [ ] **Step 2:** `venv/Scripts/python manage.py test` → the new tests FAIL (`/ports/` 404).
- [ ] **Step 3:** In `firmwaresite/urls.py` wrap the four includes in `path('ports/', include([...]))`; keep `admin/` at root. Add the serializers and `page_data`. Temporarily add `{{ page_data|json_script:"page-data" }}` to the old templates so the escape test has a target (replaced in Tasks 3–6).
- [ ] **Step 4:** `manage.py test` → all PASS.
- [ ] **Step 5:** Commit `Mount ROM site under /ports with page data`.

### Task 3: Shared shell and Free spin home (Codex)

**Files:**
- Create: `static/ports/` ← `PROTO/engine.js, profile.js, site.css, home.js, assets/*`; `templates/ports/base.html`
- Modify: `core/templates/core/home.html` (rewrite on `ports/base.html`)

**Interfaces:** `templates/ports/base.html` blocks `title`, `page_data` (emits `json_script`), `scene` (page canvas + script tags), `content`, `scripts`. Header/footer links use `{% url %}` only; asset paths use `{% static 'ports/…' %}`. Portfolio link in the header/footer points to `/`.

- [ ] **Step 1:** Port header, footer, page transition and fonts from `PROTO/index.html` into `ports/base.html`; port the home page body.
- [ ] **Step 2:** `manage.py test` still passes; `runserver`, open `/ports/` at 1280×800 and 375×812: Free spin renders, no console errors, no `404` in the network log.
- [ ] **Step 3:** Commit `Ports shell and Free spin home`.

### Task 4: Devices list and device detail (Codex)

**Files:** Create `static/ports/devices/scene.js`, `static/ports/device/scene.js` (from PROTO); rewrite `devices/templates/devices/device_list.html`, `device_detail.html`. Test: `devices/tests.py`.

- [ ] **Step 1: Failing tests**

```python
def test_detail_no_builds(self):        # device 'newdev' with zero builds
    r = self.client.get('/ports/devices/newdev/'); self.assertEqual(r.status_code, 200)
    self.assertEqual(json.loads(page_data(r))['builds'], [])
def test_blank_links_not_rendered(self):  # build with changelog_link='' install_guide_link=''
    html = self.client.get('/ports/devices/ziyi/').content.decode()
    self.assertNotIn('href=""', html); self.assertNotIn('href="#"', html)
def test_brand_filter(self):
    self.assertEqual([d['brand'] for d in json.loads(page_data(self.client.get('/ports/devices/?brand=Xiaomi')))['devices']], ['Xiaomi', ...])
```

- [ ] **Step 2:** Tests fail → port templates and scenes (detail page uses the generic device scene for every codename; brand filter links keep `?brand=`).
- [ ] **Step 3:** Tests pass; browser check both pages at both sizes, a device with zero builds included.
- [ ] **Step 4:** Commit `Devices pages in the new design`.

### Task 5: Tweaks, blog list, blog post (Codex)

**Files:** `static/ports/tweaks/scene.js`, `static/ports/blog/scene.js`, `static/ports/blog/post/scene.js`; rewrite `tweaks/templates/tweaks/tweak_list.html`, `blog/templates/blog/blog.html`, `blog_detail.html`. Test: `blog/tests.py`.

- [ ] **Step 1: Failing test**

```python
def test_post_content_escaped_with_paragraphs(self):  # content 'Line one\n\n<script>x</script>'
    html = self.client.get('/ports/blog/<slug>/').content.decode()
    self.assertIn('<p>Line one</p>', html); self.assertIn('&lt;script&gt;x&lt;/script&gt;', html)
```

- [ ] **Step 2:** Port the three pages; post body is `{{ post.content|linebreaks }}`; the post scene's letter is the post title's first letter.
- [ ] **Step 3:** Tests pass; browser check at both sizes, an empty tweaks list and empty blog included.
- [ ] **Step 4:** Commit `Tweaks and blog in the new design`.

### Task 6: About (Codex)

**Files:** `static/ports/about/scene.js`; rewrite `core/templates/core/about.html`.

- [ ] **Step 1:** Port; team list from `TeamMember` (name, role, avatar if set, else initials).
- [ ] **Step 2:** Browser check at both sizes; `manage.py test` passes.
- [ ] **Step 3:** Commit `About in the new design`.

### Task 7: Server config and portfolio link (not deployed)

**Files:** Create `deploy/nginx-brizz.conf`, `deploy/deploy.sh`, `deploy/README.md`. Modify portfolio `C:/Users/bzz/Desktop/projs/brizz-portfolio/content.json` contact link `brizz.uz` → `https://brizz.uz/ports/` (then `node build.mjs`, commit there).

- [ ] **Step 1:** nginx: `root /srv/brizz/portfolio; index index.html;` for `/`; `location ~ ^/(devices|blog|tweaks|about)(/.*)?$ { return 301 /ports/$1$2$is_args$args; }`; `/ports/`, `/admin/`, `/static/` → `proxy_pass http://127.0.0.1:8001`; `/media/` alias as today.
- [ ] **Step 2:** `deploy.sh`: back up the current nginx site file, copy portfolio to `/srv/brizz/portfolio`, pull branch, `collectstatic`, reload gunicorn (existing `reload-live.sh` logic), `nginx -t && systemctl reload nginx`; README gives the one-line rollback.
- [ ] **Step 3:** Commit `Deploy config for / and /ports (not applied)`.

### Task 8: Whole-branch verification (Claude)

- [ ] `manage.py test` all pass; `node --check` on every file in `static/ports/`.
- [ ] Every page at 1280×800 and 375×812: no console errors, no sideways scroll, no covered text, reduced motion still frame, keyboard focus visible.
- [ ] `git diff main --stat` touches no `models.py` and no `migrations/`.
