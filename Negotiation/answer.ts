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
 *  answer throws, with nothing recorded. If a rule throws before anything is given, it can be answered again where nothing
 *  was recorded, and has lapsed where it was.
 *
 * Whoever runs a meeting should answer with this, rather than calling the two. A deal that lapses after its Accept is
 *  recorded counts as accepted to anything that reads the meeting's answers, such as a rule for when two players may
 *  next meet. With this, that takes a rule that changes what can be given once the Accept is recorded.
 */
export const answer = async (
  resolution: Resolution,
  ruleRegistry: RuleRegistry = ruleRegistryInstance
): Promise<Resolution> => {
  const proposal = resolution.proposal(),
    negotiation = proposal.negotiation();

  if (!(proposal instanceof ProposeDeal) || proposal.deal() === null) {
    if (proposal instanceof ProposeDeal) {
      proposal.assertAnswer(resolution);
    }

    negotiation.proceed(resolution);

    await proposal.resolve(resolution);

    return resolution;
  }

  // Before any rule hears of it, as one could answer too.
  proposal.claim(resolution);

  let recorded = resolution;

  if (resolution instanceof Accept) {
    const failure = await proposal.settle(resolution);

    // Something else may have answered it meanwhile.
    proposal.assertAnswer(resolution);

    try {
      if (failure !== null || !proposal.isReady(resolution)) {
        recorded = proposal.lapse(resolution);
      }
    } catch (error) {
      await proposal.abandon(resolution);

      throw error;
    }
  }

  try {
    negotiation.proceed(recorded);
  } catch (error) {
    await proposal.abandon(recorded);

    throw error;
  }

  await proposal.resolve(recorded);

  return proposal.resolution() ?? recorded;
};

export default answer;
