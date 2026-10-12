Pull request #{{pr}} in {{repo}} (branch {{branch}}) has answers that people gave in AppMap. AppMap posted each one on the pull request as a review comment. Write them into the decision files on the branch, then make the code match.

1. Check out the branch {{branch}} and pull it.
2. For each answer, edit the decision file. Write the values exactly as given. Do not change an answer, and do not add a reason that the person did not give.
{{answers}}
3. Where an answer is not the suggested option, change the code to match the answer.
4. Run `map validate` and `map gate`, and fix every error. The gate passes when each proposal has an answer.
5. Commit and push. In the pull request description, list the answers that you recorded. Do not merge.
