import {
  RuleRegistry,
  instance as ruleRegistryInstance,
} from '@civ-clone/core-rule/RuleRegistry';
import Accept from '../Proposal/Accept';
import Lapsed from '../Proposal/Lapsed';
import ProposeDeal from './ProposeDeal';
import Resolution from '../Proposal/Resolution';

/**
 * Answers a proposal in its meeting: the answer is recorded (`Negotiation#proceed`), then what it does is done
 *  (`Proposal#resolve`). A deal is settled before its Accept is recorded, so one that can't be carried out is recorded
 *  as `Lapsed`, not as accepted. Answers the resolution the proposal ended up with. One that can't be the proposal's
 *  answer throws, with nothing recorded.
 *
 * Whoever runs a meeting should answer with this, rather than calling the two. A deal that lapses after its Accept is
 *  recorded counts as accepted to anything that reads the meeting's answers, such as a rule for when two players may
 *  next meet. With this, that takes a rule that changes what can be given once the Accept is recorded.
 */
export const answer = async (
  resolution: Resolution,
  ruleRegistry: RuleRegistry = ruleRegistryInstance
): Promise<Resolution> => {
  const proposal = resolution.proposal();

  let recorded = resolution;

  if (proposal instanceof ProposeDeal) {
    if (
      proposal.deal() !== null &&
      resolution instanceof Accept &&
      ((await proposal.settle(resolution)) !== null ||
        !proposal.isReady(resolution))
    ) {
      recorded = new Lapsed(resolution.by(), proposal, ruleRegistry);
    }

    proposal.assertAnswer(recorded);
  }

  proposal.negotiation().proceed(recorded);

  await proposal.resolve(recorded);

  return proposal.resolution() ?? recorded;
};

export default answer;
