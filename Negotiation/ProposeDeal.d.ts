import { DealFailure } from '@civ-clone/core-deal/settle';
import { IProposal, Proposal } from './Proposal';
import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import Accept from '../Proposal/Accept';
import Deal from '@civ-clone/core-deal/Deal';
import Negotiation from '../Negotiation';
import Player from '@civ-clone/core-player/Player';
import Resolution from '../Proposal/Resolution';
/**
 * How a deal is put, which its terms don't say:
 *
 * - `offer`: it can be refused freely;
 * - `request`: it asks for something for nothing, such as help from an ally;
 * - `demand`: it asks with a threat behind it, and the rule set says what refusing leads to;
 * - `notice`: it needs no agreement, such as ending an alliance. Nothing here acts on that: whoever runs the meeting has
 *   it accepted as it is put.
 */
export type DealManner = 'demand' | 'notice' | 'offer' | 'request';
export interface ProposeDealOptions {
  /** The proposal this is the price of, or a concession for. */
  about?: IProposal | null;
  manner?: DealManner;
}
export interface IProposeDeal extends IProposal {
  about(): IProposal | null;
  answering(): Accept | null;
  assertAnswer(resolution: Resolution): void;
  deal(): Deal | null;
  manner(): DealManner;
  isReady(accept: Accept): boolean;
  settle(accept: Accept): Promise<DealFailure | null>;
  settled(): Deal | null;
}
/**
 * Puts a deal to the other player. Accepted, its terms are carried out before the `Resolved` rules run, so those say
 *  what the answer means, not what is given.
 *
 * It can have no deal, as one in a game saved before there were any has none, and is then like any other proposal.
 */
export declare class ProposeDeal extends Proposal implements IProposeDeal {
  private _about;
  private _deal;
  private _manner;
  private _settled;
  constructor(
    deal: Deal | null,
    by: Player,
    negotiation: Negotiation,
    { about, manner }?: ProposeDealOptions,
    ruleRegistry?: RuleRegistry
  );
  about(): IProposal | null;
  /** The deal as it was put, with any open terms still open. */
  deal(): Deal | null;
  manner(): DealManner;
  /** The deal that was carried out when this was accepted, with every term said exactly. */
  settled(): Deal | null;
  /** The Accept it is being answered with, while that is settled and carried out: for a rule that asks a player to pick. */
  answering(): Accept | null;
  /**
   * Throws if `resolution` can't be its answer: it is another proposal's, or its own player's, or this is answered or
   *  being answered already. Call it before recording an answer. Any answer will do where there is no deal.
   */
  assertAnswer(resolution: Resolution): void;
  /** Whether `accept` has been settled, and its deal could still be carried out now. */
  isReady(accept: Accept): boolean;
  /**
   * Makes the deal `accept` agrees to ready to be carried out (`core-deal`'s `settle`), before the answer is recorded.
   *  Answers `null`, or why it can't be. Once for each answer, however often it is asked, and for one answer only. If it
   *  throws, as where a player's client has gone, nothing has been answered and it can be again.
   */
  settle(accept: Accept): Promise<DealFailure | null>;
  /**
   * Accepting carries out what was settled for that answer, if it still can be. If it can't, the resolution is `Lapsed`
   *  and nothing is given. An answer that wasn't settled is settled first, but by then whoever runs the meeting may have
   *  recorded it as accepted: `answer` settles, then records. A deal is answered once.
   */
  resolve(resolution: Resolution): Promise<void>;
  private _claim;
  private _lapse;
  private _assertBetween;
}
export default ProposeDeal;
