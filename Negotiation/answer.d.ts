import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import Resolution from '../Proposal/Resolution';
/**
 * Answers a proposal in its meeting: the answer is recorded (`Negotiation#proceed`), then what it does is done
 *  (`Proposal#resolve`). A deal is settled before its Accept is recorded, so one that can't be carried out is recorded
 *  as `Lapsed`, never as accepted. Answers the resolution recorded.
 *
 * Whoever runs a meeting should answer with this, rather than calling the two. A deal that lapses after its Accept is
 *  recorded would count as accepted to anything that reads the meeting's answers, such as a rule for when two players may
 *  next meet.
 */
export declare const answer: (
  resolution: Resolution,
  ruleRegistry?: RuleRegistry
) => Promise<Resolution>;
export default answer;
