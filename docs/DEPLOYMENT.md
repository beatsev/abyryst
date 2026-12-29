# Deployment

A push to `master` builds the game and publishes `dist/` to GitHub Pages:
<https://beatsev.github.io/abyryst/> (`.github/workflows/deploy.yml`). A failing build
publishes nothing. The workflow does not run lint, format check or tests yet, so run them
before merging.

Recommended repository settings (need admin rights):

1. **Rules for `master`:** block force pushes.
   Optionally require pull requests.
2. **Environments → `github-pages`:** allow deployments from `master` only.

Players with the installed app get a new version on the next start (service worker with
auto-update).
