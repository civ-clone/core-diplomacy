import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import Deal from '@civ-clone/core-deal/Deal';
import Player from '@civ-clone/core-player/Player';
import Proposal from '../Negotiation/Proposal';
import Resolution from './Resolution';
/**
 * Agrees to a proposal. Where that put a deal, the player may settle on another (`deal`) than was asked: asked for gold,
 *  one may give an advance.
 */
export declare class Accept extends Resolution {
  private _deal;
  constructor(
    by: Player,
    proposal: Proposal,
    ruleRegistry?: RuleRegistry,
    deal?: Deal | null
  );
  /** The deal settled on in place of the one put, or `null` where it is that one. Missing from an older saved game. */
  deal(): Deal | null;
}
export default Accept;
