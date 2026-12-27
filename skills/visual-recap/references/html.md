# HTML recap

One HTML file that opens without a server or a network. The reader steps
through a diagram, and each part opens the diff or the code behind it. You
write the content as JSON. The script checks each code reference, takes the
code from git, and fills a ready template. Never write HTML, layout, or pasted
code.

It needs code in git, so use it for Recap and Overview modes, not for a plan.

## Run

Keep `recap.json` in a scratch folder outside the repository. The script needs
Node 22 or later, with no packages to install:

```sh
node <skill dir>/scripts/recap.mjs start recap.json --repo <repo> \
  --title "<the outcome>" <target>
node <skill dir>/scripts/recap.mjs build recap.json <out.html>
```

Pick the target:

- The working tree, committed or not: no option. For a stacked branch, add
  `--base <parent>`. For uncommitted work only, add `--base HEAD`. The script
  lists untracked files. Run `git add -N <file>` before you explain one: until
  then it is not in the diff, and no reference can point at it.
- Commits: `--base <rev> --head <rev>`. For one commit, use
  `--base <sha>^ --head <sha>`. For a GitHub pull request, fetch both branches
  and use `--base origin/<target> --head origin/<source>`.
- A GitLab merge request: `--mr <URL or number>`, in a clone of its project,
  with `glab` signed in. Do not pass its branches as commits: the diff can
  then differ from the one in GitLab.
- An overview, with no change: `--overview`. It explains the code at the last
  commit, or at `--head <rev>`. `start` lists uncommitted files: they are not
  in it, and the lines of a changed file on disk can differ. Read such a file
  with the command that `start` prints.

The diff starts at the merge base with the base, or with the default branch.

`start` writes the pinned `target`, `base`, and `head`, and prints the command
that reads the code. Do not edit these fields.

## Write

1. Read the diff with the command that `start` prints. If it is empty, correct
   the target first. For an overview, read the code of the path instead.
2. Read `blocks.md` in this folder, and fill `blocks` in `recap.json`. It
   says what the first page carries.
3. Run `build`. It lists each problem in one pass, such as a path that does
   not exist or lines outside the file. Correct them and run it again. Also
   correct each warning about a diagram part with no code, where code exists,
   or with no `about`.
4. Read the recap again against the diff or the code. Remove each claim
   that the code does not show. A checked reference proves only that the lines
   exist, not that they support the text.
5. When you have a browser, headless included, open the file, look at each
   page, and click one diagram node.

After new commits, run `start recap.json` again with no target. The blocks
stay. Then read what changed, update the blocks, and build again.

## Hand off

Give the full path of the HTML file next to the inline summary. Tell the user
that the file contains the full text of each changed file and of each file that
it points at, so that they share it only with people who can read the
repository. Do not upload or attach it unless the user asks.

Also tell the user that they can comment in the page: click a line number,
select text, or use the comment button of a step or the Comments tab. "Copy N
comments" copies them as Markdown for a merge request or for you. The comments
stay in that browser, not in the file. After new commits, the page starts with
none, so copy them first.

When the user pastes such comments, treat each one as a review comment on the
code it names. Answer the questions, make the changes, and build the recap
again if the change moved.
