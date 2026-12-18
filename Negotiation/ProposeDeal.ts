import { DealFailure, checkDeal, settle } from '@civ-clone/core-deal/settle';
import { IProposal, Proposal } from './Proposal';
import {
  RuleRegistry,
  instance as ruleRegistryInstance,
} from '@civ-clone/core-rule/RuleRegistry';
import Accept from '../Proposal/Accept';
import BeforeCarriedOut from '../Rules/Proposal/BeforeCarriedOut';
import Deal from '@civ-clone/core-deal/Deal';
import Lapsed from '../Proposal/Lapsed';
import Negotiation from '../Negotiation';
import Player from '@civ-clone/core-player/Player';
import Resolution from '../Proposal/Resolution';
import { carryOut } from '@civ-clone/core-deal/carryOut';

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

// The Accept each proposal is being answered with, and the deal it is settled on once it is. Not saved: a meeting ends
//  in the turn it starts.
const claims = new WeakMap<
  ProposeDeal,
  { accept: Accept; outcome: Promise<Deal | DealFailure>; settled: Deal | null }
>();

/**
 * Puts a deal to the other player. Accepted, its terms are carried out before the `Resolved` rules run, so those say
 *  what the answer means, not what is given.
 *
 * It can have no deal, as one in a game saved before there were any has none, and is then like any other proposal.
 */
export class ProposeDeal extends Proposal implements IProposeDeal {
  private _about: IProposal | null;
  private _deal: Deal | null;
  private _manner: DealManner;
  private _settled: Deal | null = null;

  constructor(
    deal: Deal | null,
    by: Player,
    negotiation: Negotiation,
    { about = null, manner = 'offer' }: ProposeDealOptions = {},
    ruleRegistry: RuleRegistry = ruleRegistryInstance
  ) {
    super(by, negotiation, ruleRegistry);

    this._assertBetween(deal);

    this._about = about;
    this._deal = deal;
    this._manner = manner;

    this.addKey('about', 'deal', 'manner', 'settled');
  }

  // Loading a game runs no constructor, so each of these is missing from a proposal saved before it had them.
  about(): IProposal | null {
    return this._about ?? null;
  }

  /** The deal as it was put, with any open terms still open. */
  deal(): Deal | null {
    return this._deal ?? null;
  }

  manner(): DealManner {
    return this._manner ?? 'offer';
  }

  /** The deal that was carried out when this was accepted, with every term said exactly. */
  settled(): Deal | null {
    return this._settled ?? null;
  }

  /** The Accept it is being answered with, while that is settled and carried out: for a rule that asks a player to pick. */
  answering(): Accept | null {
    return claims.get(this)?.accept ?? null;
  }

  /**
   * Throws if `resolution` can't be its answer: it is another proposal's, or its own player's, or this is answered or
   *  being answered already. Call it before recording an answer. Any answer will do where there is no deal.
   */
  assertAnswer(resolution: Resolution): void {
    if (this.deal() === null) {
      return;
    }

    if (
      resolution.proposal() !== this ||
      !resolution.for().includes(this.by())
    ) {
      throw new TypeError('A deal is answered by the player it was put to.');
    }

    const accept = this.answering();

    if (
      this.resolved() ||
      // Only its falling through takes the place of the answer it is being settled for.
      (accept !== null &&
        accept !== resolution &&
        !(resolution instanceof Lapsed))
    ) {
      throw new TypeError('A deal is answered once.');
    }
  }

  /** Whether `accept` has been settled, and its deal could still be carried out now. */
  isReady(accept: Accept): boolean {
    const claim = claims.get(this);

    return (
      claim !== undefined &&
      claim.accept === accept &&
      claim.settled !== null &&
      checkDeal(claim.settled, this.ruleRegistry(), this) === null
    );
  }

  /**
   * Makes the deal `accept` agrees to ready to be carried out (`core-deal`'s `settle`), before the answer is recorded.
   *  Answers `null`, or why it can't be. Once for each answer, however often it is asked, and for one answer only. If it
   *  throws, as where a player's client has gone, nothing has been answered and it can be again.
   */
  async settle(accept: Accept): Promise<DealFailure | null> {
    this.assertAnswer(accept);

    const claim = claims.get(this),
      outcome = await (claim ? claim.outcome : this._claim(accept));

    return outcome instanceof DealFailure ? outcome : null;
  }

  /**
   * Accepting carries out what was settled for that answer, if it still can be. If it can't, the resolution is `Lapsed`
   *  and nothing is given. An answer that wasn't settled is settled first, but by then whoever runs the meeting may have
   *  recorded it as accepted: `answer` settles, then records. A deal is answered once.
   */
  async resolve(resolution: Resolution): Promise<void> {
    this.assertAnswer(resolution);

    if (this.deal() === null || !(resolution instanceof Accept)) {
      return super.resolve(resolution);
    }

    // Nothing is waited for between checking a settled deal and giving its first term, unless a rule asks for it, and
    //  then it is checked again: two meetings could otherwise spend the same gold.
    if (!this.isReady(resolution)) {
      await this.settle(resolution);

      this.assertAnswer(resolution);

      if (!this.isReady(resolution)) {
        return this._lapse(resolution);
      }
    }

    this._resolution = resolution;

    const before = this.ruleRegistry().process(BeforeCarriedOut, this);

    if (before.length > 0) {
      await Promise.all(before);

      if (!this.isReady(resolution)) {
        return this._lapse(resolution);
      }
    }

    this._settled = claims.get(this)!.settled!;

    await carryOut(this._settled, this.ruleRegistry(), this);

    return super.resolve(resolution);
  }

  private _claim(accept: Accept): Promise<Deal | DealFailure> {
    const deal = accept.deal() ?? this.deal();

    if (deal === null) {
      throw new TypeError('There is no deal to settle.');
    }

    this._assertBetween(deal);

    const claim = {
      accept,
      // Not before the claim is made, as the rules it asks could answer too.
      outcome: Promise.resolve()
        .then(() => settle(deal, this.ruleRegistry(), this))
        .then(
          (outcome) => {
            if (outcome instanceof Deal) {
              claim.settled = outcome;
            }

            return outcome;
          },
          (error) => {
            claims.delete(this);

            throw error;
          }
        ),
      settled: null as Deal | null,
    };

    claims.set(this, claim);

    return claim.outcome;
  }

  private _lapse(accept: Accept): Promise<void> {
    return super.resolve(new Lapsed(accept.by(), this, this.ruleRegistry()));
  }

  private _assertBetween(deal: Deal | null): void {
    if (deal !== null && !this.isBetween(...deal.players())) {
      throw new TypeError(
        "The deal isn't between the negotiation's two players."
      );
    }
  }
}

export default ProposeDeal;
