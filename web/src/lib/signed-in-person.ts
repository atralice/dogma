import { person, personByGithub, type AppMap, type Person } from '@appmap/core';

/** What a session says about who is signed in. */
export interface SessionIdentity {
  /** The GitHub login, for a person who signed in with GitHub. */
  login?: string;
  /** A person with no GitHub account who signed in by invitation (#93): their person id and the one repo they open. */
  invited?: { personId: string; repo: string };
}

/**
 * The person in `.map/appmap.yaml` who is signed in: the invited person, or the one whose `github` login matches.
 * An agent never signs in as a person.
 */
export function signedInPerson(map: AppMap, identity: SessionIdentity | null | undefined): Person | undefined {
  const p = identity?.invited ? person(map, identity.invited.personId) : personByGithub(map, identity?.login);
  return p?.agent ? undefined : p;
}

/** A key for read state (last visit) and the audit log: the GitHub login, or `person:<id>` for an invited person. */
export function visitorKey(identity: SessionIdentity | null | undefined): string | undefined {
  return identity?.invited ? `person:${identity.invited.personId}` : identity?.login;
}
