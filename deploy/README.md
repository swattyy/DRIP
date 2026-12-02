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
# from a checkout on the laptop
tar --exclude=node_modules --exclude=dist --exclude=recovery --exclude=photos --exclude=.git -cf - . \
  | ssh server 'tar -xf - -C /opt/drip'
ssh server 'cd /opt/drip && docker compose build && sudo systemctl restart drip'
```

## Common tasks

- Change the login password: `ssh -t server sudo drip-set-password`
- Logs: `ssh server 'cd ~/drip && docker compose logs -f app'`
- Manual backup: `ssh server sudo drip-backup`
- Restore a backup: `docker compose exec -T db pg_restore -U drip -d drip --clean < /mnt/nas-drip/db-backups/<file>.dump`

## First-time setup (done 2026-12-01)

1. `drip-nas-setup.py` (run on the NAS with sudo) created the `DRIP` share (checksums, 50 GB quota, hidden),
   the non-admin `drip-svc` account (RW on DRIP only, no access to other shares, SMB only) and the snapshot schedule.
2. `deploy/drip-nas-cutover.sh` mounted the share, copied the photos from the Supabase export with sha256 checks,
   and enabled `drip.service` and `drip-backup.timer`.
3. `scripts/seed-from-export.js` loaded the 72 items and 11 outfits exported from Supabase.

## Background removal model

`isnet-general-use` is the default because BiRefNet models need 6.5 GB+ of RAM per image on CPU, more than the
VM can spare. On a bigger host: `docker compose build --build-arg REMBG_MODEL=birefnet-general bg` and raise
`mem_limit` for `bg` in `compose.yaml`.
