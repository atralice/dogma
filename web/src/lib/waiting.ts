// The pull requests that wait for the developer's review, and how long each item of Needs you waits. Needs you is the
// one list of what waits for a person (D-185-1). From GitHub data only.
// No @appmap/core imports: plain data in, plain data out, so the local preview can build it too.

/** An open pull request as GitHub gives it, with the latest review of each reviewer. */
export interface OpenPullState {
  number: number;
  title: string;
  url: string;
  draft: boolean;
  createdAt: string;
  /** When its head commit was made: when the work last changed. */
  lastCommitAt: string | null;
  reviews: Array<{ login: string; state: string; at: string | null }>;
}

/** A pull request that waits for the developer's review. */
export interface Review {
  /** `#110` */
  ref: string;
  /** The pull request title. */
  label: string;
  url: string;
  since: string;
}

/** The reviews, and why some could not be read, e.g. a missing GitHub App permission. */
export interface Reviews {
  reviews: Review[];
  notes: string[];
}

/**
 * The developer reviews a pull request when it is not a draft and they have not approved it or asked for changes since
 * its last commit. Oldest first.
 */
export function reviewsFor(pulls: readonly OpenPullState[], developerLogin: string): Review[] {
  const dev = developerLogin.toLowerCase();
  return pulls
    .filter(
      (p) =>
        !p.draft &&
        !p.reviews.some((r) => r.login.toLowerCase() === dev && (r.state === 'APPROVED' || r.state === 'CHANGES_REQUESTED') && (!p.lastCommitAt || (r.at ?? '') >= p.lastCommitAt)),
    )
    .map((p) => ({ ref: `#${p.number}`, label: p.title, url: p.url, since: p.lastCommitAt ?? p.createdAt }))
    .sort((a, b) => a.since.localeCompare(b.since));
}

/** "3 h", "2 d": how long since `iso`. */
export function age(iso: string, now: Date = new Date()): string {
  const hours = Math.max(0, (now.getTime() - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${Math.round(hours)} h`;
  return `${Math.round(hours / 24)} d`;
}
