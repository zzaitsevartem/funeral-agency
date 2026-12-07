# Production CD for Favorit

Production runs on the Reg.Cloud VPS at `/opt/favorit`. Pushes to the durable `production` branch deploy only after the frontend and backend CI jobs pass and the GitHub `production` environment approves the run. `PRODUCTION_CD_ENABLED` remains off until the one-time GitHub and VPS setup below is complete.

## Restricted SSH design

The runner makes one pinned-host-key SSH connection and sends only a short header (`commit SHA`, archive byte count, SHA-256 digest) followed by the compressed amd64 image archive. The VPS wrapper accepts a 40-character lowercase commit SHA, a bundle up to 2 GiB and its digest. It budgets the actual archive size plus 1 GiB for image expansion measured on the current VPS and retains 512 MiB of free space after that; it applies the combined budget when staging and Docker share a filesystem, or the appropriate portion on each filesystem when they differ. It stores the stream in root-owned `/opt/favorit/deploy-staging`, then calls the fixed root-owned deploy script. The authorized-key forced command overrides client-supplied SSH commands; the wrapper rejects arguments, extra input, incomplete streams, digest mismatches, and concurrent runs. Compose, Caddy, `.env`, the wrapper, and the deploy script are owned by the VPS administrator and are never sent by GitHub Actions.

The SSH identity must not belong to the `docker` group. Docker documents that group as granting root-level privileges. The authorized key is limited to the fixed wrapper, with forwarding and PTY disabled; a single exact sudo rule permits only that no-argument wrapper. The wrapper runs as root because deployment must manage Docker and production files.

## One-time VPS setup (administrator/root)

Generate a separate key on the developer Mac. Keep the private file local; only the `.pub` line goes to the VPS. Do not reuse the temporary root key used for the initial rollout:

```sh
ssh-keygen -t ed25519 -a 64 -C github-actions-favorit -f "$HOME/.ssh/favorit-deploy-ed25519"
chmod 600 "$HOME/.ssh/favorit-deploy-ed25519"
cat "$HOME/.ssh/favorit-deploy-ed25519.pub"
```

From a checkout of the reviewed `production` commit, copy just the two reviewed scripts to the VPS using the administrator's existing pinned root SSH access. On the Mac, install the verified host pin and copy the scripts:

```sh
install -m 600 /dev/null "$HOME/.ssh/favorit-root-known_hosts"
printf '%s\n' '195.208.113.251 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDW9iHUsB4ePzxbJoiv7HasMmI2ZjE/ypF1brkvzdVWU' > "$HOME/.ssh/favorit-root-known_hosts"
scp -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$HOME/.ssh/favorit-root-known_hosts" infra/favorit-deploy-wrapper infra/deploy-production.sh root@195.208.113.251:/root/
```

Then, in a root shell on the VPS, create the locked account, install the scripts, and create its staging directory:

```sh
useradd --create-home --shell /bin/bash favorit-deploy
passwd -l favorit-deploy
install -o root -g root -m 750 /root/favorit-deploy-wrapper /usr/local/sbin/favorit-deploy-wrapper
install -o root -g root -m 750 /root/deploy-production.sh /usr/local/libexec/favorit-deploy-production.sh
install -d -o root -g root -m 700 /opt/favorit/deploy-staging
install -d -o favorit-deploy -g favorit-deploy -m 700 /home/favorit-deploy/.ssh
```

As root, install the one public key. Replace the placeholder with the complete `.pub` line from the Mac, preserving the `restrict,command=...` prefix. Do not put the private key here:

```sh
cat > /home/favorit-deploy/.ssh/authorized_keys <<'KEY'
restrict,command="/usr/bin/sudo -n /usr/local/sbin/favorit-deploy-wrapper" ssh-ed25519 REPLACE_WITH_PUBLIC_KEY github-actions-favorit
KEY
chown favorit-deploy:favorit-deploy /home/favorit-deploy/.ssh/authorized_keys
chmod 600 /home/favorit-deploy/.ssh/authorized_keys
printf '%s\n' 'favorit-deploy ALL=(root) NOPASSWD: /usr/local/sbin/favorit-deploy-wrapper ""' > /etc/sudoers.d/favorit-deploy
chmod 440 /etc/sudoers.d/favorit-deploy
visudo -cf /etc/sudoers.d/favorit-deploy
```

The production files `/opt/favorit`, `/opt/favorit/compose.sh`, `/opt/favorit/compose.production.yaml`, `/opt/favorit/compose.prebuilt.yaml`, `/opt/favorit/infra/Caddyfile`, `/opt/favorit/.env`, and `/opt/favorit/RELEASE_COMMIT` must remain controlled by the VPS administrator. The deploy account must not be able to modify those files, their parent directories, the wrapper, or the deploy script.

Add this exact command to `/etc/sudoers.d/favorit-deploy` with `visudo -f` (replace the username only if the dedicated account uses a different name):

```sudoers
favorit-deploy ALL=(root) NOPASSWD: /usr/local/sbin/favorit-deploy-wrapper ""
```

The key's `authorized_keys` entry should be exactly this shape, with the generated public key appended:

```text
restrict,command="/usr/bin/sudo -n /usr/local/sbin/favorit-deploy-wrapper" ssh-ed25519 AAAA... github-actions-favorit
```

`restrict` disables PTY, agent, X11, and port forwarding. Keep this key as the account's only authorized key; do not enable password-based SSH for the account. The forced command and wrapper accept no client command or arguments. This is a fixed root-owned operation, not a general shell or Docker socket grant.

The account password is locked and its only key forces the wrapper; do not add it to the `docker` group or enable another key. The wrapper accepts only an exact archive stream and invokes a fixed root-owned script. Verify an empty stream is rejected before use: from the Mac, create the pinned host file from the verified line below, then run `ssh -i "$HOME/.ssh/favorit-deploy-ed25519" -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$HOME/.ssh/favorit-deploy-known_hosts" favorit-deploy@195.208.113.251 </dev/null`; this must exit nonzero. No deployment occurs in this check. Do not put an administrator password in GitHub secrets. If the wrapper/deploy logic changes later, an administrator must review and install the new root-owned script out of band before enabling that release.

## GitHub setup

In repository Settings → Environments, create `production`, allow only the `production` branch, and require owner approval before deployment. Protect `production` so changes arrive through reviewed pull requests with the `Frontend build` and `Backend build` checks passing. Keep the repository variable `PRODUCTION_CD_ENABLED` absent or `false` until the end of setup.

Add these environment variables:

| Name | Value |
| --- | --- |
| `DEPLOY_HOST` | `195.208.113.251` |
| `DEPLOY_USER` | `favorit-deploy` (or the dedicated account name used above) |
| `DEPLOY_KNOWN_HOSTS` | The verified host-key line for `195.208.113.251` shown below |

Add `DEPLOY_SSH_KEY` as an environment secret. Generate a key used only by this restricted forced-command account. The workflow requires strict host-key checking and does not run `ssh-keyscan` at deploy time.

In the `production` environment, add variables `DEPLOY_HOST=195.208.113.251`, `DEPLOY_USER=favorit-deploy`, and `DEPLOY_KNOWN_HOSTS` equal to the exact pinned host-key line below. Add environment secret `DEPLOY_SSH_KEY` with the contents of the local private file `~/.ssh/favorit-deploy-ed25519`; enter it directly in GitHub's secret editor and never commit or print it. Keep environment approval enabled. After the VPS forced-command test, branch protection, environment variables, and secret are verified, set repository variable `PRODUCTION_CD_ENABLED=true`. Only an approved push to `production` can deploy; pull requests, `main`, and manual workflow runs cannot deploy.

The verified pinned host-key line is public and can also be used for manual releases:

```text
195.208.113.251 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDW9iHUsB4ePzxbJoiv7HasMmI2ZjE/ypF1brkvzdVWU
```

## What a release does

The runner builds `linux/amd64` backend and frontend images from the triggering commit, tags both with the full commit SHA, and sends their compressed Docker archive with its byte count and SHA-256 digest in one SSH stream. It sends no Compose, Caddy, `.env`, or executable script. The VPS wrapper checks the release SHA, size, digest, disk reserve and stream boundary before accepting the archive.

The fixed deploy script loads and inspects both SHA-tagged images, checks that the current admin bootstrap is closed, confirms the existing `primary` account and PostgreSQL volume, and leaves the configured JWT secret unchanged. It updates only image references in `/opt/favorit/compose.prebuilt.yaml`; server-owned Compose and Caddy files stay in place. If Prisma reports pending migrations, it saves a PostgreSQL dump under `/opt/favorit/backups/` before applying them. It then waits for backend, frontend and Caddy health, verifies HTTPS `/health`, legacy `/admin` 404 and the current hidden sign-in route's noindex header, and records the SHA in `RELEASE_COMMIT`.

On failure after image-reference changes, the script restores the prior image references and `.env`, restarts the previous app images, and removes the staged archive. Additive migrations are left in place; do not add a destructive migration without a separate rollback plan. Database dumps remain on the VPS and are not an off-site backup. The restricted workflow does not rotate the hidden admin entry route.

## Manual release from VS Code terminal

Use the same restricted SSH account and pinned host key if GitHub Actions is unavailable. Run these commands from the repository root on a clean, validated commit on `production`; they build both amd64 images and send the archive directly to the forced-command wrapper. The key stays in the local SSH directory and is never placed in the repository.

```sh
set -euo pipefail
export DEPLOY_HOST=195.208.113.251
export DEPLOY_USER=favorit-deploy
export FAVORIT_DEPLOY_KEY="$HOME/.ssh/favorit-deploy-ed25519"
export FAVORIT_KNOWN_HOSTS="$HOME/.ssh/favorit-deploy-known_hosts"
printf '%s\n' '195.208.113.251 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDW9iHUsB4ePzxbJoiv7HasMmI2ZjE/ypF1brkvzdVWU' > "$FAVORIT_KNOWN_HOSTS"
chmod 600 "$FAVORIT_KNOWN_HOSTS"
test "$(git branch --show-current)" = production
test -z "$(git status --porcelain)"
SHA=$(git rev-parse HEAD)
test "$(git show -s --format=%s "$SHA")" != ""
docker buildx build --platform linux/amd64 --pull --load --tag "favorit-backend:${SHA}-amd64" backend
docker buildx build --platform linux/amd64 --pull --load --tag "favorit-frontend:${SHA}-amd64" frontend
ARCHIVE="/private/tmp/favorit-images-${SHA}.tar.gz"
trap 'rm -f -- "$ARCHIVE"' EXIT
docker save "favorit-backend:${SHA}-amd64" "favorit-frontend:${SHA}-amd64" | gzip -1 > "$ARCHIVE"
SIZE=$(wc -c < "$ARCHIVE" | tr -d ' ')
DIGEST=$(shasum -a 256 "$ARCHIVE" | awk '{print $1}')
ssh-keygen -y -f "$FAVORIT_DEPLOY_KEY" >/dev/null
{ printf '%s %s %s\n' "$SHA" "$SIZE" "$DIGEST"; cat "$ARCHIVE"; } | \
  ssh -i "$FAVORIT_DEPLOY_KEY" -o BatchMode=yes -o IdentitiesOnly=yes \
    -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$FAVORIT_KNOWN_HOSTS" \
    "$DEPLOY_USER@$DEPLOY_HOST"
```

The wrapper verifies the SHA, archive size/digest, stream boundary and disk reserve before the fixed deploy script runs. Manual releases use the same migration backup, health checks and rollback behavior as CD.

## Activation status

Automatic deployment remains disabled until the administrator has installed and verified the restricted root wrapper, forced-command key and sudo rule, and the GitHub `production` environment, pinned host-key variable, environment secret, approval rule and `PRODUCTION_CD_ENABLED=true` are configured. Merge a validated pull request into `production` to start the first release. Watch the `Deploy production` job in Actions; approve its `production` environment prompt. The job reports success only after the remote checks pass. On any failure after switching images, the VPS script restores the previous app image references and restarts the previous app. It leaves additive database migrations in place, so a migration that cannot be safely rolled forward needs a separate recovery plan.

To roll back application code after a successful release, prepare and review a new commit on `production` that restores the desired earlier application source, then merge it normally. The workflow rebuilds immutable images from that rollback commit; do not manually edit production Compose or delete old images/volumes. Database schema changes are not reversed by application rollback.
