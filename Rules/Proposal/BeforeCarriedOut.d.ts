import ProposeDeal from '../../Negotiation/ProposeDeal';
import Rule from '@civ-clone/core-rule/Rule';
/** A deal has been accepted and is about to be carried out: for what needs to see how things stood before it. */
export declare class BeforeCarriedOut extends Rule<
  [proposal: ProposeDeal],
  void | Promise<void>
> {}
export default BeforeCarriedOut;
