import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import Resolution from '../Proposal/Resolution';
/**
 * Answers a proposal in its meeting: the answer is recorded (`Negotiation#proceed`), then what it does is done
 *  (`Proposal#resolve`). A deal is settled before its Accept is recorded, so one that can't be carried out is recorded
 *  as `Lapsed`, not as accepted. Answers the resolution the proposal ended up with. One that can't be the proposal's
 *  answer throws, with nothing recorded. If a rule throws before anything is given, it can be answered again where nothing
 *  was recorded, and has lapsed where it was.
 *
 * Whoever runs a meeting should answer with this, rather than calling the two. A deal that lapses after its Accept is
 *  recorded counts as accepted to anything that reads the meeting's answers, such as a rule for when two players may
 *  next meet. With this, that takes a rule that changes what can be given once the Accept is recorded.
 */
export declare const answer: (
  resolution: Resolution,
  ruleRegistry?: RuleRegistry
) => Promise<Resolution>;
export default answer;
