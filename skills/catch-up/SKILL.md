---
name: catch-up
description: Bring the user back into an old task or thread with little effort. Check against the live forge and the default branch whether the work is still needed; drop it and clean up when it is not, or rebase it and give a 15-second summary when it is. Use when the user says "catch up" or "catch me up"; skip a task that is in progress now.
---

# Catch Up

Bring the user back into the flow of an old task, or close the task when the
work is not needed any more.

A "catch up" request lets you do these steps without a new request: close the
pull or merge requests and the issues that this task opened, add the handoff
comment for a teammate, rebase with `--force-with-lease`, stop the resources
that this task started, and settle the thread on a drop. Do not merge or close
a request of a teammate. Keep each comment short.

## 1. Check if the work is still needed

Fetch the latest `origin`. Check against the live forge and the current
default branch:

- Did a merge or a close of our request already occur?
- Does the problem still exist on the default branch? It can be fixed,
  removed, or made obsolete by a newer architecture.
- Is a teammate further along, with a merged fix or a more complete open
  request?
- Is the work still important enough for the attention of the user?

Choose **DROP** only when the evidence is clear. Choose **CONTINUE** when the
work is still needed or when the drop is not certain.

## 2A. DROP: close, notify, clean up, settle

1. **Close:** Close the open requests of this task and the obsolete issues
   that we opened, each with a one-line reason. When you close in favor of an
   *open* request of a teammate, keep the shared issue open, so that their
   request closes it.
2. **Notify:** When you close in favor of an open request of a teammate, add a
   comment to their request. Say that ours (give the link) is closed in favor
   of theirs, and ask them to tell the user directly if theirs does not merge.
3. **Clean up:** Stop the processes and resources that this task started,
   such as dev servers, watchers, tunnels, preview processes, and temporary
   databases or branches. Stop each one only by its recorded handle: a task
   ID, a PID after you check its command line, or a database or branch name.
   Do not stop by port, process name, or pattern. Do not touch shared data,
   items with no handle, or uncommitted files of the user; list them in the
   receipt. Stop each watch on the requests of this task.
4. **Settle:** When each close and each comment succeeded, give a short
   receipt. When the host can settle or archive the thread, do it as the
   last tool call. When a step failed, report the blocker and do not settle
   the thread.

## 2B. CONTINUE: modernize and explain simply

1. **Modernize:**
   - Read the changes on the base branch since the fork point for conceptual
     conflicts: changed APIs, changed invariants, or deleted or moved paths.
     A clean rebase does not prove that the implementation still fits.
   - When the goal is still correct but the implementation does not fit any
     more, stop before the push. Give the smallest credible rewrite in the
     summary.
   - Otherwise, rebase onto the base that you fetched. When the active
     worktree has uncommitted edits of the user, use a temporary worktree.
     Check the intent with `git range-diff`, run the focused checks of the
     changed area, and push with `--force-with-lease` against the head SHA
     from before the rebase.
   - When there is no request yet, rebase a clean local branch onto the
     latest base, and do not touch uncommitted edits.
2. **Explain simply:** Do not settle the thread. Write a summary in plain
   language that the user can read in 15 seconds, with no commit logs and no
   step-by-step diff:
   - **What this is:** one sentence about the problem and why it is still
     important.
   - **Where it is:** the link to the request or the issue, what is built,
     the state of the rebase or the rewrite, and the live state of the CI
     checks and the reviews.
   - **What is left:** one to three bullets with the real blockers or the
     remaining work.
   - **Next step:** one concrete action or one decision, with the
     recommendation first.
