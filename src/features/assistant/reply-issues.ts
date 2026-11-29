/**
 * The reasons a reply of the right shape is still rejected: an explanation
 * missing, unknown or repeated; unknown fact citations; a numeral not in the
 * cited facts; a text cut mid-sentence or missing a word; or false reassurance.
 * Used by ./reply-checks.ts.
 */
import type { PlanBrief } from '../plan/types';
import { factTableOf } from './facts';
import { strayNumbersInClaim, unknownFactIds } from './number-firewall';
import { riskIssues } from './risk-claims';
import type { NarrativeReply } from './schemas';

/** A named statement with the fact ids it cites. */
interface Claim {
  name: string;
  text: string;
  factIds: readonly string[];
}

/** Every statement in a reply, with the name a model knows it by. */
function claimsOf(reply: NarrativeReply): Claim[] {
  return [
    { name: 'The summary', text: reply.summary.text, factIds: reply.summary.factIds },
    ...reply.explanations.map((e) => ({
      name: `The explanation for "${e.id}"`,
      text: e.text,
      factIds: e.factIds,
    })),
    {
      name: 'The encouragement',
      text: reply.encouragement.text,
      factIds: reply.encouragement.factIds,
    },
  ];
}

/** Ids that are missing, unknown or repeated among the explanations. */
function idIssues(reply: NarrativeReply, expected: readonly string[]): string[] {
  const given = reply.explanations.map((e) => e.id);
  const missing = expected.filter((id) => !given.includes(id));
  const unknown = given.filter((id) => !expected.includes(id));
  const repeated = given.filter((id, i) => given.indexOf(id) !== i);
  return [
    ...missing.map((id) => `No explanation for recommendation id "${id}".`),
    ...unknown.map((id) => `"${id}" is not a recommendation id in the FACTS.`),
    ...repeated.map((id) => `More than one explanation for id "${id}".`),
  ];
}

/** Unknown fact citations and numerals not present in the cited facts for each claim. */
function factAndNumberIssues(claims: readonly Claim[], brief: PlanBrief): string[] {
  const table = factTableOf(brief);
  const badIds = claims.flatMap((c) =>
    unknownFactIds(c.factIds, table).map((id) => `${c.name} cites unknown fact id "${id}".`),
  );
  const stray = [...new Set(claims.flatMap((c) => strayNumbersInClaim(c.text, c.factIds, table)))];
  return [
    ...badIds,
    ...stray.map((numeral) => `The number ${numeral} is not in the cited FACTS; remove it.`),
  ];
}

/** How a finished sentence ends: . ! or ?, optionally followed by a closing quote or bracket. */
const SENTENCE_END = /[.!?]["'”’)\]]?$/;
/** Two spaces inside a sentence: what is left when a model drops a word or a figure ("10 pm to  am"). */
const GAP = /[^.!?:;\s]\s{2,}\S/;

/** Texts that stop mid-sentence or have a gap where a word is missing. */
function textIssues(claims: readonly Claim[]): string[] {
  const endings = claims
    .filter((c) => !SENTENCE_END.test(c.text))
    .map((c) => `${c.name} stops mid-sentence; write it shorter and end it with a full stop.`);
  const gaps = claims
    .filter((c) => GAP.test(c.text))
    .map((c) => `${c.name} has a gap where a word is missing; write the sentence again in full.`);
  return [...endings, ...gaps];
}

/** Every reason to reject a well-shaped reply to this brief; empty when there is none. */
export function issuesIn(reply: NarrativeReply, brief: PlanBrief): string[] {
  const expected = brief.plan.recommendations.map((r) => r.id);
  const claims = claimsOf(reply);
  const named: [string, string][] = claims.map((c) => [c.name, c.text]);
  return [
    ...idIssues(reply, expected),
    ...factAndNumberIssues(claims, brief),
    ...textIssues(claims),
    ...riskIssues(named, brief),
  ];
}
