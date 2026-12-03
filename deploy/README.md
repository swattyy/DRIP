# Deploying DRIP on the home server

DRIP runs on the home server with Docker Compose:

| Container | What it does | Network |
|---|---|---|
| `app` | Express API + built frontend, port 8440 on 127.0.0.1 | internal + internet (Gemini) |
| `db` | Postgres 16, data in the `drip_dbdata` volume | internal only |
| `bg` | rembg background removal (IS-Net), 2.5 GB memory cap | internal only |

Photos live on the Synology `DRIP` share, mounted at `/mnt/nas-drip` (SMB 3.1.1, encrypted, `drip-svc` account).
The share holds `originals/`, `processed/`, `web/` (WebP grid copies), `db-backups/` and `archive/`.
`tailscale serve` publishes the app at **https://drip.example.ts.net:8440** (tailnet only).

## Files on the server

| Path | Purpose |
|---|---|
| `/opt/drip` | the code (copied from this repo) |
| `/etc/drip/drip.env` | `DATABASE_URL`, `SESSION_SECRET`, `ADMIN_PASSWORD_HASH`, `GEMINI_API_KEY` (root, 0600) |
| `/etc/drip/db.env` | `POSTGRES_PASSWORD` (root, 0600) |
| `/etc/drip/nas.cred` | `drip-svc` SMB credential (root, 0600) |
| `/etc/fstab` | `//nas.local/DRIP /mnt/nas-drip cifs credentials=/etc/drip/nas.cred,vers=3.1.1,seal,uid=1000,gid=1000,file_mode=0660,dir_mode=0770,cache=none,nolease,closetimeo=0,_netdev,nofail` |
| `drip.service` | runs `docker compose up -d`; only starts when the share is mounted and `.drip-nas-share` exists |
| `drip-backup.timer` | nightly `pg_dump` to `DRIP/db-backups`, keeps the newest 14 |

## Updating the code

```sh
# from a checkout on the laptop: ship the committed tree (git archive keeps LF line endings;
# a tar of a Windows working copy would send CRLF and break the shell scripts)
git -c core.autocrlf=false archive HEAD | ssh server 'tar -xf - -C /opt/drip'
ssh server 'cd /opt/drip && docker compose build app && sudo docker compose up -d app'
# rebuild bg the same way only when Dockerfile.bg or server/bg-service.py changed
```

## Common tasks

- Change the login password: `ssh -t server sudo drip-set-password`
- Set or replace the Gemini API key (prompts, tests it, restarts the app): `ssh -t server sudo drip-set-gemini-key`
- Logs: `ssh server 'cd ~/drip && docker compose logs -f app'`
- Manual backup: `ssh server sudo drip-backup`
- Restore a backup: `docker compose exec -T db pg_restore -U drip -d drip --clean < /mnt/nas-drip/db-backups/<file>.dump`

## First-time setup (done 2026-12-01)

`deploy/drip-nas-setup.ps1` (run on the laptop) ran steps 1 and 2 in one go after one NAS sudo password.

1. `deploy/drip-nas-setup.py` (run on the NAS with sudo) created the `DRIP` share (data checksums, 50 GB quota,
   hidden, admin-only recycle bin), the non-admin `drip-svc` account (RW on DRIP, NA on every other share,
   `/sbin/nologin`) and a daily 03:30 snapshot schedule copied from Media. Its log is `~swatyy/drip-nas-setup.log`.
   It could not read app-privilege rules through the API, so limiting `drip-svc` to SMB is a DSM step:
   Control Panel > User & Group > drip-svc > Edit > Applications: deny everything except SMB.
2. `deploy/drip-nas-cutover.sh` mounted the share, copied the photos from the Supabase export with sha256 checks
   (261 files, plus 80 older local versions and metadata snapshots in `archive/`), and enabled `drip.service`
   and `drip-backup.timer`.
3. `scripts/seed-from-export.js` loaded the 72 items and 11 outfits exported from Supabase.

## Background removal model

`isnet-general-use` is the default because BiRefNet models need 6.5 GB+ of RAM per image on CPU, more than the
VM can spare. On a bigger host: `docker compose build --build-arg REMBG_MODEL=birefnet-general bg` and raise
`mem_limit` for `bg` in `compose.yaml`.
