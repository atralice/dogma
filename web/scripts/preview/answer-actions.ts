import type { AnswerResult } from '@/app/r/[owner]/[repo]/BranchAnswer';

/** The local preview has no GitHub App: an answer cannot be posted on the pull request from here. */
export async function answerOnBranch(): Promise<AnswerResult> {
  return { ok: false, error: 'The local preview cannot post answers. Open the web app to answer.' };
}
