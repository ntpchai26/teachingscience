# Helping Commands: Publish Updates to GitHub

This project is a fork. Push your work to your fork first, then open a pull request (PR) to propose it for the original repository.

- Your fork: `ntpchai26/teachingscience`
- Original repository: `vikashaibwr/teachingscience`
- Working branch: `feat/password-visibility-toggle`
- Target branch on the original repository: `main`

## 1. Check your branch and pending changes

```bash
git status --short --branch
```

Shows the current branch and any modified, added, or untracked files. Make sure you are on `feat/password-visibility-toggle` and review the listed files before staging them.

```bash
git remote -v
```

Shows the configured GitHub remotes. In this project, `origin` should point to your fork and `upstream` to the original repository.

## 2. Check the changes before publishing

```bash
git diff --check
npm run build
npm test
```

- `git diff --check` finds whitespace errors in the changes.
- `npm run build` checks that the app can be built for production.
- `npm test` runs the automated test suite.

Run the build and tests when publishing code changes. For documentation-only changes, `git diff --check` is usually enough.

## 3. Stage the files you intend to publish

For example, to stage the learner improvements, Marathi textbook PDF, and this command guide:

```bash
git add README.md HELPING_COMMANDS.md src/App.jsx src/Science2ChapterPage.jsx src/styles.css resource/marathi_this_is_same_for_english_hindi_medium_student.pdf
```

`git add` selects files for the next commit. Use the paths for the changes you want to include; do not stage unrelated files by accident.

```bash
git diff --cached --stat
git status --short
```

These commands let you review the staged summary and file list before committing.

## 4. Commit the staged changes

```bash
git commit -m "Document GitHub publishing commands"
```

Creates a local commit from the staged files. A commit is a saved checkpoint; it is not on GitHub until you push it.

## 5. Push your branch to your fork

```bash
git push origin feat/password-visibility-toggle
```

Uploads the branch and its new commits to `ntpchai26/teachingscience`. It does not update `vikashaibwr/teachingscience`.

## 6. Open a pull request to the original repository

```bash
gh pr create --repo vikashaibwr/teachingscience \
  --base main \
  --head ntpchai26:feat/password-visibility-toggle \
  --title "Document GitHub publishing commands"
```

Opens a PR proposing the commits on your fork's branch for the original repository's `main` branch. GitHub CLI (`gh`) must be installed and signed in with `gh auth login`. Review the PR title and description before submitting.

You can also open the [GitHub compare page](https://github.com/vikashaibwr/teachingscience/compare/main...ntpchai26:feat/password-visibility-toggle?expand=1) and create the PR in the browser.

The original repository's maintainers review and merge the PR. You generally cannot publish directly to their `main` branch unless they have granted you write access.
