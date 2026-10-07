import { personByGithub, type AppMap, type Person } from '@appmap/core';

/** What a session says about who is signed in. */
export interface SessionIdentity {
  /** The GitHub login, for a person who signed in with GitHub. */
  login?: string;
}

/** The person in `.map/appmap.yaml` who is signed in: the one whose `github` login matches. */
export function signedInPerson(map: AppMap, identity: SessionIdentity | null | undefined): Person | undefined {
  return personByGithub(map, identity?.login);
}

/** The stakeholder sees the overseer view; the developer sees it too, to know what she sees. */
export function canOversee(map: AppMap, p: Person | undefined): boolean {
  return !!p && !p.agent && (p.id === map.control.stakeholder || p.id === map.control.developer);
}
