# Prereleases from `solid-next`

2026-12-02, branch `solid-next` at `a5fe8ec0`. The question: can `solid-next`, a long-lived branch that `main` is merged into again and again, publish npm prereleases on `next` (`2.3.0-next.0` and on), while `main` keeps publishing stable versions on `latest`? And what has to change for it?

I read the sources below, read npm's dist-tags and one published attestation (`npm view`, the registry's attestations endpoint), and read `main`'s state through `gh api`. I wrote nothing outside this file. To check how versions come out, I ran the installed `assembleReleasePlan` in memory over the workspace's real `package.json` files, with their versions set as each case says (section 2.3). Nothing was written to disk.

**Sources, and the short names used below**

- **Installed Changesets** (`node_modules/.bun/…`, `@changesets/cli` 2.31.0, which the repo pins as `^2.31.0`, `package.json:41`):
  - `pre`: `@changesets/pre` 2.0.2, `dist/changesets-pre.cjs.js`
  - `arp`: `@changesets/assemble-release-plan` 6.0.10, `dist/changesets-assemble-release-plan.cjs.js`
  - `apply`: `@changesets/apply-release-plan` 7.1.1, `dist/changesets-apply-release-plan.cjs.js`
  - `cli`: `@changesets/cli` 2.31.0, `dist/changesets-cli.cjs.js`
  - `git`: `@changesets/git` 3.0.4, `dist/changesets-git.cjs.js`
  - `types`: `@changesets/types` 6.1.0, `dist/declarations/src/index.d.ts`
  - semver 7.8.1, the one `arp` loads.
- **Changesets docs:**
  - `cs2/…`: `docs/…` at the `@changesets/cli@2.31.0` tag, [commit 9cce6db1](https://github.com/changesets/changesets/tree/9cce6db18ddecbf7f9cded45254b9905b19a7516/docs). This is the installed version.
  - `cs3/…`: `docs/guide/…` on `main` at [431986b8](https://github.com/changesets/changesets/tree/431986b8a608e649a1bd051244dc08624352aadf/docs/guide). It's written for Changesets 3; npm's `latest` for `@changesets/cli` is 3.1.0. I cite it only where it speaks to a separate prerelease branch or to v3's changes.
- **changesets/action:**
  - `action/…`: the `v1` branch, which `changesets/action@v1` resolves to (the repo has no `v1` tag), at [a45c4d59](https://github.com/changesets/action/tree/a45c4d594aa4e2c509dc14a9f2b3b67ba3780d0d), which is v1.9.0.
  - v2: its [v2.0.0 release notes](https://github.com/changesets/action/releases/tag/v2.0.0) and [`src/readChangesetState.ts` at v2.1.2](https://github.com/changesets/action/blob/ae32849d5ba541f9ae29e40e22a623bc13562f51/src/readChangesetState.ts).
- **npm docs:** the page sources in [npm/documentation at eb6f2eb5](https://github.com/npm/documentation/tree/eb6f2eb54b2cac37b89857e6edc3ebc998012731/content). Line numbers are the source's.
  - `tp`: [Trusted publishing](https://docs.npmjs.com/trusted-publishers)
  - `prov`: [Generating provenance statements](https://docs.npmjs.com/generating-provenance-statements)
  - `vprov`: [Viewing package provenance](https://docs.npmjs.com/viewing-package-provenance)
  - `publish-doc`: [npm publish (v11)](https://docs.npmjs.com/cli/v11/commands/npm-publish)
  - `dist-tag-doc`: [npm dist-tag (v11)](https://docs.npmjs.com/cli/v11/commands/npm-dist-tag)
- **npm CLI source:**
  - `publish.js`: [`lib/commands/publish.js` at v11.21.3](https://github.com/npm/cli/blob/v11.21.3/lib/commands/publish.js), the newest 11.x, which `npm install -g npm@^11.5.1` (`release.yml:79`) installs today.
  - `provenance.js`: [`workspaces/libnpmpublish/lib/provenance.js` at v11.21.3](https://github.com/npm/cli/blob/v11.21.3/workspaces/libnpmpublish/lib/provenance.js).
- **GitHub docs:** [OIDC reference](https://docs.github.com/en/actions/reference/security/oidc), [Deployments and environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments), [Control workflow concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency), [Events that trigger workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows).

## Short answer

**Yes, with five changes on the branch.**

- **Pre mode doesn't care which branch it runs on.**
  - `changeset pre enter` checks no branch (`pre:120-143`).
  - changesets/action versions into `changeset-release/<pushed branch>` and opens its PR against the pushed branch (`action/src/run.ts:283-286`, `:378-385`). The PR's title ends in ` (next)` (`:336`).
  - The repo's scripts already read `.changeset/pre.json`: `scripts/changesets-waiting.sh:19-22` and `scripts/publish-packages.ts:51-74`.
- **npm's trusted publishing names no branch.** A GitHub trusted publisher is matched on the repository, the workflow's filename, and an optional environment (`tp:44-52`). So `release.yml`, triggered on a push to `solid-next` too, can publish with no change on npmjs.com. Its provenance records `refs/heads/solid-next` (`provenance.js:22-25`, `:34-53`).
- **The first prerelease would come out wrong as things stand.** In pre mode, a `minor` (or `major`) for `@wardic/solid` takes the whole fixed group to `2.0.0-next.0`. The cause is `@wardic/three`'s `workspace:^` peer on `@wardic/solid` (section 2.3). On `main`, the same changeset gives the group a patch.
- **Merging `main` in is routine but conflicts after each of `main`'s releases.** Package versions, CHANGELOGs, `bun.lock` and the `VERSION` constants conflict. Resolve each version to the semver-greater one, or versions collide (section 2.6).
- **Five repo changes are needed:**
  1. The fix for the fixed-group jump (section 4, step 0).
  2. A guard in `publish-packages.ts` against publishing a stable version from the branch.
  3. A trigger on `solid-next` in the branch's copy of `release.yml`.
  4. A concurrency group of the branch's own.
  5. CI's changeset check skipping `changeset-release/solid-next`.

## 1. The repo's setup as it is

**Changesets config** (`.changeset/config.json`):

- `core`, `dom`, `test`, `foldkit`, `object` and `three` are one `fixed` group (`:5`). `@wardic/solid` is versioned on its own.
- The other settings: `baseBranch: "main"` (`:8`), `updateInternalDependencies: "patch"` (`:9`), private packages neither versioned nor tagged (`:11-14`), and `onlyUpdatePeerDependentsWhenOutOfRange: true` (`:15-17`).

**The release workflow** (`.github/workflows/release.yml`):

- **Trigger and concurrency.** It runs on a push to `main` only (`:20-22`), in one concurrency group, `release`, with `cancel-in-progress: false` (`:25-27`).
- **`plan`.** `scripts/changesets-waiting.sh` decides whether the push publishes: only when no changeset waits. In pre mode it skips the changesets `pre.json` lists (`changesets-waiting.sh:19-22`, `:35`).
- **`pack-check`.** It runs only before a publish.
- **`release`.** It runs `changesets/action@v1` (`:99`) with:
  - `version: bun run version-packages`, which is `changeset version && bun scripts/sync-versions.ts` (`package.json:32`);
  - `publish: bun run release`, which builds, then runs `scripts/publish-packages.ts` (`package.json:33`);
  - `id-token: write` (`:67`) and npm `^11.5.1` (`:79`).

**`scripts/publish-packages.ts`:**

- It publishes every package whose version npm lacks (`:88-94`), always with an explicit `--tag` and with `--provenance` (`:112`).
- The tag is `next` when `pre.json`'s mode is `"pre"` and npm has a stable version of the package. Otherwise it's `latest` (`:51-74`). It ignores `pre.json`'s `tag` and writes `next` itself.
- It prints `New tag: <name>@<version>`, which the action reads to push the tag and make a GitHub release (`:117-119`; `action/src/run.ts:101-127`).

**CI's changeset check** (`.github/workflows/ci.yml:16-33`):

- It runs `changeset status --since=origin/<base>` on every PR, whatever the base.
- It skips only `changeset-release/main` (`:17`).

**Internal dependencies:**

- `@wardic/solid` depends on `core` and `dom` as `workspace:*` (`packages/solid/package.json:91-92`). Bun packs that as the exact version (`publish-packages.ts:9-11`).
- `@wardic/three` has `@wardic/solid` as a `workspace:^` peer (`packages/three/package.json:79`) and as a `workspace:*` devDependency (`:97`).

**State today:**

- **npm.** `latest` is 1.4.0 for the six fixed packages and 2.2.0 for `solid`. `next` is `1.0.0-rc.2` on `core`, `dom`, `solid` and `test`. `foldkit`, `object` and `three` have no `next` (`npm view @wardic/<name> dist-tags`).
- **`main`.** It is at `0a4add77`, the merge of its Version Packages PR (`1ea6193a`). That PR used up the 20 changesets, set 1.4.0 and 2.2.0, wrote the CHANGELOGs and touched `bun.lock` and the `VERSION` constants (`gh api …/commits/1ea6193a`).
- **`solid-next`.** It is 317 commits ahead of `20979061`, two commits behind `main`. It still has those 20 changesets and none of its own (`git diff 20979061 solid-next -- .changeset` is empty). Its versions are `main`'s from before the version PR: 1.3.2 and 2.1.2.
- **Shipped files changed on the branch** (relative to `20979061`): `core/src` (9 files), `dom/src` (11), `solid` (53, including a new `./hooks` export in `package.json`), `three/src/solid.ts` and one line of `foldkit`.
- **No overlap.** No file has changed on both sides since `20979061`: the compare API's 39 files and the branch's 332 have none in common. So merging `main` now should be clean.

## 2. Changesets' pre mode

### 2.1 Entering it on `solid-next`

`changeset pre enter next` (`cli:608`, `pre:120-143`):

- **Refuses** only when `pre.json` already says `"mode": "pre"` (`pre:127-129`). It reads no git state and no `baseBranch`. It works the same on any branch.
- **Writes** `.changeset/pre.json` with `mode: "pre"`, `tag: "next"`, `initialVersions` and `changesets`:
  - `initialVersions` holds every workspace package's current version, private ones included (`pre:138-140`). The repo's last pre mode listed the example apps too (`git show 19c093ad:.changeset/pre.json`, the commit that first added it).
  - `changesets` is carried over from an exited `pre.json` if one is still on disk, else `[]` (`pre:135`). There is none on the branch: an exit's version step deletes the file (`apply:341-344`).
- **The tag** goes into the version, `-next.N` (`arp:167`), and becomes the npm dist-tag (`cs2/prereleases.md:9`). Here the repo's script sets the dist-tag itself.

### 2.2 What `pre.json` tracks

The type is `{ mode: "pre" | "exit"; tag; initialVersions: Record<name, version>; changesets: string[] }` (`types:132-139`).

- **`mode`.**
  - `"pre"` makes `changeset version` skip the changesets listed (`arp:603-606`), add `-<tag>.N`, and keep the changeset files (`apply:389-413`).
  - `"exit"` makes the next version step stable. It counts every changeset on disk and deletes `pre.json` (`apply:341-344`).
- **`changesets`.** After each version step, this is the ids of *every* changeset on disk at that step, not only the new ones (`arp:621-624`). One whose file has gone (deleted by a merge from `main`) drops out at the next version step.
- **`initialVersions`.** It is copied, and a package missing from it gets its current version (`arp:625-629`). Nothing in the installed packages reads it to compute a version: only `pre`, `arp` and `types` mention it. It's a record of where pre mode started.

### 2.3 How versions are computed

**One package**, in `arp`:

- **The base** is its `package.json` version (`arp:367-375`), not `initialVersions`.
- **The bump** is `semver.inc(oldVersion, type)` with `-<tag>.<n>` appended (`arp:158-170`).
- **The counter `n`** is one more than the current prerelease number, or 0 from a stable version (`arp:432-440`, `:632-641`).
- **semver's `inc` on a prerelease** goes to its stable form when the bump fits: `inc("2.3.0-next.0", "minor")` is `2.3.0`, and `inc("1.4.1-next.0", "minor")` is `1.5.0`. So a later, bigger changeset lifts the version (`1.4.1-next.0` + minor → `1.5.0-next.1`), and a smaller one only moves the counter. I checked these with semver 7.8.1. `cs2/prereleases.md:73-98` shows the same.

**The fixed group:**

- All members take the group's highest release type and highest current version (`arp:391-430`), and one counter, the highest among them (`arp:642-647`).
- A member with no changeset gets the group's prerelease anyway.

**A package with no changeset outside the group** is released only as a dependent (`arp:184-285`):

- **Exact or caret ranges.** A dependent whose range the new prerelease leaves gets a patch (`arp:228-236`). A prerelease satisfies almost no range (`cs2/prereleases.md:43`). So every `core` or `dom` prerelease gives `solid` a patch prerelease (exact `workspace:*`, `arp:302-304`).
- **Peer ranges.** A dependent whose *peer* range is left by a minor or major gets a **major** (`arp:330-346`; `cs2/decisions.md:51-56`). The repo's `onlyUpdatePeerDependentsWhenOutOfRange` limits this to leaving the range (`cs2/experimental-options.md:13-17`). It doesn't stop it.

**What that does here.**

- `three`'s `workspace:^` peer on `solid` is read as `^<solid's version>` (`arp:306-308`).
- On `main`, `2.3.0` satisfies `^2.2.0`, so `three` gets nothing beyond the group.
- In pre mode, `2.3.0-next.0` doesn't, so `three` gets a major, and the fixed group takes it.

These rows come from the in-memory run of `arp`, starting from the versions after merging `main` (1.4.0 and 2.2.0):

| First version step | `@wardic/solid` | fixed group |
| --- | --- | --- |
| `main` (no pre mode): solid minor, core and dom patch | 2.3.0 | 1.4.1 |
| pre mode: solid minor, core and dom patch | 2.3.0-next.0 | **2.0.0-next.0** (major) |
| pre mode: solid minor alone | 2.3.0-next.0 | **2.0.0-next.0** |
| pre mode: solid patch, core patch | 2.2.1-next.0 | 1.4.1-next.0 |
| pre mode, `three`'s peer as `workspace:^2.2.0 \|\| ^2.3.0-0`: solid minor, core patch | 2.3.0-next.0 | 1.4.1-next.0 |

**When the jump comes back.** Once `solid` is at `2.3.0-next.N`, `three`'s range is `^2.3.0-next.N`. Further minors stay at `2.3.0-next.*`, which satisfies it, so the jump doesn't recur until `solid` moves to a new `x.y.z` from a stable base or a lower tuple. One way that happens: a merge takes `main`'s stable `2.3.0`, and then the branch has a minor.

**Changesets 3 changes the rule.** It gives peer dependents a `patch` (`cs3/migration.md:227-231`).

### 2.4 What a version step in pre mode does to the files

- It writes the new versions, the internal ranges and CHANGELOG entries headed by the prerelease version (`apply:349-388`).
- It writes `pre.json` (`apply:345`).
- **It leaves the changeset files on disk** (`apply:389-413`), so the stable release can list them again.
- `cs2/prereleases.md:47-53` draws `.changeset/` empty after a pre-mode `version`. The installed code doesn't do that.
- Changesets 3 moves used changesets into `.changeset/pre/` instead (`cs3/prereleases.md:114`, `cs3/migration.md:211-213`). That doesn't apply at 2.31.0.
- `changeset version` warns that it is in pre mode (`cli:1349-1361`). With no changeset files at all, it stops early (`cli:1362-1365`).

### 2.5 Exiting

- **`pre exit`** only sets `"mode": "exit"` (`pre:107-119`).
- **The next `version`** then:
  - counts every changeset on disk (`arp:603-607`);
  - gives a package at a prerelease with no bump a patch, which `semver.inc` turns into its stable form (`arp:545-567`);
  - deletes the changesets and `pre.json` (`apply:341-344`, `:389-413`).
- **The result.** `2.3.0-next.4` with the branch's minor on disk becomes `2.3.0`. `1.4.1-next.2` becomes `1.4.1` (simulated).

### 2.6 Merging `main` (never in pre mode) into `solid-next`, again and again

`main` never has a `pre.json`, so a merge from `main` never touches it. What does conflict:

- **`main`'s consumed changesets.** `main`'s version PR deletes them. In pre mode the branch never edits a changeset file, so the deletion merges cleanly. The id stays in `pre.json` until the branch's next version step drops it (`arp:621-624`).
- **`main`'s version bumps.** `package.json` versions, CHANGELOG heads, the `VERSION` constants and `bun.lock` entries (`scripts/sync-versions.ts`) all conflict once both sides have versioned. Each side puts its entry at the top of the same CHANGELOG, so both have to be kept by hand.
  - **The version to keep is the semver-greater one.** `1.4.1` sorts above `1.4.1-next.1`. Simulated:
    - Keeping the branch's `1.4.1-next.1` after `main` published `1.4.1` gives `1.4.1-next.2` next, *below* `latest`. Exit then computes `1.4.1`, which npm already has, so `publish-packages.ts:91-94` skips it, and the branch's `core` never ships.
    - Taking `main`'s `1.4.1` gives `1.4.2-next.0` next.
  - **After resolving**, `bun scripts/sync-versions.ts` rewrites `bun.lock`'s workspace versions and the `VERSION` constants from `package.json` (`scripts/sync-versions.ts:1-13`).
- **Changesets `main` hasn't used yet.** They arrive on the branch as ordinary unused changesets:
  - The branch's next version step counts them into the prerelease and lists them in `pre.json`, and their entries appear in the branch's CHANGELOG.
  - `main`'s version PR later deletes them, and the next merge deletes them on the branch.
- **No new prerelease from a merge alone.** The changesets of `main`'s releases are gone before they arrive. So a merge from `main` never produces a prerelease. To put `main`'s fixes on `next`, the branch needs a changeset of its own after the merge.
- **Pre mode on `main`.** If `main` ever enters pre mode itself (CONTRIBUTING.md:78 describes it for an `rc`), both sides would have a `pre.json` and the merge would conflict in it.

### 2.7 The action on the branch

**No input needs changing.**

- **The target.** The `branch` input defaults to the pushed ref (`action/action.yml:43-45`, `action/src/run.ts:283`). The version branch is `changeset-release/solid-next` (`:286`), and the PR's base is `solid-next` (`:378-385`).
- **`baseBranch`.** The action never reads it. Its only mention is in the README's prose (`action/README.md:3`).
- **In pre mode:**
  - the title and commit get ` (next)` (`run.ts:336-339`);
  - the body carries a pre-mode notice (`run.ts:212-219`);
  - the changesets `pre.json` lists don't count as waiting (`action/src/readChangesetState.ts:16-23`), which matches the repo's `plan` job;
  - GitHub releases are marked prerelease when the version has a `-` (`run.ts:56`).
- **The version branch is rebuilt on every push.** On each push to `solid-next`, the action resets `changeset-release/solid-next` to the pushed commit and force-pushes it (`action/src/git.ts:12`, `:94-100`). A hand edit to the version PR survives only if nothing is pushed to `solid-next` before it merges.

**`baseBranch` itself** is read by `changeset add` (to preselect changed packages, best effort, `cli:263-276`, `:514-526`) and by `changeset status` without `--since` (`cli:1228-1247`; `cs2/config-file-options.md:55-61`). CI passes `--since`, so on the branch it only affects `bun run changeset`'s preselection. `cs3/prereleases.md:43-49` says to set it to the prerelease branch, and to set it back before merging back (`:122-130`).

**CI's check on the branch:**

- **The version PR.** `changeset status --since=origin/solid-next` counts only changeset files *added* since the merge base (`git:206-222`, `--diff-filter=d`) and not already used (`arp:603-606`). The version PR adds none and changes `package.json` files, so the check fails (`cli:1248-1252`). That's why `ci.yml:17` skips `changeset-release/main`.
- **A PR that merges `main` in** fails the same way when `main`'s changes have already been versioned. It changes packages and brings no changesets.

### 2.8 Prereleases and `main`'s next stable

- **npm accepts both.** `main` can publish `1.5.0` while the branch has published `1.5.0-next.3`. npm refuses only a version it already has (`publish-doc:72`).
- **But semver orders the prerelease below.** `1.5.0-next.3 < 1.5.0`, so `next` then points below `latest`.
- **Ranges.** `^1.5.0-next.3` is satisfied by `1.5.0`, and `^1.4.0` is not satisfied by `1.5.0-next.0` (checked with semver 7.8.1). An app that pins `@wardic/core@^1.4.0` and installs `@wardic/solid@next` gets two copies of `core`.
- **The branch's next step** depends on the merge's resolution (section 2.6). Take `1.5.0` and the next prerelease is `1.5.1-next.0` or `1.6.0-next.0`. Keep `1.5.0-next.3` and it is `1.5.0-next.4`, which ends at an exit to `1.5.0` that npm already has.

### 2.9 Changesets' own caveats

- **Pre mode is hard to get right.** "Prereleases are very complicated! … Mistakes can lead to repository and publish states that are very hard to fix" (`cs2/prereleases.md:3`). And "Many of the safety rails that changesets helps you with will be taken off" (`cs2/command-line-options.md:151`).
- **Use a branch.** "We thoroughly recommend only running prereleases from a branch other than the default branch" (`cs2/prereleases.md:5`). `cs3/prereleases.md:15` describes this repo's plan: a prerelease branch, `main` merged in periodically, then exit there and merge back.
- **Release first.** Make a stable release before entering, "otherwise, they will be included in the first prerelease" (`cs3/prereleases.md:19-20`). Here, `main` already released the 20 changesets the branch still has (section 1).
- **New packages go to `latest`.** A package's first publish in pre mode lands on `latest` (`cs2/prereleases.md:104`, `cs3/prereleases.md:91-95`). `publish-packages.ts:70-74` does the same for a package with no stable version.

## 3. npm trusted publishing and provenance from a second branch

### 3.1 What a trusted publisher matches

- **The fields.** A GitHub Actions trusted publisher has an organization or user, a repository, a workflow filename (only the name, under `.github/workflows/`), an optional environment, and the actions it allows (`tp:44-52`; the single-publisher form, `tp:394-400`). None of them names a branch or a ref. The fields must match exactly and are case-sensitive (`tp:360`).
- **The registry's API** shows a GitHub configuration's claims as `repository`, `workflow_ref: { file }` and `environment` ([api-docs, Trust](https://api-docs.npmjs.com/#tag/registry.npmjs.org/operation/exchangeOidcToken), read through a fetch, not quoted). For the token exchange itself it documents only the `aud` claim.
- **GitHub's token carries the branch,** in `ref`, in `workflow_ref` (`…/my-workflow.yml@refs/heads/my_branch`), and in `sub` when the job has no environment ([OIDC reference](https://docs.github.com/en/actions/reference/security/oidc)). npm's docs give no field that reads it. Whether the registry checks anything beyond the documented fields, I can't settle from a primary source.
- **The environment** is the documented way to limit branches. A GitHub environment can be limited to "Selected branches and tags", and "only branches and tags that match your specified name patterns can deploy to the environment" ([Deployments and environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)). A trusted publisher naming that environment accepts only jobs that run in it (`tp:51`; with an environment, GitHub's `sub` is `repo:…:environment:<name>`, OIDC reference).
- **How many.** A package can have up to 10 trusted publishers (`tp:86`, `:220`). The single-publisher form allows one (`tp:435`). I can't see which form, environment or allowed actions Wardic's packages have: that needs the owner's npm login.

### 3.2 Can the same `release.yml`, triggered on `solid-next`, publish?

**Yes, as far as the docs show.**

- **The filename matches.** The workflow is the same file, `release.yml`, in the same repository.
- **No environment is in play.** The `release` job names none (`release.yml:58-67`), and `main` publishes through it today. `@wardic/core@1.4.0`'s attestation records `workflow.path: .github/workflows/release.yml` and `ref: refs/heads/main` (registry attestations endpoint). So no environment is required.
- **The trigger can live on the branch alone.** A push runs the workflows in the pushed commit, "workflows that are not merged into the default branch" included ([Events that trigger workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows), push). So `solid-next`'s own copy of `release.yml` decides whether a push to `solid-next` runs it, and `main`'s copy needn't change.
- **The same holds for any writer.** Anyone who can push a branch whose copy of `release.yml` triggers on it can publish. That is true today, and adding `solid-next` doesn't change it.

### 3.3 A separate workflow file?

**Not required.** A second file would be a second trusted publisher on each of the seven packages (`tp:86`, if the multi-publisher form is available). It still couldn't limit the branch, since no field names one.

**What argues for separating the branch's runs is the concurrency group.**

- One group, `release`, is shared across the repo, with the default queue. "At most one job or workflow run can be `pending` in the concurrency group", and "any existing `pending` job or workflow in the same concurrency group will be canceled" ([Control workflow concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)).
- So a `solid-next` run queued behind a running one cancels a pending `main` run, which could be the publish after a version PR merged.
- **Two fixes:**
  - a group of the branch's own, in the branch's copy;
  - `queue: max` ("Up to 100 jobs or workflow runs can be `pending`", same page), which would have to go on both copies.

### 3.4 The dist-tag

- **`--tag` sets it.** A publish sets `latest` unless `--tag` is given (`dist-tag-doc:56`; `publish-doc:102-104`). `next` has no meaning to npm beyond convention (`dist-tag-doc:66-70`).
- **npm 11 refuses an untagged prerelease.** "You must specify a tag using --tag when publishing a prerelease version" (`publish.js:126-132`). This came in npm 11.0.0 ([CHANGELOG:77](https://github.com/npm/cli/blob/v11.0.0/CHANGELOG.md#L77), #7910).
- **npm 11 also refuses an implicit `latest` below a higher stable** (`publish.js:176-188`).
- **An explicit `--tag latest` passes both checks.** Both checks apply only to the default tag (`publish.js:126`). The repo's script always passes a tag (`publish-packages.ts:112`), so the guard against a prerelease on `latest` is its own `tagOf`, not npm's.
- **The first prerelease moves `next`** for each package it publishes: off the stale `1.0.0-rc.2` on four packages, and new on the other three.
- **Moving dist-tags from CI** needs npm 11.21.0 or later and the trusted publisher's "Allow npm dist-tag" (`tp:723-729`). Publishing with `--tag` needs neither.

### 3.5 What provenance records

- **The SLSA v1 predicate** that npm builds from GitHub's environment (`provenance.js:20-61`) holds:
  - `externalParameters.workflow`: `ref` (here `refs/heads/solid-next`), `repository` and `path` (`.github/workflows/release.yml`), split from `GITHUB_WORKFLOW_REF`;
  - `resolvedDependencies`: `git+https://github.com/wardiclabs/wardic@refs/heads/solid-next` with the commit SHA;
  - `internalParameters.github.event_name`;
  - the run's URL as `invocationId`.
- **npmjs.com shows** the source commit, the build file and the run (`vprov:24-26`). So a prerelease's page says it was built from `solid-next`.
- **Conditions.** Provenance needs a public repository, a public package, a cloud-hosted runner, and `repository` in `package.json` matching the repository (`tp:276-284`, `:368`; `prov:39`). The packages have it (`"url": "git+https://github.com/wardiclabs/wardic.git"`).
- **The flag is redundant.** With trusted publishing, provenance is generated without `--provenance` (`tp:266`). The flag the script passes does no harm.

### 3.6 npm CLI versions

- Trusted publishing needs npm 11.5.1 or later and Node 22.14.0 or later (`tp:9`).
- Provenance needs npm 9.5.0 or later (`prov:37`).
- Dist-tags over OIDC need 11.21.0 or later (`tp:725`).
- The workflow installs `npm@^11.5.1` on Node 24 (`release.yml:73-79`), which resolves to 11.21.3 today.

## 4. Recommended setup for `solid-next`

**0. Before anything, decide the bump and the fixed-group jump.**

- **The bump.** The branch removes exports from `@wardic/solid`'s main entry: `LazyWardic`, `createWardic`, `AnimatePresence`, `PresenceContext` and the presence hooks (`git diff 20979061 solid-next -- packages/solid/src/index.tsx`). Semver reads that as a major (`3.0.0-next.0`). A minor gives the `2.3.0-next.0` the owner named. This is the owner's call.
- **The jump.** Either way, the fixed group jumps to `2.0.0-next.0` (section 2.3). The ways out, none verified end to end:
  - **(a) Widen `three`'s peer on the branch** to a range a prerelease satisfies, for example `workspace:^2.2.0 || ^2.3.0-0`. The plan then comes out right (last row of the table). Untested:
    - how Bun packs that range;
    - whether `changeset version` rewrites it;
    - `publish-packages.ts:109`, which requires the peer to be exactly `^<solid's version>`, and would have to change.
  - **(b) Move both branches to Changesets 3 and changesets/action v2** before entering pre mode. v3 gives peer dependents a patch (`cs3/migration.md:227-231`). But:
    - it moves used changesets to `.changeset/pre/` and stops listing them in `pre.json` (`:211-213`), which `scripts/changesets-waiting.sh:20-21` reads;
    - action v2 renames its inputs and drops its `.npmrc` handling (v2.0.0 release notes).
    It's a separate upgrade with its own risks.
  - **(c) Correct the first "Version Packages (next)" PR by hand.** Set the group to `1.4.1-next.0` (or `1.5.0-next.0`) in `package.json`, the CHANGELOG heads and the internal ranges, then run `bun scripts/sync-versions.ts`, as the last commit before merging (section 2.7). It recurs when a merge takes `main`'s stable `solid` and the branch then has a minor (section 2.3).

**1. Merge `main` (`0a4add77`) into `solid-next` first, before entering pre mode.**

- The merge deletes the 20 changesets `main` used and brings 1.4.0 and 2.2.0. It should be clean (section 1).
- Entering first would count those 20 into the first prerelease, from bases of 1.3.2 and 2.1.2. That gives `1.4.0-next.0`, below `latest`'s 1.4.0.

**2. On `solid-next`, in one change:**

1. `bun run changeset pre enter next`, and commit `.changeset/pre.json`. Keep the tag `next`, so the versions say what `publish-packages.ts` hardcodes as the dist-tag.
2. Changesets for the branch's own work, which has none (section 1):
   - `@wardic/solid` at the bump decided in step 0;
   - `@wardic/core` and `@wardic/dom` at theirs, which bumps the whole fixed group;
   - optionally `three` and `foldkit`, for their entries.
   Without a `core`/`dom` prerelease, `solid@next` would name `core` 1.4.0 and `dom` 1.4.0, which lack the branch's changes to them.
3. `.changeset/config.json`: `"baseBranch": "solid-next"` (`cs3/prereleases.md:45`).
4. The branch's `release.yml`:
   - `branches: [main, solid-next]`, so that an early merge back still releases `main`;
   - `concurrency.group: release-${{ github.ref_name }}`, keeping `cancel-in-progress: false`.
5. The branch's `publish-packages.ts`:
   - in pre mode, refuse any version without a prerelease part;
   - never pass `--tag latest` for a prerelease version.
6. `ci.yml`: skip every version branch, `!startsWith(github.head_ref, 'changeset-release/')`, the form `cs3/automating.md:41` uses.
7. Step 0's fix, if (a) or (b).

**3. The first run.** That push opens "Version Packages (next)" into `solid-next`. Check its versions before merging: the group must not read `2.0.0-next.0`. Merging it publishes each package to `next` with provenance, pushes the tags and makes GitHub prereleases.

**4. Each later prerelease** is a PR into `solid-next` with a changeset, then the version PR, then its merge.

**5. Merging `main` in:**

- **When.** Only once `main`'s last version PR has published: `npm view @wardic/core version` matches `main`'s `package.json`.
- **Versions.** Resolve each `package.json` version to the semver-greater side, and keep both CHANGELOG entries. Then run `bun scripts/sync-versions.ts`.
- **How to land it.** Push the merge to `solid-next` directly, or add `bun run changeset --empty` to its PR (section 2.7).
- **Shipping `main`'s fixes on `next`.** Add a patch changeset for the packages they touched.

**6. `next` hygiene.**

- The stale `1.0.0-rc.2` stays on `next` until the first prerelease. `npm dist-tag rm @wardic/<name> next` with the owner's login clears it sooner.
- After the exit, `next` points at the last prerelease, which is older than `latest` from then on.

**7. Exiting** (`cs3/prereleases.md:122-130`):

1. Merge `main` in one last time, after its last release.
2. In one commit on `solid-next`: take `solid-next` out of the branch's `release.yml` trigger, set `baseBranch` back to `main`, and run `bun run changeset pre exit`. With the trigger still on, the branch's run would open a stable version PR into `solid-next` and publish it to `latest` from there.
3. Merge `solid-next` into `main`. `main`'s `plan` counts every changeset: `changesets-waiting.sh:20` filters only in mode `"pre"`, as `release.yml:46-47` says. Its version PR computes the stable versions (section 2.5) and deletes `pre.json`. Merging that publishes to `latest`.

## 5. Risks

| Risk | What would trigger it | How to avoid it |
| --- | --- | --- |
| The fixed group jumps to `2.0.0-next.0` | A minor or major for `solid` in pre mode while `three`'s caret peer is from an older `x.y.z`: the first prerelease, and after a merge takes `main`'s stable `solid` (section 2.3) | Step 0; read every version PR's versions before merging |
| A stable version published from the branch, on `next` | A merge leaves a stable version npm lacks, say `main`'s version PR merged but not yet published. The branch's next push publishes it from the branch's code (`publish-packages.ts:88-94`, tag `next` by `:70-74`), and `main`'s publish then skips it as already on npm | The guard in step 2.5; merge `main` only after it has published |
| A version collision at the exit | Keeping the branch's `X.Y.Z-next.N` after `main` published `X.Y.Z`; the exit computes `X.Y.Z`, which is skipped (section 2.6) | Resolve to the semver-greater version |
| `next` below `latest` | `main` publishes above the branch's last prerelease (section 2.8) | After each merge from `main`, cut a prerelease with a changeset |
| `main`'s pending publish cancelled | One `release` group with the default queue: a queued `solid-next` run cancels a pending `main` run (section 3.3) | A group of the branch's own, or `queue: max` on both copies |
| CI red on version PRs and merge PRs | `ci.yml:17` skips only `changeset-release/main`; a merge PR brings versioned changes with no changeset (section 2.7) | Step 2.6; push merges directly or add an empty changeset |
| `pre.json` on `main` | Merging `solid-next` into `main` before the exit, or `main` entering its own pre mode | Merge one way only until the exit; no pre mode on `main` meanwhile |
| A stable release from the branch at the exit | `pre exit` committed while the branch's trigger is on | Step 7's single commit |
| `solid@next` with an old `core` | No `core`/`dom` changeset on the branch, so the group isn't prereleased and `solid` names `core` 1.4.0 | Step 2.2 |
| Hand edits lost from the version PR | Any push to `solid-next` resets and force-pushes `changeset-release/solid-next` (`action/src/git.ts:12`, `:94-100`) | Make edits the last commit before merging |
| A new package lands on `latest` | Its first publish happens from the branch (`publish-packages.ts:70-74`; `cs3/prereleases.md:91-95`) | Publish new packages from `main`, or accept it |
| Two copies of `core` in a tester's app | The app pins `^1.4.0` and installs `solid@next` (section 2.8) | Tell testers to install `core`, `dom` and `solid` at `@next` together |
| A Changesets upgrade mid-prerelease | Changesets 3 stores pre state differently, and `changesets-waiting.sh` reads v2's (section 2.4) | Upgrade before entering or after exiting, on both branches at once |
| Publishing from any branch | Already true: no trusted-publisher field names a ref (section 3.1) | Optional: a GitHub environment limited to `main` and `solid-next`, named in each package's trusted publisher and in the job, changed together |

## Open questions

1. **Does npm's registry check any claim beyond the repository, the workflow's filename and the environment?** The docs and the API's sample show none, and the exchange endpoint documents only `aud`.
2. **What are Wardic's trusted-publisher settings on npmjs.com?** The form (single or multiple), any environment, and the allowed actions all need the owner's login to see.
3. **For step 0 (a):** how does Bun pack `workspace:^2.2.0 || ^2.3.0-0`, and does `changeset version` rewrite it? A probe would settle both.
4. **For step 0 (b):** does changesets/action v2 still read the script's `New tag:` lines and handle this repo's `plan` job? I didn't research it beyond its release notes.
5. **Is `solid`'s bump a minor or a major,** given the removed exports? That's the owner's call, and either needs step 0.
