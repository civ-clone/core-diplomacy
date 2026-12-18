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
  deal(): Deal | null;
  manner(): DealManner;
  settle(accept: Accept): Promise<DealFailure | null>;
  settled(): Deal | null;
}

// The answer each proposal is being settled for, and how that comes out. Not saved: a meeting ends in the turn it starts.
const settling = new WeakMap<
  ProposeDeal,
  { accept: Accept; outcome: Promise<Deal | DealFailure> }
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

  /**
   * Makes the deal `accept` agrees to ready to be carried out (`core-deal`'s `settle`), before the answer is recorded.
   *  Answers `null`, or why it can't be. Once for each answer, however often it is asked, and for one answer only.
   */
  async settle(accept: Accept): Promise<DealFailure | null> {
    const outcome = await this._settle(accept);

    return outcome instanceof DealFailure ? outcome : null;
  }

  /**
   * Accepting carries out what was settled for that answer, if it still can be. If it can't, the resolution is `Lapsed`
   *  and nothing else happens. An answer that wasn't settled is settled first, but by then whoever runs the meeting may
   *  have recorded it as accepted: `answer` settles, then records. A deal is answered once.
   */
  async resolve(resolution: Resolution): Promise<void> {
    if (this.deal() === null) {
      return super.resolve(resolution);
    }

    this._assertUnanswered(resolution);

    if (!(resolution instanceof Accept)) {
      return super.resolve(resolution);
    }

    const outcome = await this._settle(resolution);

    this._assertUnanswered(resolution);

    if (
      outcome instanceof DealFailure ||
      // Something may have changed since it was settled.
      checkDeal(outcome, this.ruleRegistry(), this) !== null
    ) {
      return super.resolve(
        new Lapsed(resolution.by(), this, this.ruleRegistry())
      );
    }

    this._resolution = resolution;
    this._settled = outcome;

    await Promise.all(this.ruleRegistry().process(BeforeCarriedOut, this));

    await carryOut(outcome, this.ruleRegistry(), this);

    return super.resolve(resolution);
  }

  private _assertUnanswered(resolution: Resolution): void {
    const answer = settling.get(this)?.accept;

    if (
      this.resolved() ||
      // Only the fall through of the answer being settled may take its place.
      (answer !== undefined &&
        answer !== resolution &&
        !(resolution instanceof Lapsed))
    ) {
      throw new TypeError('A deal is answered once.');
    }
  }

  private _settle(accept: Accept): Promise<Deal | DealFailure> {
    this._assertUnanswered(accept);

    const under = settling.get(this),
      deal = accept.deal() ?? this.deal();

    if (under !== undefined) {
      return under.outcome;
    }

    if (deal === null) {
      throw new TypeError('There is no deal to settle.');
    }

    this._assertBetween(deal);

    const outcome = settle(deal, this.ruleRegistry(), this);

    settling.set(this, { accept, outcome });

    return outcome;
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
