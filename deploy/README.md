# Deployment

Caddy serves the built frontend and passes `/api/` to one Gunicorn process, which uses a SQLite file. No Docker, no Redis. The frontend is built on your machine; the server needs no Node.

The commands are for Ubuntu 24.04 or a similar system with Python 3.12 or newer. Caddy and Gunicorn together use about 170 MB of memory, and up to about 300 MB for a moment when several people log in at once.

## You need

- A domain that points to the server, for example a free [DuckDNS](https://www.duckdns.org/) subdomain. The login cookie needs HTTPS.
- Ports 80 and 443 open. On Oracle Cloud that is an ingress rule in the security list of the network, and on its Ubuntu images also the local firewall:
  ```bash
  sudo iptables -I INPUT -p tcp -m multiport --dports 80,443 -j ACCEPT
  sudo netfilter-persistent save
  ```
- [Caddy](https://caddyserver.com/docs/install), installed from its package repository.
- A second server for the backups.

## First installation

1. On the server:
   ```bash
   sudo apt install python3-venv rsync openssh-client
   sudo useradd --system --create-home --home-dir /var/lib/leetrack --shell /usr/sbin/nologin leetrack
   sudo install -d -o "$USER" /opt/leetrack
   ```
2. On your machine, in the repository:
   ```bash
   deploy/update.sh user@server
   ```
3. On the server:
   ```bash
   cd /opt/leetrack
   python3 -m venv .venv
   .venv/bin/pip install -r requirements.txt
   sudo install -d -o leetrack -g leetrack -m 700 instance
   sudo install -o root -g leetrack -m 640 .env.template .env
   sudo nano .env
   ```
   In `.env`, remove the comments you do not need and set:

   | Setting | Value |
   |---|---|
   | `OPENAI_API_KEY` | Your Groq key |
   | `SECRET_AUTHENTIFICATION_KEY` | A new one, from `python3 -c "import secrets; print(secrets.token_hex(32))"` |
   | `DATABASE_URL` | `sqlite:///leetrack.sqlite3` |
   | `FRONTEND_ORIGIN` | `https://your-domain` |
   | `DEBUG` | `False` |
   | `BEHIND_PROXY` | `True`, so that rate limits see the visitor's address and not Caddy's |
   | `AI_DAILY_LIMIT_PER_USER`, `AI_DAILY_LIMIT_TOTAL` | What your Groq plan allows |
   | `BACKUP_TARGET` | See [Backups](#backups) |

4. Create the database and start the services:
   ```bash
   sudo -u leetrack .venv/bin/python src/backend/manage.py db upgrade
   sudo -u leetrack .venv/bin/python src/backend/manage.py import-catalog
   sudo cp deploy/leetrack.service deploy/leetrack-backup.service deploy/leetrack-backup.timer /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now leetrack
   ```
5. Put your domain into `deploy/Caddyfile` on your machine, run `update.sh` again, and then on the server:
   ```bash
   sudo cp /opt/leetrack/deploy/Caddyfile /etc/caddy/Caddyfile
   sudo systemctl reload caddy
   ```
6. Open `https://your-domain`, register, and run a Python solution.

## Backups

A timer copies the database every night at 03:15 to `BACKUP_TARGET`, for example `backup@second-server:leetrack`. Files are named after the day of the month, so a month of copies is kept.

```bash
# On this server: a key without passphrase for the leetrack user
sudo -u leetrack mkdir -p -m 700 /var/lib/leetrack/.ssh
sudo -u leetrack ssh-keygen -t ed25519 -N "" -f /var/lib/leetrack/.ssh/id_ed25519
sudo cat /var/lib/leetrack/.ssh/id_ed25519.pub
```

On the second server, create a user for this only, add the key to its `~/.ssh/authorized_keys` and create the folder `leetrack`. Then, on this server, connect once to check and accept its host key, and run a first backup:

```bash
sudo -u leetrack ssh backup@second-server ls leetrack
sudo systemctl start leetrack-backup          # "journalctl -u leetrack-backup" shows errors
sudo systemctl enable --now leetrack-backup.timer
```

A failed backup sends no message, so look at the folder now and then.

The backups contain e-mail addresses and password hashes. Oracle may reclaim idle free instances, so if both servers are there, keep a copy somewhere else too.

**Restore:** unpack a copy, then:

```bash
sudo systemctl stop leetrack
sudo install -o leetrack -g leetrack -m 600 leetrack-24.sqlite3 /opt/leetrack/instance/leetrack.sqlite3
sudo systemctl start leetrack
```

## Update

Run `deploy/update.sh user@server` on your machine, then on the server:

```bash
cd /opt/leetrack
sudo systemctl start leetrack-backup
.venv/bin/pip install -r requirements.txt
sudo -u leetrack .venv/bin/python src/backend/manage.py db upgrade
sudo -u leetrack .venv/bin/python src/backend/manage.py import-catalog
sudo systemctl restart leetrack
```

If a file in `deploy/` changed, copy it again as in the first installation.

## Problems

`journalctl -u leetrack` and `journalctl -u caddy` show the logs. Restarting `leetrack` resets the rate limits, including the daily ones.
