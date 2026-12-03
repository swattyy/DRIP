# Self-hosting DRIP

DRIP runs on one Linux box (a home server or VM) with Docker Compose, keeps photos on a NAS share, and is
published through a Cloudflare Tunnel (or kept private on a VPN such as Tailscale).

| Container | What it does | Network |
|---|---|---|
| `app` | Express API + built React frontend, port 8440 on 127.0.0.1 | internal + internet (Gemini) |
| `db` | Postgres 16, data in the `drip_dbdata` volume | internal only |
| `bg` | rembg background removal (IS-Net), 2.5 GB memory cap | internal only |

Photos live on an SMB share mounted at `/mnt/nas-drip` (SMB 3.1.1 with encryption, using a dedicated non-admin
account that can only reach that share). The share holds `originals/`, `processed/`, `web/` (grid-sized WebP copies),
`db-backups/` and `archive/`. The app refuses to start unless the share's `.drip-nas-share` marker file exists, so it
never writes to an empty mountpoint.

## Layout on the server

| Path | Purpose |
|---|---|
| `/opt/drip` | the code (copied from this repo) |
| `/etc/drip/drip.env` | `DATABASE_URL`, `SESSION_SECRET`, `ADMIN_PASSWORD_HASH`, `GEMINI_API_KEY`, `GEMINI_MODEL` (root, 0600) |
| `/etc/drip/db.env` | `POSTGRES_PASSWORD` (root, 0600) |
| `/etc/drip/nas.cred` | SMB credential for the NAS account (root, 0600) |
| `/etc/fstab` | `//<nas>/DRIP /mnt/nas-drip cifs credentials=/etc/drip/nas.cred,vers=3.1.1,seal,uid=1000,gid=1000,file_mode=0660,dir_mode=0770,cache=none,nolease,closetimeo=0,_netdev,nofail` |
| `drip.service` | runs `docker compose up -d`; only starts when the share is mounted and the marker exists |
| `drip-backup.timer` | nightly `pg_dump` to `<share>/db-backups`, keeps the newest 14 |

See `../.env.example` for every setting.

## First-time setup

1. Create the NAS share and a non-admin account limited to it; mount it at `/mnt/nas-drip` (fstab line above) and
   create the marker: `touch /mnt/nas-drip/.drip-nas-share`.
2. Copy the repo to `/opt/drip`, write `/etc/drip/drip.env` and `/etc/drip/db.env` (see `.env.example`).
   Make the password hash with `printf '%s' 'your password' | node scripts/hash-password.js`.
3. `cd /opt/drip && docker compose build && docker compose up -d`, then install the units:
   `sudo cp deploy/drip*.service deploy/drip-backup.timer /etc/systemd/system/ && sudo systemctl enable --now drip drip-backup.timer`
   and the helper scripts: `sudo install -m 755 deploy/drip-backup.sh /usr/local/sbin/drip-backup` (same for
   `drip-set-password.sh` and `drip-set-gemini-key.sh`).
4. Optional demo data: `docker compose run --rm -v "$PWD/demo:/demo:ro" app node scripts/seed-demo.js /demo`.
5. Publish it: a Cloudflare Tunnel ingress rule pointing your hostname at `http://127.0.0.1:8440`, or
   `tailscale serve --bg --https=8440 http://127.0.0.1:8440` to keep it private.

## Updating the code

```sh
# from a checkout: ship the committed tree (git archive keeps LF line endings;
# a tar of a Windows working copy would send CRLF and break the shell scripts)
git -c core.autocrlf=false archive HEAD | ssh <server> 'tar -xf - -C /opt/drip'
ssh <server> 'cd /opt/drip && docker compose build app && sudo docker compose up -d app'
# rebuild bg the same way only when Dockerfile.bg or server/bg-service.py changed
```

## Common tasks

- Change the login password: `ssh -t <server> sudo drip-set-password`
- Set or replace the Gemini API key (prompts, finds a working Flash model, tests web search, restarts the app):
  `ssh -t <server> sudo drip-set-gemini-key`
- Logs: `ssh <server> 'cd /opt/drip && docker compose logs -f app'`
- Manual backup: `ssh <server> sudo drip-backup`
- Restore a backup: `docker compose exec -T db pg_restore -U drip -d drip --clean < /mnt/nas-drip/db-backups/<file>.dump`
- Re-run AI on every item (writes a before/after report to the share):
  `docker compose run --rm app node scripts/reanalyze-all.js`

## Background removal model

`isnet-general-use` is the default because BiRefNet models need 6.5 GB+ of RAM per image on CPU. On a bigger host:
`docker compose build --build-arg REMBG_MODEL=birefnet-general bg` and raise `mem_limit` for `bg` in `compose.yaml`.

## Privacy defaults

- Visitors can browse, but prices are masked to the first digit and the raw camera photos (which can contain GPS)
  are never served to them; only the logged-in owner gets originals and real values.
- Every write needs the owner session (scrypt-hashed password, signed HttpOnly cookie, same-origin check).
